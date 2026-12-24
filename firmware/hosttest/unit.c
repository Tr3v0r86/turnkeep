/* Host unit tests that need many iterations or the draw list: filter, view, fuzz, boot recovery.
 * usage: unit <vectors dir> */
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include "kv_mem.h"
#include "tk_box.h"
#include "tk_link.h"
#include "tk_wire.h"

static int checks, fails;
#define CHECK(c, ...) do { checks++; if (!(c)) { if (fails++ < 20) { printf("FAIL %s:%d ", __FILE__, __LINE__); \
  printf(__VA_ARGS__); printf("\n"); } } } while (0)

typedef struct { uint8_t b[TK_PACK_CAP]; size_t n; } file_t;
static file_t mara, rev8, bram, worst, mid;
static tk_box_t box;
static kv_mem_t kv;
static tk_view_t view;
static const tk_cfg_t cfg = { 5000, true, false, false };
static uint16_t rnd_state = 0x1234;
static uint16_t rnd(void) { return rnd_state++; }
static uint32_t seed = 12345;
static uint32_t roll(uint32_t n)
{
  seed ^= seed << 13;
  seed ^= seed >> 17;
  seed ^= seed << 5;
  return seed % n;
}

static void read_file(const char *dir, const char *name, file_t *f)
{
  char path[1024];
  snprintf(path, sizeof path, "%s/%s", dir, name);
  FILE *h = fopen(path, "rb");
  if (!h) { printf("cannot open %s\n", path); exit(2); }
  f->n = fread(f->b, 1, sizeof f->b, h);
  fclose(h);
}

static void put(const char *key, const uint8_t *p, size_t n)
{
  static uint8_t buf[TK_PACK_CAP + 4];
  tk_kv_t ops = kv_mem_ops(&kv);
  memcpy(buf, p, n);
  uint32_t c = tk_crc32(0, p, n);
  for (int i = 0; i < 4; i++) buf[n + i] = (uint8_t)(c >> (8 * i));
  ops.set(ops.ctx, key, buf, n + 4);
}

/* A box holding `pack` with `play` (NULL: fresh), or empty when pack is NULL. */
static void start(const file_t *pack, const file_t *play, uint32_t t)
{
  tk_kv_t ops = kv_mem_ops(&kv);
  kv_mem_init(&kv);
  if (pack) {
    static tk_pack_t p;
    static tk_play_t s;
    static uint8_t enc[TK_PLAY_CAP];
    uint8_t act = 0;
    tk_pack_decode(pack->b, pack->n, &p);
    put("pk0", pack->b, pack->n);
    if (play) put("pl0", play->b, play->n);
    else {
      tk_play_fresh(&p, 1, &s);
      put("pl0", enc, tk_play_encode(&p, &s, enc));
    }
    ops.set(ops.ctx, "act", &act, 1);
  }
  tk_box_init(&box, &ops, rnd, &cfg, t);
}

/* Drive the box: levels for `ms`, polling every 20 ms. */
static uint32_t now;
static void hold(bool l, bool r, uint32_t ms)
{
  for (uint32_t i = 0; i < ms; i += 20) { now += 20; tk_box_poll(&box, l, r, now); }
}

