/* Host unit tests that need many iterations or the draw list: filter, view, fuzz, boot recovery.
 * usage: unit <vectors dir> */
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include "ccm_host.h"
#include "flash_mem.h"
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
static const tk_cfg_t cfg = { 5000, true, false, false, 0, 0 };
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
  tk_box_set_power(&box, 80, false);
  tk_view_build(&box, now, &view);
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
  tk_view_build(&box, now, &view);
  dirty_stack(2);
  tk_view_build(&box, now, &again);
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

/* ---- round 3 ---- */
static void dice_tests(void)
{
  static const uint32_t each[TK_DICE_N] = { 3276, 5461, 6553, 8192, 10922, 16384, 655 };
  for (int d = 0; d < TK_DICE_N; d++) {
    uint32_t sides = TK_DIE[d], limit = 65536u / sides * sides, hit[101] = { 0 };
    for (uint32_t v = 0; v < limit; v++) hit[v % sides + 1]++;
    for (uint32_t f = 1; f <= sides; f++) CHECK(hit[f] == each[d], "d%u face %u: %u", sides, f, hit[f]);
  }
}

static uint32_t next_value;
static uint16_t stepped(void) { return (uint16_t)next_value++; }

static void draw_tests(void)
{
  /* the real function: every 16 bit value gives the face, a rejected one draws again */
  for (int d = 0; d < TK_DICE_N; d++) {
    uint32_t sides = TK_DIE[d], limit = 65536u / sides * sides;
    for (uint32_t v = 0; v < 65536; v += 97) {
      next_value = v;
      uint8_t got = tk_die_roll(stepped, (uint8_t)sides);
      uint32_t want = v < limit ? v % sides + 1 : 0;
      if (want) CHECK(got == want && next_value == v + 1, "d%u value %u", sides, v);
      else CHECK(next_value > v + 1 && got >= 1 && got <= sides, "d%u value %u kept", sides, v);
    }
  }
  next_value = 65535;
  CHECK(tk_die_roll(stepped, 20) == 1 && next_value == 65537, "rejection at the top");
}

static void log_tests(void)
{
  static tk_log_t l, back;
  static uint8_t enc[TK_LOG_CAP];
  static const uint8_t cid[9] = "MARAVALE", other[9] = "BRAMTHOR";
  memset(&l, 0, sizeof l);
  tk_log_cid(&l, cid);
  for (int i = 0; i < 200; i++) {
    tk_log_ev_t e = { TK_LOG_DAMAGE, 0, (uint16_t)i, 1, 0 };
    tk_log_add(&l, &e);
  }
  size_t n = tk_log_encode(&l, enc);
  CHECK(l.count == 128 && l.next == 200 && n == TK_LOG_CAP, "ring of 128: %u %u %zu", l.count, (unsigned)l.next, n);
  CHECK(tk_log_decode(&back, enc, n) && back.count == 128 && back.e[0].amount == 72 && back.e[127].amount == 199,
        "decode keeps the newest");
  CHECK(!tk_log_decode(&back, enc, 100) && !back.count, "short log accepted");
  tk_log_cid(&l, cid);
  CHECK(l.count == 128, "same character kept the entries");
  tk_log_cid(&l, other);
  CHECK(!l.count && l.next == 200, "other character empties, numbers go on");
}

static flash_mem_t flash;
static tk_art_t art;
static uint8_t art_buf[TK_ART_LEN + 4];

static uint32_t picture(const char *cid, int seed)
{
  uint8_t *p = art_buf;
  p[0] = p[1] = 1;
  p[2] = p[3] = TK_ART_SIDE;
  memcpy(p + 4, cid, 8);
  memset(p + 12, 0, 4);
  for (int i = 16; i < (int)TK_ART_LEN; i++) p[i] = (uint8_t)(i * 7 + seed);
  return tk_crc32(0, p, TK_ART_LEN);
}

static uint32_t stored(const char *cid)
{
  tk_art_load(&art, (const uint8_t *)cid);
  return art.crc;
}

static tk_err_t save_picture(const char *cid, size_t n, uint32_t crc, bool *same)
{
  return tk_art_commit(&art, (const uint8_t *)cid, n, crc, same);
}

