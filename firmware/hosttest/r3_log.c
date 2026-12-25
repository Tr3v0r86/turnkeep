/* Round 3, M: the session log. Stands alone: r3_log.c + log.c + wire.c (CRC). */
#include <stdio.h>
#include <string.h>
#include "tk_log.h"
#include "tk_wire.h"

static int checks, fails;
#define CHECK(c, ...) do { checks++; if (!(c)) { if (fails++ < 20) { printf("FAIL %s:%d ", __FILE__, __LINE__); \
  printf(__VA_ARGS__); printf("\n"); } } } while (0)

static const uint8_t MARA[9] = "MARAVALE", BRAM[9] = "BRAMTHOR";
static tk_log_t l, back;
static uint8_t enc[TK_LOG_CAP], at[TK_LOG_MAX];

static void add(uint8_t kind, uint8_t arg, uint16_t amount, uint16_t hp)
{
  tk_log_ev_t e = { kind, arg, amount, hp, 0 };
  tk_log_add(&l, &e);
}

static void fresh(void)
{
  memset(&l, 0, sizeof l);
  tk_log_cid(&l, MARA);
}

static size_t unhex(const char *s, uint8_t *out)
{
  size_t n = 0;
  unsigned v;
  for (; s[0] && s[1] && sscanf(s, "%2x", &v) == 1; s += 2) out[n++] = (uint8_t)v;
  return n;
}

/* one example of the spec: the bytes both ways, the CRC and the sum of the standing damage and heals */
static void example(const char *name, const char *hex, uint32_t crc, unsigned damage, unsigned healed)
{
  static uint8_t want[TK_LOG_CAP], again[TK_LOG_CAP];
  size_t n = unhex(hex, want), got = tk_log_encode(&l, enc);
  CHECK(got == n && !memcmp(enc, want, n), "%s encodes to %zu other bytes", name, got);
  CHECK(tk_crc32(0, enc, got) == crc, "%s crc %08x", name, (unsigned)tk_crc32(0, enc, got));
  CHECK(tk_log_decode(&back, want, n) && back.next == l.next && back.count == l.count &&
        !memcmp(back.cid, MARA, 8) && tk_log_encode(&back, again) == n && !memcmp(again, want, n),
        "%s does not decode and encode back", name);
  unsigned d = 0, h = 0;
  size_t stand = tk_log_standing(&back, at);
  for (size_t i = 0; i < stand; i++) {
    if (back.e[at[i]].kind == TK_LOG_DAMAGE) d += back.e[at[i]].amount;
    if (back.e[at[i]].kind == TK_LOG_HEAL) h += back.e[at[i]].amount;
  }
  CHECK(d == damage && h == healed, "%s stands at %u damage, %u healed", name, d, h);
}

static void examples(void)
{
  fresh();
  add(TK_LOG_DAMAGE, 0, 7, 33);
  add(TK_LOG_DAMAGE, 0, 2, 31);
  add(TK_LOG_UNDO, 2, 0, 40);
  add(TK_LOG_DAMAGE, 0, 40, 0);
  add(TK_LOG_DEATH, 0x10, 0, 0);
  add(TK_LOG_HEAL, 0, 4, 4);
  add(TK_LOG_LONG, 0, 0, 40);
  example("example",
          "01070800070000004d41524156414c450100070021000000010002001f00000007020000280000000100280000000000"
          "041000000000000002000400040000000600000028000000", 0xae6fda09u, 40, 4);

  fresh();
  add(TK_LOG_DAMAGE, 0, 5, 35);
  add(TK_LOG_DAMAGE, 0, 3, 32);
  add(TK_LOG_UNDO, 1, 0, 35);
  add(TK_LOG_UNDO, 1, 0, 40);
  add(TK_LOG_DAMAGE, 0, 4, 36);
  example("undo-twice", "01050800050000004d41524156414c4501000500230000000100030020000000070100002300000007010000"
          "280000000100040024000000", 0x61d4bf56u, 4, 0);
}