static void filter_tests(void)
{
  /* second button offset 0 to 600 */
  for (uint32_t off = 0; off <= 600; off += 20) {
    for (int first = 0; first < 2; first++) {
      start(&mara, NULL, now = 0);
      hold(!first, first, off);
      hold(true, true, 200);
      hold(false, false, 6000);
      if (off <= TK_PAIR_MS && off > 0)
        CHECK(box.ch.play.hp == 40 && box.ch.play.temp == 0, "chord at offset %u changed HP", off);
      if (off > TK_PAIR_MS && off < TK_HOLD_MS)
        CHECK(box.ch.play.hp == 40 && box.ch.play.temp == 0 && box.ledger.hist.n == 0 &&
              box.ledger.view == TK_VIEW_HP, "cancelled gesture at offset %u did something", off);
    }
  }
  /* runs of cancelled gestures never change anything */
  int cancelled_bad = 0;
  for (int trace = 0; trace < 5000; trace++) {
    start(&mara, NULL, now = 0);
    int gestures = 1 + (int)roll(4);
    for (int g = 0; g < gestures; g++) {
      bool first = roll(2);
      hold(!first, first, 120 + 20 * roll(14));
      hold(true, true, 20 + 20 * roll(30));
      if (roll(2)) hold(first, !first, 20 * roll(20));
      hold(false, false, 120 + 20 * roll(50));
    }
    hold(false, false, 4000);
    if (box.ch.play.hp != 40 || box.ch.play.temp || box.ledger.hist.n) cancelled_bad++;
  }
  CHECK(!cancelled_bad, "%d of 5000 cancelled-gesture traces changed play", cancelled_bad);
  /* 5000 free-form traces: invariants hold and nothing traps */
  int bad = 0;
  for (int trace = 0; trace < 5000; trace++) {
    start(&mara, &mid, now = 0);
    for (int step = 0; step < 24; step++) {
      uint32_t w = roll(4);
      uint32_t ms = roll(3) ? 20 + 20 * roll(20) : 20 + 20 * roll(400);
      hold(w & 1, w >> 1, ms);
    }
    hold(false, false, 12000);
    const tk_play_t *p = &box.ch.play;
    if (p->hp > 40 || p->temp > 999 || p->slots[0] > 3 || p->res[0] > 3 || p->res[1] > 1 || p->hd[0] > 4 ||
        p->death[0] > 3 || p->death[1] > 3 || box.ledger.hist.n > 8 || box.ledger.pend) bad++;
  }
  CHECK(!bad, "%d free-form traces broke a bound or left a pending number", bad);
}

static void check_view(const char *what, const char *screen)
{
  tk_view_build(&box, now, 80, &view);
  CHECK(!view.overflow && view.n > 0, "%s %s overflows or is empty (n=%u)", what, screen, view.n);
  for (int i = 0; i < view.n; i++) {
    const tk_cmd_t *c = &view.c[i];
    if (c->op == TK_D_TEXT)
      CHECK(c->x >= 4 && c->x + c->w <= 166 && c->y > 0 && c->y <= 320, "%s %s text '%s' at %d+%d", what, screen,
            c->text, c->x, c->w);
    if (c->op == TK_D_RECT)
      CHECK(c->x >= 0 && c->x + c->w <= 170 && c->y >= 0 && c->y + c->h <= 320, "%s %s rect", what, screen);
    if (c->op == TK_D_PIPS)
      CHECK(c->x - 7 >= 0 && c->x + (c->n - 1) * c->w + 7 <= 170, "%s %s pips x=%d n=%u", what, screen, c->x, c->n);
  }
}

static bool has_text(const char *s)
{
  for (int i = 0; i < view.n; i++)
    if (view.c[i].op == TK_D_TEXT && !strcmp(view.c[i].text, s)) return true;
  return false;
}