static void art_tests(void)
{
  tk_flash_t io = flash_mem_ops(&flash);
  bool same;
  flash_mem_init(&flash);
  memset(art_buf + TK_ART_LEN, 0xA5, 4);
  CHECK(tk_art_init(&art, &io, art_buf, TK_ART_LEN), "init");
  tk_art_t small;
  CHECK(!tk_art_init(&small, &io, art_buf, 100), "a short buffer is refused");
  uint32_t a = picture("MARAVALE", 1);
  CHECK(!save_picture("MARAVALE", TK_ART_LEN, a, &same).code && !same && stored("MARAVALE") == a, "store");
  int ops = flash.ops;
  picture("MARAVALE", 1);
  CHECK(!save_picture("MARAVALE", TK_ART_LEN, a, &same).code && same && flash.ops == ops, "same picture wrote");
  uint32_t b = picture("BRAMTHOR", 2);
  CHECK(!save_picture("BRAMTHOR", TK_ART_LEN, b, &same).code && stored("BRAMTHOR") == b && stored("MARAVALE") == a,
        "second slot");
  /* both full: the one that is not the active character's goes */
  uint32_t c = picture("THIRDONE", 3);
  CHECK(!save_picture("THIRDONE", TK_ART_LEN, c, &same).code && stored("THIRDONE") == c && !stored("MARAVALE") &&
          stored("BRAMTHOR") == b, "third picture");
  picture("THIRDONE", 3);
  CHECK(save_picture("BRAMTHOR", TK_ART_LEN, c, &same).code == TK_E_CID_MISMATCH, "wrong character");
  CHECK(save_picture("THIRDONE", TK_ART_LEN - 1, c, &same).code == TK_E_DECODE, "wrong length");
  art_buf[0] = 2;
  CHECK(save_picture("THIRDONE", TK_ART_LEN, c, &same).code == TK_E_DECODE, "wrong version");
  art_buf[0] = 1;
  art_buf[2] = 64;
  CHECK(save_picture("THIRDONE", TK_ART_LEN, c, &same).code == TK_E_DECODE, "wrong size");
  /* power cut at each step of a replacement: the old picture or the new one, never a broken one */
  for (int cut = 1; cut <= 4; cut++) {
    flash_mem_init(&flash);
    uint32_t first = picture("MARAVALE", 1);
    save_picture("MARAVALE", TK_ART_LEN, first, &same);
    uint32_t second = picture("MARAVALE", 9);
    art.crc = first;
    flash.cut_in = cut;
    tk_err_t e = save_picture("MARAVALE", TK_ART_LEN, second, &same);
    flash.cut_in = -1;
    uint32_t got = stored("MARAVALE");
    CHECK(!got || got == first || got == second, "cut %d left a broken picture", cut);
    CHECK(e.code || got == second, "cut %d reported success", cut);
  }
  /* remove */
  uint8_t *p = art_buf;
  p[2] = p[3] = 0;
  p[0] = p[1] = 1;
  memcpy(p + 4, "MARAVALE", 8);
  memset(p + 12, 0, 4);
  CHECK(!save_picture("MARAVALE", TK_ART_REMOVE, 1, &same).code && !same && !stored("MARAVALE"), "remove");
  p[2] = p[3] = 0;
  p[0] = p[1] = 1;
  memcpy(p + 4, "MARAVALE", 8);
  CHECK(!save_picture("MARAVALE", TK_ART_REMOVE, 1, &same).code && same, "remove again");
  CHECK(art_buf[TK_ART_LEN] == 0xA5 && art_buf[TK_ART_LEN + 3] == 0xA5, "guard bytes after the buffer");
}

static const uint8_t KEY[16] = { 0x03, 0x17, 0x5c, 0xad, 0x55, 0xd9, 0x49, 0x59, 0x54, 0xd1, 0x3d, 0x14, 0x32,
                                 0x74, 0xea, 0xcc };

static void party_setup(tk_party_t *p, uint8_t id)
{
  memset(p, 0, sizeof *p);
  p->aead = ccm_host_ops();
  p->on = p->have_key = true;
  memcpy(p->key, KEY, 16);
  p->id[2] = id;
}

static size_t beacon_of(tk_party_t *from, uint8_t flags, uint16_t hp, const char *name, uint32_t t, uint8_t *out)
{
  uint8_t body[TK_BEACON_BODY];
  tk_party_body(body, flags, 0, hp, 40, 0, (const uint8_t *)name, strlen(name));
  return tk_party_next(from, 7, body, true, t, out);
}

