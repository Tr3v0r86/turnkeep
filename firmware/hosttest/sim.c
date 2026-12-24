/* turnkeep-sim: the portable core behind a line protocol, with virtual time (V2-PLAN section 5). */
#include <stdlib.h>
#include "json.h"
#include "kv_mem.h"
#include "raster.h"
#include "tk_box.h"
#include "tk_wire.h"

static tk_box_t box;
static kv_mem_t kv;
static tk_view_t view;
static tk_cfg_t cfg = { 5000, true, false, false };
static uint32_t now, next_poll;
static uint16_t rnd_next = 0x5eed;
static uint8_t carrier = TK_BLE;
static bool level[2], started;
static int batt = -1;
static struct { uint32_t t; uint8_t side, down; bool used; } queue[2048];
static int queued;
static char line[40000], why[80];
static uint8_t blob[8192];

static uint16_t rnd(void) { return rnd_next++; }

static void drain(void)
{
  uint8_t f[244], c;
  size_t n;
  while ((n = tk_box_tx(&box, f, &c)) != 0) {
    printf("< ");
    puthex(f, n);
    printf("\n");
    tk_box_tx_pop(&box);
  }
}

/* The prototype's runner: at most one level change per side per poll. */
static void poll(uint32_t t)
{
  bool changed[2] = { false, false };
  int keep = 0;
  for (int i = 0; i < queued; i++) {
    int s = queue[i].side;
    if ((int32_t)(t - queue[i].t) >= 0 && !changed[s]) {
      if (level[s] != queue[i].down) { level[s] = queue[i].down; changed[s] = true; }
    } else {
      if ((int32_t)(t - queue[i].t) >= 0) changed[s] = true;
      queue[keep++] = queue[i];
    }
  }
  queued = keep;
  now = t;
  tk_box_poll(&box, level[0], level[1], t);
  drain();
}

static void until(uint32_t t)
{
  while (next_poll <= t) {
    poll(next_poll);
    next_poll += TK_POLL_MS;
  }
}

static bool edge(uint32_t t, int side, int down)
{
  if (queued >= 2048) return false;
  int at = queued++;
  /* keep the queue in time order */
  while (at > 0 && queue[at - 1].t > t) { queue[at] = queue[at - 1]; at--; }
  queue[at].t = t;
  queue[at].side = (uint8_t)side;
  queue[at].down = (uint8_t)down;
  return true;
}

static void boot(void)
{
  tk_kv_t ops = kv_mem_ops(&kv);
  now = next_poll = 0;
  level[0] = level[1] = false;
  queued = 0;
  tk_box_init(&box, &ops, rnd, &cfg, 0);
  tk_box_set_name(&box, "1A2B");
  started = true;
  drain();
}

static void put_blob(const char *key, uint8_t *p, size_t n)
{
  uint32_t c = tk_crc32(0, p, n);
  for (int i = 0; i < 4; i++) p[n + i] = (uint8_t)(c >> (8 * i));
  tk_kv_t ops = kv_mem_ops(&kv);
  ops.set(ops.ctx, key, p, n + 4);
}

static const char *word(const char *s)
{
  s = strchr(s, ' ');
  return s ? s + 1 : "";
}

static const char *screen_name(void)
{
  int phase = tk_xfer_phase(&box.xfer);
  if (phase == TK_PHASE_PROMPT) return "prompt";
  if (phase == TK_PHASE_RECEIVING) return "receiving";
  if (!box.have) return "empty";
  static const char *const names[] = { "hp", "pools", "rest", "link" };
  return names[box.ledger.view];
}