static void ring(void)
{
  fresh();
  for (int i = 0; i < 128; i++) add(TK_LOG_DAMAGE, 0, (uint16_t)i, 1);
  CHECK(l.count == 128 && l.next == 128 && l.e[0].amount == 0, "full ring");
  add(TK_LOG_DAMAGE, 0, 128, 1);
  CHECK(l.count == 128 && l.next == 129 && l.e[0].amount == 1 && l.e[127].amount == 128, "wrap at 129");
  size_t n = tk_log_encode(&l, enc);
  CHECK(n == TK_LOG_CAP && n == 1040 && enc[1] == 128, "full object is %zu bytes", n);
  CHECK(tk_log_decode(&back, enc, n) && back.next == 129 && back.e[0].amount == 1 && back.e[127].amount == 128,
        "decode keeps the newest");
  CHECK(tk_log_standing(&back, at) == 128 && at[0] == 0 && at[127] == 127, "all stand");

  /* next is 32 bit, little-endian */
  l.next = 0x01020304;
  tk_log_encode(&l, enc);
  CHECK(enc[4] == 4 && enc[5] == 3 && enc[6] == 2 && enc[7] == 1, "next bytes");
  CHECK(tk_log_decode(&back, enc, n) && back.next == 0x01020304, "next read back");

  /* the undo of a damage that the ring has dropped: the rest of that undo is ignored */
  fresh();
  add(TK_LOG_DAMAGE, 0, 7, 33);
  add(TK_LOG_DAMAGE, 0, 2, 31);
  add(TK_LOG_UNDO, 2, 0, 40);
  for (int i = 0; i < 126; i++) add(TK_LOG_HEAL, 0, 0, 40);
  CHECK(l.e[0].amount == 2 && tk_log_standing(&l, at) == 126 && at[0] == 2, "undo past the start of the ring");
}

static void stack(void)
{
  fresh();
  add(TK_LOG_DAMAGE, 0, 5, 35);
  add(TK_LOG_SHEET, 0, 0, 35);
  add(TK_LOG_UNDO, 1, 0, 35);
  CHECK(tk_log_standing(&l, at) == 1 && at[0] == 0, "an undo reached past a new sheet");
  add(TK_LOG_TEMP, 0, 6, 35);
  add(TK_LOG_SHORT, 0, 0, 35);
  add(TK_LOG_UNDO, 255, 0, 35);
  CHECK(tk_log_standing(&l, at) == 1 && at[0] == 0, "a long undo stops at the sheet");
  add(9, 3, 0, 35); /* unknown kind */
  add(TK_LOG_LONG, 0, 0, 40);
  CHECK(tk_log_standing(&l, at) == 2 && at[1] == 7, "unknown kind skipped");
}

static void reading(void)
{
  fresh();
  size_t n = tk_log_encode(&l, enc);
  CHECK(n == 16 && enc[0] == 1 && !enc[1] && enc[2] == 8 && !enc[3], "empty log is 16 bytes");
  CHECK(tk_log_decode(&back, enc, n) && !back.count && !tk_log_standing(&back, at), "empty log reads");

  add(TK_LOG_DAMAGE, 1, 0x1234, 0x0201);
  l.e[0].temp = 0x0605;
  n = tk_log_encode(&l, enc);
  static const uint8_t entry[8] = { 1, 1, 0x34, 0x12, 1, 2, 5, 6 };
  CHECK(n == 24 && !memcmp(enc + 16, entry, 8), "entry layout");

  CHECK(!tk_log_decode(&back, enc, n - 1) && !back.count, "cut entry accepted");
  CHECK(!tk_log_decode(&back, enc, 15), "cut header accepted");
  enc[0] = 2;
  CHECK(!tk_log_decode(&back, enc, n), "version 2 accepted");
  enc[0] = 1;
  enc[2] = 7;
  CHECK(!tk_log_decode(&back, enc, n), "entry size 7 accepted");
  enc[2] = 8;
  enc[1] = 129;
  CHECK(!tk_log_decode(&back, enc, TK_LOG_CAP), "129 entries accepted");

  /* a reader steps by the entry size it is told */
  static uint8_t wide[16 + 2 * 10];
  memcpy(wide, enc, 16);
  wide[1] = 2;
  wide[2] = 10;
  wide[16] = TK_LOG_DAMAGE;
  wide[26] = TK_LOG_HEAL;
  CHECK(tk_log_decode(&back, wide, sizeof wide) && back.e[0].kind == TK_LOG_DAMAGE && back.e[1].kind == TK_LOG_HEAL,
        "wider entries");
}

static void characters(void)
{
  fresh();
  add(TK_LOG_DAMAGE, 0, 5, 35);
  tk_log_cid(&l, MARA);
  CHECK(l.count == 1, "same character kept the entries");
  tk_log_cid(&l, BRAM);
  CHECK(!l.count && l.next == 1 && !memcmp(l.cid, BRAM, 8), "other character empties, numbers go on");
}

int main(void)
{
  examples();
  ring();
  stack();
  reading();
  characters();
  printf("r3_log: %d checks, %d failed\n", checks, fails);
  return fails != 0;
}