static void roster_tests(void)
{
  static tk_party_t me, other[10];
  uint8_t f[TK_BEACON_LEN], m[TK_BEACON_LEN];
  party_setup(&me, 0);
  for (int i = 0; i < 10; i++) party_setup(&other[i], (uint8_t)(i + 1));
  for (int i = 0; i < 8; i++) {
    beacon_of(&other[i], 0, 20, "A", 100u * (uint32_t)i, f);
    CHECK(tk_party_rx(&me, f, sizeof f, 100u * (uint32_t)i), "beacon %d", i);
    CHECK(!tk_party_rx(&me, f, sizeof f, 100u * (uint32_t)i + 1), "replay %d", i);
  }
  CHECK(me.n == 8 && tk_party_near(&me, 800) == 8, "eight members");
  beacon_of(&other[8], 0, 20, "B", 900, f);
  tk_party_rx(&me, f, sizeof f, 900);
  CHECK(me.n == 8 && me.m[7].id[2] == 8, "nobody stale: the ninth is ignored");
  /* member 3 leaves, member 1 is silent: silent goes first, then the away one */
  beacon_of(&other[2], TK_B_LEAVING, 20, "A", 9000, f);
  tk_party_rx(&me, f, sizeof f, 9000);
  CHECK(tk_member_away(&me.m[2]) && tk_member_stale(&me.m[2], 9000), "leaving is away at once");
  beacon_of(&other[8], 0, 20, "B", 10500, f);
  tk_party_rx(&me, f, sizeof f, 10500);
  CHECK(me.n == 8 && me.m[0].id[2] == 2 && me.m[7].id[2] == 9, "longest silent stale one replaced");
  for (int i = 1; i < 8; i++) if (i != 2) { beacon_of(&other[i], 0, 20, "A", 20000, f); tk_party_rx(&me, f, sizeof f, 20000); }
  beacon_of(&other[8], 0, 20, "B", 20000, f);
  tk_party_rx(&me, f, sizeof f, 20000);
  beacon_of(&other[9], 0, 20, "C", 20100, f);
  tk_party_rx(&me, f, sizeof f, 20100);
  CHECK(me.n == 8 && me.m[7].id[2] == 10 && tk_party_near(&me, 20100) == 8, "then the away one");
  tk_party_prune(&me, 20100 + 30u * 60u * 1000u);
  CHECK(!me.n, "gone after 30 minutes");
  /* another epoch is only taken from a member gone quiet */
  beacon_of(&other[0], 0, 20, "A", 0, f);
  tk_party_rx(&me, f, sizeof f, 0);
  uint8_t body[TK_BEACON_BODY];
  tk_party_body(body, 0, 0, 5, 40, 0, (const uint8_t *)"A", 1);
  tk_party_next(&other[0], 8, body, true, 5000, f);
  CHECK(!tk_party_rx(&me, f, sizeof f, 5000), "new epoch from a fresh member");
  CHECK(tk_party_rx(&me, f, sizeof f, 10000), "new epoch from a stale member");
  /* time wraps */
  beacon_of(&other[1], 0, 20, "A", 0xFFFFFF00u, f);
  CHECK(tk_party_rx(&me, f, sizeof f, 0xFFFFFF00u) && !tk_member_stale(&me.m[1], 0x100), "fresh over the wrap");
  CHECK(tk_member_stale(&me.m[1], 0x100 + 10000), "stale over the wrap");
  /* mutated beacons change nothing */
  static tk_party_t before;
  beacon_of(&other[2], 0, 20, "A", 100, f);
  before = me;
  int changed = 0;
  for (int i = 0; i < 20000; i++) {
    size_t n = TK_BEACON_LEN;
    memcpy(m, f, n);
    m[roll(TK_BEACON_LEN)] ^= (uint8_t)(1u << roll(8));
    for (uint32_t k = roll(3); k; k--) m[roll(TK_BEACON_LEN)] = (uint8_t)roll(256);
    if (!roll(20)) n = roll(TK_BEACON_LEN);
    if (n == TK_BEACON_LEN && !memcmp(m, f, n)) continue;
    tk_party_rx(&me, m, n, 100);
    if (me.n != before.n || memcmp(me.m, before.m, sizeof me.m) || me.req != before.req) changed++;
  }
  CHECK(!changed, "%d mutated beacons changed the list", changed);
}