static void view_screens(const char *what, const file_t *pack)
{
  tk_row_t rows[TK_ROWS_MAX];
  start(pack, NULL, now = 1000);
  check_view(what, "main");
  int n = tk_ledger_rows(&box.ch.pack, rows);
  box.ledger.view = TK_VIEW_POOLS;
  for (int i = 0; i < n; i++) { box.ledger.row = (uint8_t)i; check_view(what, "pools"); }
  box.ledger.view = TK_VIEW_REST;
  check_view(what, "rest unarmed");
  /* everything spent, so the sheet is at its longest */
  for (int i = 0; i < 9; i++) box.ch.play.slots[i] = box.ch.pack.slots[i];
  for (int i = 0; i < box.ch.pack.n_res; i++) box.ch.play.res[i] = box.ch.pack.res[i].max;
  for (int i = 0; i < box.ch.pack.n_hd; i++) box.ch.play.hd[i] = 0;
  box.ch.play.pact = box.ch.pack.pact_max;
  box.ch.play.hp = 1;
  box.ch.play.temp = 999;
  box.ledger.armed = true;
  check_view(what, "rest armed");
  box.ledger.view = TK_VIEW_HP;
  check_view(what, "main low");
  box.ch.play.hp = box.ch.pack.hp_max;
  check_view(what, "main full with temp");
  for (int target = TK_P_DAMAGE; target <= TK_P_FAIL; target++) {
    box.ledger.pend = true;
    box.ledger.target = (uint8_t)target;
    box.ledger.n = target < TK_P_PASS ? 999 : 3;
    box.ledger.idle_since = now;
    check_view(what, "pending");
    box.ledger.hold = true;
    check_view(what, "pending held");
    box.ledger.hold = false;
  }
  box.ledger.pend = false;
  box.ch.play.temp = 0;
  box.ch.play.hp = 0;
  box.ch.play.death[0] = 1;
  box.ch.play.death[1] = 2;
  check_view(what, "0 HP");
  tk_ledger_toast(&box.ledger, "UNDID 2nd Wind -1", now);
  check_view(what, "0 HP toast");
  box.ch.play.death[1] = 3;
  check_view(what, "dead");
  box.ch.play.hp = box.ch.pack.hp_max;
  box.ledger.ring = true;
  box.ledger.ring_pct = 50;
  check_view(what, "ring");
  box.ledger.ring = false;
  box.ledger.awake = true;
  check_view(what, "awake");
  box.ledger.awake = false;
  box.ledger.view = TK_VIEW_LINK;
  tk_box_window(&box, 60000, now);
  check_view(what, "link");
  CHECK(has_text("60 s left"), "%s link seconds", what);
  box.xfer.x.dir = 1;
  box.xfer.x.length = 392;
  box.xfer.x.offset = 392;
  check_view(what, "receiving");
  CHECK(has_text("100") && has_text("%"), "%s receiving percent", what);
  box.xfer.cand = box.ch;
  box.xfer.x.prompt = true;
  box.xfer.x.reasons = 31;
  check_view(what, "prompt");
  CHECK(has_text("NEW SHEET?") && has_text("go back"), "%s prompt wording", what);
}

/* leaves a known pattern where the next call puts its locals */
static __attribute__((noinline)) void dirty_stack(int value)
{
  volatile char c[4096];
  for (int i = 0; i < 4096; i++) c[i] = (char)value;
}

static void view_tests(void)
{
  static tk_view_t again;
  start(NULL, NULL, now = 0);
  dirty_stack(1);
  tk_view_build(&box, now, -1, &view);
  dirty_stack(2);
  tk_view_build(&box, now, -1, &again);
  CHECK(view.n == again.n && !memcmp(view.c, again.c, sizeof view.c[0] * view.n),
        "stack bytes reach the draw list");
  view_screens("mara", &mara);
  view_screens("bram", &bram);
  view_screens("worst", &worst);
  start(NULL, NULL, now = 0);
  check_view("empty", "window open");
  CHECK(has_text("TURNKEEP") && has_text("60 s left"), "empty link lines");
  tk_box_window(&box, 0, now);
  check_view("empty", "closed");
  CHECK(has_text("press to link"), "empty closed wording");
}