static void state(void)
{
  static const char *const views[] = { "hp", "pools", "rest", "link" };
  static const char *const targets[] = { "DAMAGE", "HEAL", "TEMP", "PASS", "FAIL" };
  const tk_ledger_t *s = &box.ledger;
  const tk_pack_t *p = &box.ch.pack;
  const tk_play_t *c = &box.ch.play;
  unsigned want = tk_box_want(&box);
  int slots = 0;
  printf("= {\"view\":\"%s\",\"row\":%u,\"pending\":", views[s->view], s->view == TK_VIEW_POOLS ? s->row : 0);
  if (box.have && s->pend) printf("{\"target\":\"%s\",\"n\":%u}", targets[s->target], s->n);
  else printf("null");
  if (box.have) {
    printf(",\"hp\":%u,\"temp\":%u,\"slots_spent\":[", c->hp, c->temp);
    for (int i = 0; i < 9; i++)
      if (p->slots[i]) slots = i + 1;
    for (int i = 0; i < slots; i++) printf("%s%u", i ? "," : "", c->slots[i]);
    printf("],\"pact_spent\":%u,\"res_spent\":{", c->pact);
    for (int i = 0; i < p->n_res; i++) printf("%s\"%u\":%u", i ? "," : "", p->res[i].id, c->res[i]);
    printf("},\"hd_spent\":{");
    for (int i = 0; i < p->n_hd; i++) printf("%s\"%u\":%u", i ? "," : "", p->hd[i].die, c->hd[i]);
    printf("},\"death\":[%u,%u]", c->death[0], c->death[1]);
  }
  printf(",\"undo_depth\":%u,\"dim\":%s", s->hist.n, (want & TK_W_DIM) ? "true" : "false");
  printf(",\"screen\":\"%s\",\"rev\":%u,\"seq\":%u,\"epoch\":%u", screen_name(), box.have ? p->rev : 0,
         box.have ? c->seq : 0, box.store.epoch);
  if (box.have) {
    uint8_t out[TK_PLAY_CAP];
    size_t n = tk_play_encode(p, c, out);
    printf(",\"pack_len\":%u,\"pack_crc\":\"%08x\",\"play_hex\":\"", box.ch.len, tk_crc32(0, box.ch.bytes, box.ch.len));
    puthex(out, n);
    printf("\"");
  } else printf(",\"pack_len\":0,\"pack_crc\":null,\"play_hex\":null");
  printf(",\"slots\":%u", (box.have ? 1 : 0) | (box.have && tk_store_peek_other(&box.store, NULL) ? 2 : 0));
  printf(",\"window_ms\":%u,\"prompt\":", box.xfer.open ? box.xfer.left_ms : 0);
  if (box.xfer.x.prompt) printf("%u", box.xfer.x.reasons);
  else printf("null");
  printf(",\"want\":%u,\"toast\":", want);
  if (s->has_toast) json_str((const uint8_t *)s->toast, strlen(s->toast));
  else printf("null");
  printf("}\n");
}

static void screen(void)
{
  static const char *const ops[] = { "rect", "text", "pips", "ring" };
  tk_view_build(&box, now, batt, &view);
  printf("= {\"overflow\":%s,\"cmds\":[", view.overflow ? "true" : "false");
  for (int i = 0; i < view.n; i++) {
    const tk_cmd_t *c = &view.c[i];
    printf("%s{\"op\":\"%s\",\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"rgb\":\"%06x\"", i ? "," : "", ops[c->op],
           c->x, c->y, c->w, c->h, c->rgb);
    if (c->op == TK_D_TEXT) {
      printf(",\"font\":%u,\"text\":", c->font);
      json_str((const uint8_t *)c->text, strlen(c->text));
    } else if (c->op == TK_D_PIPS) printf(",\"n\":%u,\"full\":%u,\"pending\":%u", c->n, c->full, c->pending);
    else if (c->op == TK_D_RING) printf(",\"n\":%u", c->n);
    printf("}");
  }
  printf("]}\n");
}

static bool fail(const char *msg)
{
  snprintf(why, sizeof why, "%s", msg);
  return false;
}