/* every round 3 screen with the longest names and largest numbers */
static void screen_tests(void)
{
  static uint8_t buf[TK_ART_LEN];
  tk_aead_t aead = ccm_host_ops();
  tk_flash_t io = flash_mem_ops(&flash);
  static const uint8_t id[3] = { 9, 9, 9 };
  flash_mem_init(&flash);
  start(&worst, NULL, now = 1000);
  tk_box_party_init(&box, id, &aead);
  tk_box_art_init(&box, &io, buf, sizeof buf);
  memcpy(box.party.key, KEY, 16);
  box.party.have_key = true;
  box.ch.play.ini = 80;
  box.ch.play.conc = 255;
  box.ch.play.temp = 999;
  box.ch.play.hp = box.ch.pack.hp_max;
  box.ledger.view = TK_VIEW_HP;
  check_view("round3", "main with tags");
  box.ledger.dc = 499;
  box.ledger.dc_at = now;
  check_view("round3", "notice");
  box.ledger.dc = 0;
  box.ledger.dim = true;
  box.art.crc = 1;
  check_view("round3", "face");
  CHECK(view.c[0].op == TK_D_IMAGE && view.c[0].x == 21 && view.c[0].y == 24 && view.c[0].w == 128, "portrait");
  box.ledger.dim = false;
  box.ch.play.hp = 0;
  for (int p = 0; p < 4; p++)
    for (int f = 0; f < 4; f++) {
      box.ch.play.death[0] = (uint8_t)p;
      box.ch.play.death[1] = (uint8_t)f;
      check_view("round3", "death screen");
      CHECK(has_text("DOWN") && has_text(f >= 3 ? "DEAD" : p >= 3 ? "STABLE" : "roll a d20"), "death %d %d", p, f);
    }
  box.ch.play.hp = 1;
  for (int i = 0; i < TK_T_ROWS; i++) {
    box.ledger.view = TK_VIEW_TOOLS;
    box.ledger.row = (uint8_t)i;
    check_view("round3", "tools");
  }
  box.ledger.view = TK_VIEW_DICE;
  for (int d = 0; d < TK_DICE_N; d++)
    for (int n = 0; n <= 2; n++) {
      box.ledger.die = (uint8_t)d;
      box.ledger.n_roll = (uint8_t)n;
      box.ledger.roll[0] = box.ledger.roll[1] = TK_DIE[d];
      check_view("round3", "dice");
    }
  box.ledger.view = TK_VIEW_PARTY;
  box.ledger.party_at = now;
  check_view("round3", "party listening");
  CHECK(has_text("listening"), "listening");
  static tk_party_t from;
  uint8_t fr[TK_BEACON_LEN], body[TK_BEACON_BODY];
  for (int i = 0; i < 8; i++) {
    party_setup(&from, (uint8_t)(i + 1));
    tk_party_body(body, i == 1 ? TK_B_LEAVING : i == 2 ? TK_B_DOWN | TK_B_STABLE : 0, i & 1 ? 80 : 160,
                  i == 2 || i == 3 ? 0 : 999, 999, 999, (const uint8_t *)"WWWWWWWWWWWWWWWWWWWW", 20);
    tk_party_next(&from, 1, body, true, now, fr);
    CHECK(tk_party_rx(&box.party, fr, sizeof fr, now), "member %d", i);
    if (!(i == 0 || i == 3 || i == 7)) continue;
    box.ledger.view = TK_VIEW_PARTY;
    check_view("round3", "party");
    box.role = 1;
    box.ledger.view = TK_VIEW_DM;
    check_view("round3", "board");
    box.role = 0;
  }
  box.role = 1;
  box.ledger.view = TK_VIEW_REST;
  check_view("round3", "DM sheet");
  CHECK(has_text("hold both: link") && has_text("both: close"), "DM sheet lines");
  box.role = 0;
  box.ledger.view = TK_VIEW_ASK;
  check_view("round3", "ask");
  box.hold = TK_HOLD_SPARE;
  box.hold_at = now - 1500;
  box.ledger.view = TK_VIEW_HP;
  check_view("round3", "countdown");
  CHECK(has_text("keep holding: off"), "countdown");
  box.hold = TK_HOLD_NONE;
  box.ledger.view = TK_VIEW_OFF;
  check_view("round3", "off");
  CHECK(has_text("OFF") && has_text("let go"), "off lines");
  /* the gauge is on every screen: body first, then the fill */
  static const struct { int pct; bool usb; uint32_t rgb; int w; } g[] = {
    { 100, false, 0x4CD97B, 20 }, { 31, false, 0x4CD97B, 6 }, { 30, false, 0xFFB020, 6 }, { 16, false, 0xFFB020, 3 },
    { 15, false, 0xFF5A4F, 3 }, { 0, false, 0xFF5A4F, 1 }, { -1, false, 0, 0 }, { 40, true, 0x4FC3F7, 20 } };
  box.ledger.view = TK_VIEW_HP;
  for (size_t i = 0; i < sizeof g / sizeof *g; i++) {
    tk_box_set_power(&box, g[i].pct, g[i].usb);
    tk_view_build(&box, now, &view);
    const tk_cmd_t *last = &view.c[view.n - 1];
    if (g[i].w) CHECK(last->y == 1 && last->x == 143 && last->w == g[i].w && last->rgb == g[i].rgb, "gauge %d: %d %06x",
                      g[i].pct, last->w, (unsigned)last->rgb);
    else CHECK(last->x == 164 && last->y == 1, "unknown battery: empty body");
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
    { "filter", filter_tests }, { "view", view_tests }, { "boot", boot_tests }, { "link", link_tests }, { "fuzz", fuzz_tests },
    { "dice", dice_tests }, { "draw", draw_tests }, { "log", log_tests }, { "art", art_tests },
    { "roster", roster_tests }, { "screens", screen_tests } };
  int total = 0;
  for (size_t i = 0; i < sizeof groups / sizeof *groups; i++) {
    checks = fails = 0;
    groups[i].fn();
    printf("group %s %d %d\n", groups[i].name, checks - fails, checks);
    total += fails;
  }
  return total != 0;
}