static void boot_tests(void)
{
  tk_kv_t ops = kv_mem_ops(&kv);
  /* active play unreadable: fresh state, new epoch */
  start(&mara, &mid, 0);
  uint16_t epoch = box.store.epoch;
  ops.set(ops.ctx, "pl0", (const uint8_t *)"garbage!", 8);
  tk_box_init(&box, &ops, rnd, &cfg, 0);
  CHECK(box.have && box.ch.play.hp == 40 && box.ch.play.seq == 1 && box.store.epoch != epoch,
        "unreadable active play: hp %u epoch %u", box.ch.play.hp, box.store.epoch);
  /* active pack unreadable: fall back to the other slot and rewrite act */
  start(&mara, &mid, 0);
  put("pk1", bram.b, bram.n);
  {
    static tk_pack_t p;
    static tk_play_t s;
    static uint8_t enc[TK_PLAY_CAP];
    tk_pack_decode(bram.b, bram.n, &p);
    tk_play_fresh(&p, 9, &s);
    put("pl1", enc, tk_play_encode(&p, &s, enc));
  }
  ops.set(ops.ctx, "pk0", (const uint8_t *)"garbage!", 8);
  tk_box_init(&box, &ops, rnd, &cfg, 0);
  uint8_t act = 9;
  ops.get(ops.ctx, "act", &act, 1);
  CHECK(box.have && box.ch.pack.hp_max == 24 && act == 1, "fall back to slot 1: hp_max %u act %u",
        box.ch.pack.hp_max, act);
  /* both unreadable: no character, window open */
  ops.set(ops.ctx, "pk1", (const uint8_t *)"garbage!", 8);
  tk_box_init(&box, &ops, rnd, &cfg, 0);
  CHECK(!box.have && box.xfer.open, "both bad should be empty");
  /* unreadable inactive play draws a new epoch, a missing one does not */
  start(&mara, &mid, 0);
  epoch = box.store.epoch;
  tk_box_init(&box, &ops, rnd, &cfg, 0);
  CHECK(box.store.epoch == epoch, "missing inactive play changed the epoch");
  ops.set(ops.ctx, "pl1", (const uint8_t *)"garbage!", 8);
  tk_box_init(&box, &ops, rnd, &cfg, 0);
  CHECK(box.store.epoch != epoch, "unreadable inactive play kept the epoch");
}

static void link_tests(void)
{
  static const uint8_t hello[4] = { 1, 0, 2, 0 };
  static tk_link_seen_t seen;
  uint8_t out[244], carrier;
  tk_link_t l = { 0, 20, false };
  memset(&seen, 0, sizeof seen);
  start(&mara, &mid, now = 0);
  tk_box_window(&box, 60000, now);
  tk_link_sync(&box, &seen, &l, now);
  CHECK(box.xfer.linked < 0, "linked before any connect");
  /* connect, MTU and a frame */
  l.gen = 1;
  l.up = true;
  l.frame_max = 244;
  tk_link_frame(&box, &seen, &l, 1, hello, 4, now);
  CHECK(box.xfer.linked == TK_BLE && box.xfer.hello && box.xfer.frame_max == 244, "first frame connects");
  while (tk_box_tx(&box, out, &carrier)) tk_box_tx_pop(&box);
  /* a frame queued before the disconnect is still handled */
  l.up = false;
  tk_link_frame(&box, &seen, &l, 1, hello, 4, now);
  CHECK(tk_box_tx(&box, out, &carrier) > 0, "frame before the disconnect was dropped");
  while (tk_box_tx(&box, out, &carrier)) tk_box_tx_pop(&box);
  tk_link_sync(&box, &seen, &l, now);
  CHECK(box.xfer.linked < 0 && !seen.up, "disconnect lost");
  /* a disconnect and reconnect with nothing queued, then a stale frame */
  l.gen = 3;
  l.up = true;
  tk_link_sync(&box, &seen, &l, now);
  CHECK(box.xfer.linked == TK_BLE && !box.xfer.hello && seen.gen == 3, "reconnect lost");
  tk_link_frame(&box, &seen, &l, 1, hello, 4, now);
  CHECK(!box.xfer.hello && !tk_box_tx(&box, out, &carrier), "a frame of an old connection was used");
  /* a connection that came and went between two passes leaves the box unlinked */
  l.gen = 4;
  l.up = false;
  tk_link_sync(&box, &seen, &l, now);
  CHECK(box.xfer.linked < 0, "short connection left the box linked");
}

