/* Round 3, ledger side: the both-hold, wake lock, 0 HP, concentration, Tools, initiative, undo bar, gauge.
 * Link with the whole core, kv_mem.c and flash_mem.c. usage: r3_ledger <vectors dir> */
#include <stdio.h>
#include <string.h>
#include "kv_mem.h"
#include "tk_box.h"
#include "tk_wire.h"

static int checks, fails;
#define CHECK(c, what) do { checks++; if (!(c)) { fails++; printf("FAIL %s:%d %s\n", __FILE__, __LINE__, what); } } while (0)

#define RED 0xFF5A4Fu
#define AMBER 0xFFB020u
#define GREEN 0x4CD97Bu
#define CYAN 0x4FC3F7u

static uint8_t pack[TK_PACK_CAP];
static size_t pack_n;
static tk_box_t box;
static kv_mem_t kv;
static tk_view_t view;
static uint32_t now;
static uint16_t rnd_state = 7;
static uint16_t rnd(void) { return rnd_state++; }

static void put(const char *key, const uint8_t *p, size_t n)
{
  static uint8_t buf[TK_PACK_CAP + 4];
  tk_kv_t ops = kv_mem_ops(&kv);
  memcpy(buf, p, n);
  uint32_t c = tk_crc32(0, p, n);
  for (int i = 0; i < 4; i++) buf[n + i] = (uint8_t)(c >> (8 * i));
  ops.set(ops.ctx, key, buf, n + 4);
}

/* Mara Vale, fresh: 40 of 40. `lock`: wake lock and mark lock as on the device. */
static void start(bool lock)
{
  static tk_pack_t p;
  static tk_play_t s;
  static uint8_t enc[TK_PLAY_CAP];
  tk_cfg_t cfg = { 5000, true, false, false, 0, 0 };
  tk_kv_t ops = kv_mem_ops(&kv);
  uint8_t act = 0;
  if (lock) { cfg.wake_lock_ms = 500; cfg.mark_lock_ms = 1500; }
  kv_mem_init(&kv);
  tk_pack_decode(pack, pack_n, &p);
  put("pk0", pack, pack_n);
  tk_play_fresh(&p, 1, &s);
  put("pl0", enc, tk_play_encode(&p, &s, enc));
  ops.set(ops.ctx, "act", &act, 1);
  now = 1000;
  tk_box_init(&box, &ops, rnd, &cfg, now);
}

static void hold(bool l, bool r, uint32_t ms)
{
  for (uint32_t i = 0; i < ms; i += 20) { now += 20; tk_box_poll(&box, l, r, now); }
}
static void tap(int b) { hold(b == 0, b == 1, 100); hold(false, false, 160); }
static void both(void) { hold(true, true, 160); hold(false, false, 160); }
static void long_press(int b) { hold(b == 0, b == 1, 600); hold(false, false, 160); }

static void build(void) { tk_view_build(&box, now, &view); CHECK(!view.overflow, "view overflows"); }

static const tk_cmd_t *find(const char *s)
{
  for (int i = 0; i < view.n; i++)
    if (view.c[i].op == TK_D_TEXT && !strcmp(view.c[i].text, s)) return &view.c[i];
  return NULL;
}

static const tk_cmd_t *rect_at(int x, int y, int h)
{
  for (int i = 0; i < view.n; i++)
    if (view.c[i].op == TK_D_RECT && view.c[i].x == x && view.c[i].y == y && view.c[i].h == h) return &view.c[i];
  return NULL;
}