static bool control(const char *cmd)
{
  const char *a = word(cmd), *b = word(a), *c = word(b);
  if (!strcmp(cmd, "start empty")) {
    kv_mem_init(&kv);
    rnd_next = 0x5eed;
    boot();
    return true;
  }
  if (!strncmp(cmd, "load ", 5)) {
    static tk_pack_t pack;
    static tk_play_t play;
    static uint8_t pk[TK_PACK_CAP + 4], pl[TK_PLAY_CAP + 4];
    long pn = unhex(a, pk, TK_PACK_CAP), sn = unhex(b, pl, TK_PLAY_CAP);
    if (pn < 0 || sn < 0) return fail("bad hex");
    if (tk_pack_decode(pk, (size_t)pn, &pack).code) return fail("bad pack");
    if (tk_play_decode(pl, (size_t)sn, &pack, &play).code) return fail("bad play");
    kv_mem_init(&kv);
    rnd_next = 0x5eed;
    uint8_t ep[2] = { 0xed, 0x5e }, act = 0;
    tk_kv_t ops = kv_mem_ops(&kv);
    ops.set(ops.ctx, "ep", ep, 2);
    put_blob("pk0", pk, (size_t)pn);
    put_blob("pl0", pl, (size_t)sn);
    ops.set(ops.ctx, "act", &act, 1);
    boot();
    return true;
  }
  if (!strncmp(cmd, "config ", 7)) {
    const char *p;
    if ((p = strstr(cmd, "undo_ms="))) cfg.undo_ms = (uint32_t)strtoul(p + 8, NULL, 10);
    if ((p = strstr(cmd, "wake="))) cfg.wake_consumes = p[5] == '1';
    if ((p = strstr(cmd, "dim="))) cfg.start_dim = p[4] == '1';
    return true;
  }
  if (!strcmp(cmd, "kv ok")) { kv_mem_restore(&kv); return true; }
  if (!strncmp(cmd, "kv fail ", 8)) { kv.fail_in = atoi(b); return true; }
  if (!strncmp(cmd, "kv cut ", 7)) { kv.cut_in = atoi(b); return true; }
  if (!started) return fail("no box: start empty or load first");
  if (!strcmp(cmd, "reboot")) {
    kv_mem_restore(&kv);
    cfg.start_dim = false;
    boot();
    return true;
  }
  if (!strncmp(cmd, "carrier ", 8)) { carrier = !strcmp(a, "usb") ? TK_USB : TK_BLE; return true; }
  if (!strncmp(cmd, "connect ", 8)) { tk_box_connect(&box, carrier, (uint16_t)atoi(a), now); drain(); return true; }
  if (!strcmp(cmd, "disconnect")) { tk_box_disconnect(&box, carrier, now); drain(); return true; }
  if (!strncmp(cmd, "window ", 7)) { tk_box_window(&box, (uint32_t)atoi(a) * 1000, now); drain(); return true; }
  if (!strncmp(cmd, "prompt ", 7)) { tk_box_answer(&box, !strcmp(a, "accept"), now); drain(); return true; }
  if (!strncmp(cmd, "name ", 5)) { tk_box_set_name(&box, a); return true; }
  if (!strcmp(cmd, "storage fault")) { tk_box_storage_fault(&box); return true; }
  if (!strncmp(cmd, "batt ", 5)) { batt = atoi(a); return true; }
  if (!strncmp(cmd, "edge ", 5)) {
    if (*b != 'L' && *b != 'R') return fail("edge <t> <L|R> <0|1>");
    return edge((uint32_t)strtoul(a, NULL, 10), *b == 'R', atoi(c)) || fail("queue full");
  }
  if (!strncmp(cmd, "until ", 6)) { until((uint32_t)strtoul(a, NULL, 10)); return true; }
  if (!strncmp(cmd, "wait ", 5)) { until(now + (uint32_t)strtoul(a, NULL, 10)); return true; }
  if (!strncmp(cmd, "press ", 6)) {
    uint32_t down = now + TK_POLL_MS, up = down + (uint32_t)strtoul(b, NULL, 10);
    bool l = strchr(a, 'L') && strchr(a, 'L') < b, r = strchr(a, 'R') && strchr(a, 'R') < b;
    if (!l && !r) return fail("press <L|R|LR> <ms>");
    if (l) { edge(down, 0, 1); edge(up, 0, 0); }
    if (r) { edge(down, 1, 1); edge(up, 1, 0); }
    until(up + 120);
    return true;
  }
  if (!strcmp(cmd, "state")) { state(); return true; }
  if (!strcmp(cmd, "screen")) { screen(); return true; }
  if (!strncmp(cmd, "shot ", 5)) {
    tk_view_build(&box, now, batt, &view);
    return raster_ppm(&view, a) || fail("cannot write");
  }
  return fail("unknown command");
}

int main(void)
{
  kv_mem_init(&kv);
  while (fgets(line, sizeof line, stdin)) {
    line[strcspn(line, "\r\n")] = 0;
    bool ok = true;
    if (!line[0] || line[0] == '#') ok = true;
    else if (line[0] == '>' && line[1] == ' ') {
      long n = unhex(line + 2, blob, sizeof blob);
      if (!started) ok = fail("no box: start empty or load first");
      else if (n < 0) ok = fail("bad hex");
      else {
        tk_box_rx(&box, carrier, blob, (size_t)n, now);
        drain();
      }
    } else if (line[0] == '@' && line[1] == ' ') ok = control(line + 2);
    else ok = fail("expected > or @");
    if (ok) printf("ok\n");
    else printf("err %s\n", why);
    fflush(stdout);
  }
  return 0;
}