static void fuzz_tests(void)
{
  static tk_pack_t p;
  static uint8_t m[TK_PACK_CAP];
  const file_t *packs[3] = { &mara, &bram, &worst };
  int accepted = 0;
  for (int i = 0; i < 20000; i++) {
    const file_t *f = packs[roll(3)];
    size_t n = f->n;
    memcpy(m, f->b, n);
    for (uint32_t k = 0, edits = 1 + roll(4); k < edits; k++) {
      uint32_t kind = roll(4), at = roll((uint32_t)n);
      if (kind == 0) m[at] ^= (uint8_t)(1u << roll(8));
      else if (kind == 1) m[at] = (uint8_t)roll(256);
      else if (kind == 2 && n > 2) n -= 1 + roll((uint32_t)n / 2);
      else if (n < TK_PACK_CAP - 4) { memmove(m + at + 1, m + at, n - at); m[at] = (uint8_t)roll(256); n++; }
      if (!n) n = 1;
    }
    if (!tk_pack_decode(m, n, &p).code) accepted++;
  }
  CHECK(accepted < 20000, "fuzz accepted everything");
  printf("fuzz: 20000 packs, %d still valid\n", accepted);
  /* mutated frames against a box in a session */
  start(&mara, &mid, now = 0);
  tk_box_window(&box, 60000, now);
  tk_box_connect(&box, TK_BLE, 244, now);
  uint32_t crc = tk_crc32(0, box.ch.bytes, box.ch.len);
  static const uint8_t seeds[][18] = { { 1, 0, 2, 0 }, { 6, 0 }, { 2, 1, 1, 0, 0x88, 1, 0xce, 0xc3, 0x9c, 7, 7 },
                                       { 3, 1, 0, 0, 0xad }, { 4, 1 }, { 5, 1, 0, 0 }, { 7, 2, 1 }, { 0x82, 2, 0, 0, 8 },
                                       { 0x83, 2, 0, 0, 0 }, { 8, 0 }, { 9, 0 } };
  uint8_t txn = 1;
  for (int i = 0; i < 20000; i++) {
    uint8_t f[244], out[244], carrier;
    size_t n = 2 + roll(30);
    uint32_t s = roll(11);
    memset(f, 0, sizeof f);
    memcpy(f, seeds[s], 18);
    if (s == 2) { n = 18; if (!roll(3)) txn++; }
    f[1] = f[1] ? txn : 0;
    for (uint32_t k = 0, edits = roll(3); k < edits; k++) f[roll((uint32_t)n)] = (uint8_t)roll(256);
    if (!roll(20)) n = roll(245);
    now += 20 * roll(20);
    if (!box.xfer.open || box.xfer.linked < 0) {
      tk_box_disconnect(&box, TK_BLE, now);
      tk_box_window(&box, 60000, now);
      tk_box_connect(&box, TK_BLE, 244, now);
    }
    if (!roll(10)) { static const uint8_t hello[4] = { 1, 0, 2, 0 }; tk_box_rx(&box, TK_BLE, hello, 4, now); txn = 1; }
    tk_box_rx(&box, TK_BLE, f, n, now);
    tk_box_poll(&box, false, false, now);
    while (tk_box_tx(&box, out, &carrier)) tk_box_tx_pop(&box);
    CHECK(box.have && tk_crc32(0, box.ch.bytes, box.ch.len) == crc, "fuzz frame %d changed the character", i);
  }
}

int main(int argc, char **argv)
{
  if (argc != 2) return 2;
  read_file(argv[1], "packs/mara-vale.cbor", &mara);
  read_file(argv[1], "packs/mara-vale-rev8.cbor", &rev8);
  read_file(argv[1], "packs/bram-thorn.cbor", &bram);
  read_file(argv[1], "packs/worst-ascii.cbor", &worst);
  read_file(argv[1], "play/mid.cbor", &mid);
  struct { const char *name; void (*fn)(void); } groups[] = {
    { "filter", filter_tests }, { "view", view_tests }, { "boot", boot_tests }, { "link", link_tests }, { "fuzz", fuzz_tests } };
  int total = 0;
  for (int i = 0; i < 5; i++) {
    checks = fails = 0;
    groups[i].fn();
    printf("group %s %d %d\n", groups[i].name, checks - fails, checks);
    total += fails;
  }
  return total != 0;
}