static void off_tests(void)
{
  start(false);
  hold(true, true, 1300);
  build();
  CHECK(box.ledger.view == TK_VIEW_REST && box.hold == TK_HOLD_SHEET, "1200 ms opens the rest sheet");
  CHECK(find("or hold: party") && !find("keep holding: off"), "sheet hint, no countdown");
  hold(true, true, 1200);
  build();
  CHECK(box.ledger.view == TK_VIEW_PARTY, "2400 ms: party");
  CHECK(find("let go now") && find("or hold: off"), "party warns of off");
  CHECK(rect_at(8, 267, 6) && rect_at(8, 267, 6)->rgb == RED, "red bar on the party screen");
  CHECK(!(tk_box_want(&box) & TK_W_SLEEP), "no sleep before 3000 ms");
  hold(true, true, 600);
  build();
  CHECK(box.off && find("OFF") && find("let go"), "3000 ms: off");
  CHECK(!(tk_box_want(&box) & TK_W_SLEEP), "no sleep while held");
  hold(false, false, 200);
  CHECK(tk_box_want(&box) & TK_W_SLEEP, "sleep after release");
  CHECK(box.ch.play.hp == 40 && box.ledger.hist.n == 0, "off changed nothing");

  /* a hold that did nothing counts down, and letting go returns */
  start(true);
  hold(false, false, 25000);
  CHECK(box.ledger.dim, "dimmed");
  hold(true, true, 1100);
  build();
  CHECK(!find("keep holding: off"), "no countdown before 1200 ms");
  hold(true, true, 200);
  build();
  CHECK(box.hold == TK_HOLD_SPARE && find("keep holding: off") && find("let go: stay on"), "countdown");
  CHECK(rect_at(8, 140, 6) != NULL, "countdown bar");
  hold(false, false, 200);
  build();
  CHECK(!box.off && !find("keep holding: off") && box.ledger.view == TK_VIEW_HP, "let go: stays on");
  hold(true, true, 1300);
  CHECK(box.ledger.view == TK_VIEW_REST, "the next hold opens the sheet");

  /* the hold that opens the link window never turns off */
  start(false);
  hold(true, true, 1300);
  hold(false, false, 600);
  hold(true, true, 3200);
  CHECK(!box.off && box.xfer.open, "USED hold: link, not off");

  /* a pending number is saved on the way off */
  start(false);
  tap(0);
  hold(true, true, 3200);
  CHECK(box.off && box.ch.play.hp == 39 && !box.ledger.pend, "off saves the pending number");
}

static void wake_tests(void)
{
  start(true);
  hold(false, false, 25000);
  tap(0); /* wakes: 260 ms since the wake press began */
  hold(false, false, 200);
  tap(0); /* begins 460 ms after */
  hold(false, false, 2000);
  CHECK(box.ch.play.hp == 40, "a press inside 500 ms is ignored");
  hold(false, false, 25000);
  tap(0);
  hold(false, false, 240);
  tap(0); /* begins 500 ms or later */
  hold(false, false, 2000);
  CHECK(box.ch.play.hp == 39, "a press after 500 ms counts");

  start(true);
  hold(false, false, 25000);
  tap(0);
  hold(false, false, 340);
  hold(true, true, 1300);
  CHECK(box.ledger.view == TK_VIEW_REST, "no gap between the lock and the rest sheet");
}

/* Damage `n` settles through the ledger; returns the DC notice number. */
static unsigned dc_after(unsigned n, uint16_t hp, uint16_t temp, uint8_t conc, int target)
{
  start(false);
  box.ch.play.hp = hp;
  box.ch.play.temp = temp;
  box.ch.play.conc = conc;
  box.ledger.pend = true;
  box.ledger.target = (uint8_t)target;
  box.ledger.n = (uint16_t)n;
  tk_ledger_settle(&box.ledger, now);
  return box.ledger.dc;
}

static void conc_tests(void)
{
  static const unsigned in[] = { 1, 19, 20, 21, 22, 999 }, out[] = { 10, 10, 10, 10, 11, 499 };
  for (int i = 0; i < 6; i++) CHECK(dc_after(in[i], 40, 999, 255, TK_P_DAMAGE) == out[i], "DC list");
  CHECK(dc_after(5, 30, 0, 255, TK_P_HEAL) == 0, "no notice for a heal");
  CHECK(dc_after(40, 40, 0, 255, TK_P_DAMAGE) == 0 && box.ch.play.conc == 0, "0 HP: no notice, flag off");
  CHECK(dc_after(5, 40, 0, 0, TK_P_DAMAGE) == 0, "no notice with the flag off");

  dc_after(24, 40, 0, 255, TK_P_DAMAGE);
  build();
  CHECK(find("CON DC 12") && rect_at(4, 168, 30) && rect_at(4, 168, 30)->rgb == AMBER, "notice drawn");
  CHECK(find("C") && rect_at(148, 26, 18), "C tag");
  now += 400;
  build();
  CHECK(rect_at(4, 168, 30) && rect_at(4, 168, 30)->rgb == 0, "notice blinks");
  hold(false, false, 5000);
  build();
  CHECK(!find("CON DC 12"), "notice gone after 5 s");
}

static void tools_tests(void)
{
  start(false);
  both();
  CHECK(box.ledger.view == TK_VIEW_POOLS, "pools");
  build();
  CHECK(find("both: next") != NULL, "pools hint");
  hold(false, false, 2000);
  build();
  CHECK(find("hold +: tools") != NULL, "pools hint alternates");
  long_press(1);
  build();
  CHECK(box.ledger.view == TK_VIEW_TOOLS && box.ledger.row == TK_T_DICE, "hold plus: Tools");
  CHECK(find("TOOLS") && find("Dice") && find("Concentration") && find("Initiative") && find("Party"), "rows");
  CHECK(find("d20") && find("off") && find("+: open") && find("both: next"), "values and hints");
  CHECK(box.ledger.hist.n == 0, "opening Tools spends nothing");

  both(); /* Concentration */
  tap(1);
  CHECK(box.ch.play.conc == 255 && box.ledger.hist.n == 1, "plus: on");
  CHECK(!strcmp(box.ledger.hist.e[0].label, "CONC"), "undo label CONC");
  hold(false, false, 3100);
  tap(0);
  CHECK(box.ch.play.conc == 0, "minus: off");

  both(); /* Initiative */
  build();
  CHECK(find("--") && find("- less  + more"), "no initiative yet");
  tap(0);
  CHECK(box.ch.play.ini == 110, "first press sets 10 whichever button");
  CHECK(!strcmp(box.ledger.hist.e[box.ledger.hist.n - 1].label, "INIT"), "undo label INIT");
  tap(1);
  CHECK(box.ch.play.ini == 111, "plus one");
  hold(false, true, 960); /* +1 at 400, then 15 */
  hold(false, false, 160);
  CHECK(box.ch.play.ini == 115, "hold goes in fives");
  for (int i = 0; i < 3; i++) { hold(false, true, 6000); hold(false, false, 160); }
  CHECK(box.ch.play.ini == 160, "stops at 60");
  for (int i = 0; i < 4; i++) { hold(true, false, 6000); hold(false, false, 160); }
  CHECK(box.ch.play.ini == 80, "stops at -20");

  both(); /* Party row */
  build();
  CHECK(box.ledger.row == TK_T_PARTY && find("+: open") != NULL, "party row");
  both();
  CHECK(box.ledger.view == TK_VIEW_HP && !box.ledger.fresh, "after the last row: main, no fresh undo");
  build();
  CHECK(find("in -20") && find("in -20")->rgb == AMBER, "initiative on the main screen");
  tk_ledger_rest(&box.ledger, false, now);
  CHECK(box.ch.play.ini == 0, "a rest clears initiative");

  start(false);
  both();
  long_press(1);
  hold(false, false, 10000);
  CHECK(box.ledger.view == TK_VIEW_HP, "10 s without a press");
  both();
  long_press(1);
  tap(1); /* Dice */
  build();
  CHECK(box.ledger.view == TK_VIEW_DICE && find("DICE") && find("- die  + roll") && find("hold +: two rolls"), "dice");
  tap(1);
  CHECK(box.ledger.n_roll == 1 && box.ledger.roll[0] >= 1 && box.ledger.roll[0] <= 20, "one roll");
  long_press(1);
  CHECK(box.ledger.n_roll == 2, "hold plus rolls two");
  tap(0);
  CHECK(box.ledger.die == 1 && box.ledger.n_roll == 0, "minus: next die, result cleared");
  both();
  CHECK(box.ledger.view == TK_VIEW_HP && box.ch.play.hp == 40 && box.ledger.hist.n == 0, "dice store nothing");
}

static int pips_of(int n, int h)
{
  int found = 0;
  for (int i = 0; i < view.n; i++)
    if (view.c[i].op == TK_D_PIPS && view.c[i].n == n && view.c[i].h == h) found++;
  return found;
}

static void death_tests(void)
{
  start(true);
  hold(false, false, 600); /* past the wake lock */
  box.ch.play.hp = 1;
  tap(0);
  build();
  CHECK(find("DAMAGE") && !find("roll a d20"), "counting damage keeps the main screen");
  hold(false, false, 1400);
  build();
  CHECK(box.ch.play.hp == 0 && find("roll a d20") && find("DOWN") && find("PASS") && find("FAIL"), "saves screen");
  CHECK(pips_of(3, 34) == 2, "two rows of 34 px pips");
  CHECK(find("- fail  + pass") != NULL, "dying hint");
  tk_box_set_power(&box, 12, false);
  build();
  CHECK(find("BATT 12%") != NULL, "battery warning at 0 HP");

  hold(false, false, 6000);
  tap(1); tap(1); tap(1);
  hold(false, false, 1400);
  build();
  CHECK(box.ch.play.death[0] == 3 && find("STABLE") && find("- fail  + heals 1"), "stable");
  tap(1);
  hold(false, false, 200);
  CHECK(!box.ledger.pend, "one plus too many is ignored");
  both(); /* undo still works and lifts the lockout */
  CHECK(box.ch.play.death[0] == 0 && !box.ledger.locked, "undo lifts the lockout");

  box.ch.play.death[1] = 3;
  build();
  CHECK(find("DEAD") && find("+ heals 1"), "dead");
  tap(0);
  CHECK(!box.ledger.pend, "minus does nothing when dead");
  tap(1);
  build();
  CHECK(box.ledger.pend && box.ledger.target == TK_P_HEAL && !find("roll a d20") && find("HEAL"),
        "a pending heal shows the main screen");
}

static void bar_and_gauge_tests(void)
{
  static const struct { int batt; bool usb; uint32_t rgb; int w; } g[] = {
    { 100, false, GREEN, 20 }, { 31, false, GREEN, 6 }, { 30, false, AMBER, 6 }, { 16, false, AMBER, 3 },
    { 15, false, RED, 3 }, { 0, false, RED, 1 }, { -1, false, 0, 0 }, { -1, true, CYAN, 20 } };
  start(false);
  for (int i = 0; i < 8; i++) {
    tk_box_set_power(&box, g[i].batt, g[i].usb);
    build();
    const tk_cmd_t *c = rect_at(143, 1, 3);
    CHECK(rect_at(142, 0, 5) != NULL, "gauge body");
    CHECK(g[i].w ? c && c->rgb == g[i].rgb && c->w == g[i].w : !c, "gauge fill");
  }

  start(false);
  build();
  CHECK(!rect_at(8, 267, 6), "no bar with nothing to undo");
  tap(0);
  hold(false, false, 1100);
  while (box.ledger.pend) hold(false, false, 20);
  uint32_t at = box.ledger.fresh_at;
  tk_view_build(&box, at, &view);
  CHECK(rect_at(8, 267, 6) && rect_at(8, 267, 6)->w == 154 && rect_at(8, 267, 6)->rgb == AMBER, "full bar");
  tk_view_build(&box, at + 2500, &view);
  CHECK(rect_at(8, 267, 6) && rect_at(8, 267, 6)->w == 77, "half bar");
  tk_view_build(&box, at + 5001, &view);
  CHECK(!rect_at(8, 267, 6), "no bar after 5 s");
}

int main(int argc, char **argv)
{
  char path[1024];
  if (argc != 2) return 2;
  snprintf(path, sizeof path, "%s/packs/mara-vale.cbor", argv[1]);
  FILE *h = fopen(path, "rb");
  if (!h) return 2;
  pack_n = fread(pack, 1, sizeof pack, h);
  fclose(h);
  off_tests();
  wake_tests();
  conc_tests();
  tools_tests();
  death_tests();
  bar_and_gauge_tests();
  printf("r3_ledger: %d checks, %d failed\n", checks, fails);
  return fails != 0;
}
