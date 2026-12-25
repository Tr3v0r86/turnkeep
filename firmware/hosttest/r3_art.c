/* Portrait, object 4 (ROUND3-SPEC.md 3.O): the slots on flash, and the receive path through the box.
 * usage: r3_art <vectors dir>. Needs the core, flash_mem.c, kv_mem.c. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "flash_mem.h"
#include "kv_mem.h"
#include "tk_box.h"
#include "tk_wire.h"

static int checks, fails;
#define CHECK(c, ...) do { checks++; if (!(c)) { if (fails++ < 20) { printf("FAIL %s:%d ", __FILE__, __LINE__); \
  printf(__VA_ARGS__); printf("\n"); } } } while (0)

#define GUARD 64
static const uint8_t MARA_CID[9] = "MARAVALE", BRAM_CID[9] = "BRAMTHRN", THIRD_CID[9] = "THIRDONE";

static void wr16(uint8_t *p, uint32_t v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); }
static void wr32(uint8_t *p, uint32_t v) { wr16(p, v); wr16(p + 2, v >> 16); }
static uint32_t rd32(const uint8_t *p)
{
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

/* Object 4. shade 0 is the test image of the spec; other values give other pictures. */
static uint32_t object(uint8_t *p, const uint8_t *cid, int shade)
{
  memset(p, 0, TK_ART_REMOVE);
  p[0] = p[1] = 1;
  p[2] = p[3] = TK_ART_SIDE;
  memcpy(p + 4, cid, 8);
  for (int y = 0; y < TK_ART_SIDE; y++)
    for (int x = 0; x < TK_ART_SIDE; x++)
      wr16(p + TK_ART_REMOVE + 2 * (y * TK_ART_SIDE + x),
           (uint32_t)((((x >> 2) << 11) | ((y >> 1) << 5) | ((x ^ y) >> 2)) ^ shade));
  return tk_crc32(0, p, TK_ART_LEN);
}

static uint32_t removal(uint8_t *p, const uint8_t *cid)
{
  memset(p, 0, TK_ART_REMOVE);
  p[0] = p[1] = 1;
  memcpy(p + 4, cid, 8);
  return tk_crc32(0, p, TK_ART_REMOVE);
}

static bool guarded(const uint8_t *g)
{
  for (int i = 0; i < GUARD; i++)
    if (g[i] != 0xA5) return false;
  return true;
}

/* ---- the slots ---- */
static flash_mem_t flash;
static tk_flash_t mem; /* flash_mem behind a recorder that can fail one kind of call */
static struct { char op; uint32_t at; size_t n; } seen[16];
static int n_seen;
static char broken; /* 'r', 'e' or 'w': that call fails */

static void note(char op, uint32_t at, size_t n)
{
  if (n_seen < 16) { seen[n_seen].op = op; seen[n_seen].at = at; seen[n_seen].n = n; n_seen++; }
}
static bool rec_read(void *ctx, uint32_t at, uint8_t *out, size_t n)
{
  (void)ctx;
  return broken != 'r' && mem.read(mem.ctx, at, out, n);
}
static bool rec_erase(void *ctx, uint32_t at, size_t n)
{
  (void)ctx;
  note('e', at, n);
  return broken != 'e' && mem.erase(mem.ctx, at, n);
}
static bool rec_write(void *ctx, uint32_t at, const uint8_t *p, size_t n)
{
  (void)ctx;
  note('w', at, n);
  return broken != 'w' && mem.write(mem.ctx, at, p, n);
}

static tk_art_t art;
static uint8_t art_buf[TK_ART_LEN + GUARD];
static bool same;

static void fresh(void)
{
  tk_flash_t io = { NULL, rec_read, rec_erase, rec_write };
  flash_mem_init(&flash);
  mem = flash_mem_ops(&flash);
  broken = 0;
  n_seen = 0;
  memset(art_buf, 0xA5, sizeof art_buf);
  CHECK(tk_art_init(&art, &io, art_buf, TK_ART_LEN), "init");
}

static tk_err_t commit(const uint8_t *cid, size_t n)
{
  return tk_art_commit(&art, cid, n, tk_crc32(0, art_buf, n), &same);
}

static tk_err_t put_picture(const uint8_t *cid, int shade)
{
  tk_art_load(&art, cid); /* the box always has the active character's loaded */
  object(art_buf, cid, shade);
  return commit(cid, TK_ART_LEN);
}

static uint32_t stored(const uint8_t *cid)
{
  tk_art_load(&art, cid);
  return art.crc;
}

static uint32_t crc_of(const uint8_t *cid, int shade)
{
  static uint8_t tmp[TK_ART_LEN];
  return object(tmp, cid, shade);
}

static void vector_tests(void)
{
  static uint8_t p[TK_ART_LEN];
  uint32_t c = object(p, MARA_CID, 0);
  CHECK(c == 0xe3ce0c50u, "test image crc %08x", (unsigned)c);
  c = removal(p, MARA_CID);
  CHECK(c == 0xaf96a98eu, "remove object crc %08x", (unsigned)c);
}

static void check_tests(void)
{
  static uint8_t p[TK_ART_LEN + 1];
  object(p, MARA_CID, 0);
  CHECK(!tk_art_check(p, TK_ART_LEN, MARA_CID).code, "good picture");
  CHECK(tk_art_check(p, TK_ART_LEN, BRAM_CID).code == TK_E_CID_MISMATCH, "other character");
  static const size_t bad_len[] = { 0, 1, 15, TK_ART_REMOVE, 17, TK_ART_LEN - 1, TK_ART_LEN + 1 };
  for (size_t i = 0; i < sizeof bad_len / sizeof *bad_len; i++)
    CHECK(tk_art_check(p, bad_len[i], MARA_CID).code == TK_E_DECODE, "length %u", (unsigned)bad_len[i]);
  static const uint8_t field[4] = { 0, 1, 2, 3 }, value[4] = { 2, 2, 64, 0 };
  for (int i = 0; i < 4; i++) {
    object(p, MARA_CID, 0);
    p[field[i]] = value[i];
    tk_err_t e = tk_art_check(p, TK_ART_LEN, BRAM_CID); /* the shape is judged before the character */
    CHECK(e.code == TK_E_DECODE && !e.detail, "byte %d", field[i]);
  }
  removal(p, MARA_CID);
  CHECK(!tk_art_check(p, TK_ART_REMOVE, MARA_CID).code, "good remove");
  CHECK(tk_art_check(p, TK_ART_REMOVE, BRAM_CID).code == TK_E_CID_MISMATCH, "remove, other character");
  CHECK(tk_art_check(p, TK_ART_LEN, MARA_CID).code == TK_E_DECODE, "no pixels");
}

static void slot_tests(void)
{
  tk_art_t off;
  tk_flash_t io = flash_mem_ops(&flash);
  CHECK(!tk_art_init(&off, &io, art_buf, TK_ART_LEN - 1), "short buffer");
  CHECK(!tk_art_init(&off, &io, NULL, TK_ART_LEN) && !tk_art_init(&off, NULL, art_buf, TK_ART_LEN), "nothing lent");
  CHECK(tk_art_commit(&off, MARA_CID, TK_ART_LEN, 1, &same).code == TK_E_UNSUPPORTED, "feature off");

  fresh();
  CHECK(!stored(MARA_CID), "empty flash");
  uint8_t serial = art.serial;
  CHECK(!put_picture(MARA_CID, 0).code && !same && art.crc == 0xe3ce0c50u && art.serial != serial, "store");
  /* 9 sectors, then the object, the header last */
  CHECK(n_seen == 3 && seen[0].op == 'e' && seen[0].at == 0 && seen[0].n == 9 * 4096, "erase");
  CHECK(seen[1].op == 'w' && seen[1].at == 0x100 && seen[1].n == TK_ART_LEN, "object");
  CHECK(seen[2].op == 'w' && seen[2].at == 0 && seen[2].n == 24, "header");
  CHECK(!memcmp(flash.b, "TKPT", 4) && rd32(flash.b + 4) == TK_ART_LEN && rd32(flash.b + 8) == 0xe3ce0c50u &&
          !memcmp(flash.b + 12, MARA_CID, 8) && rd32(flash.b + 20) == tk_crc32(0, flash.b, 20), "header bytes");
  object(art_buf, MARA_CID, 0);
  CHECK(!memcmp(flash.b + 0x100, art_buf, TK_ART_LEN), "object bytes");

  int ops = flash.ops;
  CHECK(!put_picture(MARA_CID, 0).code && same && flash.ops == ops, "the same picture wrote");
  CHECK(!put_picture(BRAM_CID, 1).code && !memcmp(flash.b + TK_ART_SLOT + 12, BRAM_CID, 8), "second slot");
  CHECK(!put_picture(MARA_CID, 2).code && !memcmp(flash.b + 12, MARA_CID, 8) &&
          stored(BRAM_CID) == crc_of(BRAM_CID, 1), "a replacement keeps its slot");
  CHECK(!put_picture(THIRD_CID, 3).code && stored(THIRD_CID) == crc_of(THIRD_CID, 3) && !stored(MARA_CID) &&
          stored(BRAM_CID) == crc_of(BRAM_CID, 1), "both full");

  /* loading puts the stored bytes back over whatever was in the buffer */
  memset(art_buf, 0, TK_ART_LEN);
  art.filling = true;
  tk_art_load(&art, BRAM_CID);
  CHECK(!art.filling && tk_crc32(0, art_buf, TK_ART_LEN) == art.crc && art.crc == crc_of(BRAM_CID, 1), "reload");

  flash.b[TK_ART_SLOT + 0x100 + 500] ^= 0x01;
  CHECK(!stored(BRAM_CID), "damaged pixels accepted");
  flash.b[TK_ART_SLOT + 0x100 + 500] ^= 0x01;
  flash.b[TK_ART_SLOT + 8] ^= 0x01;
  CHECK(!stored(BRAM_CID), "damaged header accepted");
  CHECK(guarded(art_buf + TK_ART_LEN), "guard bytes");
}

static void remove_tests(void)
{
  fresh();
  put_picture(MARA_CID, 0);
  put_picture(BRAM_CID, 1);
  tk_art_load(&art, MARA_CID);
  removal(art_buf, MARA_CID);
  n_seen = 0;
  CHECK(!commit(MARA_CID, TK_ART_REMOVE).code && !same && !art.crc, "remove");
  CHECK(n_seen == 1 && seen[0].op == 'e' && seen[0].at == 0 && seen[0].n == 4096, "first sector only");
  CHECK(!stored(MARA_CID) && stored(BRAM_CID) == crc_of(BRAM_CID, 1), "only this character's");
  int ops = flash.ops;
  tk_art_load(&art, MARA_CID);
  removal(art_buf, MARA_CID);
  CHECK(!commit(MARA_CID, TK_ART_REMOVE).code && same && flash.ops == ops, "remove again");
  CHECK(!put_picture(THIRD_CID, 3).code && stored(BRAM_CID) == crc_of(BRAM_CID, 1), "a freed slot is used first");
}

/* Power goes during each erase or write in turn; a picture is old, new or absent, never broken. */
static void cut_tests(void)
{
  for (int which = 0; which < 3; which++) {
    /* 0: the first picture, 1: a replacement, 2: a third character with both slots full */
    const uint8_t *cid = which == 2 ? THIRD_CID : MARA_CID;
    for (int cut = 0; cut <= 4; cut++) {
      fresh();
      if (which) put_picture(MARA_CID, 0);
      if (which) put_picture(BRAM_CID, 1);
      uint32_t old = which == 1 ? crc_of(MARA_CID, 0) : 0, want = crc_of(cid, 7);
      tk_art_load(&art, cid);
      object(art_buf, cid, 7);
      flash.cut_in = cut;
      tk_err_t e = commit(cid, TK_ART_LEN);
      flash.cut_in = -1;
      CHECK(!e.code || (e.code == TK_E_STORAGE && !art.crc), "case %d cut %d: code %d", which, cut, e.code);
      uint32_t got = stored(cid);
      CHECK(!got || got == old || got == want, "case %d cut %d: broken picture", which, cut);
      CHECK((got == want) == !e.code, "case %d cut %d: result and flash disagree", which, cut);
      if (which) CHECK(stored(BRAM_CID) == crc_of(BRAM_CID, 1), "case %d cut %d: the other slot", which, cut);
      CHECK(!put_picture(cid, 7).code && stored(cid) == want, "case %d cut %d: retry", which, cut);
    }
  }
  static const char calls[3] = { 'e', 'w', 'r' };
  for (int i = 0; i < 3; i++) {
    fresh();
    object(art_buf, MARA_CID, 0);
    broken = calls[i];
    CHECK(commit(MARA_CID, TK_ART_LEN).code == TK_E_STORAGE && !art.crc, "failing %c", calls[i]);
    broken = 0;
    CHECK(!stored(MARA_CID), "failing %c left a picture", calls[i]);
  }
  fresh();
  put_picture(MARA_CID, 0);
  removal(art_buf, MARA_CID);
  broken = 'e';
  CHECK(commit(MARA_CID, TK_ART_REMOVE).code == TK_E_STORAGE, "failing remove");
  broken = 0;
  CHECK(stored(MARA_CID) == crc_of(MARA_CID, 0), "a failed remove keeps the picture");
}

/* ---- the receive path, frames in and out of a whole box over USB ---- */
static tk_box_t box;
static kv_mem_t kv;
static uint8_t box_art[TK_ART_LEN + GUARD];
static uint8_t obj[TK_ART_LEN], mara[TK_PACK_CAP], bram[TK_PACK_CAP];
static size_t mara_n, bram_n;
static uint8_t last[20], last_len, next_txn;
static uint32_t now;
static uint16_t rnd(void) { return 0x1234; }

static void drain(void)
{
  uint8_t out[244], carrier;
  size_t n;
  while ((n = tk_box_tx(&box, out, &carrier)) != 0) {
    last_len = (uint8_t)(n > sizeof last ? sizeof last : n);
    memcpy(last, out, last_len);
    tk_box_tx_pop(&box);
  }
}

static void send(const uint8_t *f, size_t n)
{
  last_len = 0;
  memset(last, 0, sizeof last);
  tk_box_rx(&box, TK_USB, f, n, now += 10);
  drain();
  tk_box_poll(&box, false, false, now += 10);
  drain();
}

static void session(void)
{
  static const uint8_t hello[4] = { 1, 0, 2, 0 };
  tk_box_window(&box, 600000, now += 10);
  next_txn = 0;
  send(hello, sizeof hello);
  CHECK(last[0] == 0x81, "hello: %02x %02x", last[0], last[2]);
}

static void drop(void)
{
  tk_box_disconnect(&box, TK_USB, now += 10);
  tk_box_poll(&box, false, false, now += 10);
  drain();
}

static uint32_t art_crc_said(void)
{
  static const uint8_t ask[4] = { 0x0c, 0, 0, 0 };
  send(ask, sizeof ask);
  CHECK(last[0] == 0x8c && (last[2] & 1), "setup ack");
  return rd32(last + 4);
}

/* Returns the resume offset, or -1 with the error in last[]. */
static long begin(uint8_t type, const uint8_t *p, size_t length, uint32_t expect_rev)
{
  uint8_t f[18] = { 2, 0, type, 0 };
  f[1] = ++next_txn;
  wr16(f + 4, (uint32_t)length);
  wr32(f + 6, tk_crc32(0, p, length <= TK_ART_LEN ? length : 0));
  wr32(f + 10, expect_rev);
  send(f, sizeof f);
  return last[0] == 0x82 ? (long)(last[2] | (last[3] << 8)) : -1;
}

static void data(const uint8_t *p, size_t from, size_t to)
{
  uint8_t f[244];
  while (from < to) {
    size_t k = to - from < 240 ? to - from : 240;
    f[0] = 3;
    f[1] = next_txn;
    wr16(f + 2, (uint32_t)from);
    memcpy(f + 4, p + from, k);
    send(f, k + 4);
    from += k;
  }
}

/* The result byte of COMMIT_ACK, or minus the error code. */
static int commit_box(void)
{
  uint8_t f[2] = { 4, 0 };
  f[1] = next_txn;
  send(f, 2);
  return last[0] == 0x84 ? last[10] : last[0] == 0x7f ? -last[2] : -100;
}

static int push(uint8_t type, const uint8_t *p, size_t n, uint32_t expect_rev)
{
  if (begin(type, p, n, expect_rev) < 0) return -last[2];
  data(p, 0, n);
  return commit_box();
}

static bool guards(void)
{
  return guarded(box_art + TK_ART_LEN) && guarded(box.xfer.read); /* read[] follows staging[] */
}

static bool face_is(const uint8_t *cid, int shade)
{
  return !box.art.filling && box.art.crc == crc_of(cid, shade) &&
         tk_crc32(0, box_art, TK_ART_LEN) == box.art.crc;
}

static void box_tests(void)
{
  static const tk_cfg_t cfg = { 5000, true, false, false, 0, 0 };
  tk_kv_t ops = kv_mem_ops(&kv);
  tk_flash_t io;
  kv_mem_init(&kv);
  flash_mem_init(&flash);
  io = flash_mem_ops(&flash);
  tk_box_init(&box, &ops, rnd, &cfg, now = 1000);
  memset(box_art + TK_ART_LEN, 0xA5, GUARD);
  tk_box_art_init(&box, &io, box_art, TK_ART_LEN);

  session();
  object(obj, MARA_CID, 0);
  CHECK(begin(4, obj, TK_ART_LEN, 0) < 0 && last[2] == TK_E_NO_OBJECT, "portrait for an empty box");
  CHECK(push(1, mara, mara_n, 0) == 0, "mara: %d", last[2]);
  uint32_t rev = box.ch.pack.rev, seq = box.ch.play.seq;
  static tk_hist_t undo;
  undo = box.ledger.hist;
  memset(box.xfer.read, 0xA5, GUARD);

  /* refused at BEGIN, and a DATA frame past the announced length */
  CHECK(begin(4, obj, TK_ART_LEN + 1, rev) < 0 && last[2] == TK_E_TOO_LARGE, "32785 bytes");
  CHECK(begin(1, obj, TK_PACK_CAP + 1, rev) < 0 && last[2] == TK_E_TOO_LARGE, "4097 bytes");
  CHECK(begin(4, obj, 100, rev) == 0, "short announce");
  data(obj, 0, 240);
  CHECK(last[0] == 0x7f && last[2] == TK_E_LENGTH && guards(), "data past the length");
  CHECK(!box.art.filling && !box.art.crc, "buffer handed back after a refusal");

  CHECK(push(4, obj, TK_ART_LEN, rev) == 0, "picture: %d", last[2]);
  CHECK(art_crc_said() == 0xe3ce0c50u && face_is(MARA_CID, 0), "stored and loaded");
  CHECK(box.ch.pack.rev == rev && box.ch.play.seq == seq && !memcmp(&box.ledger.hist, &undo, sizeof undo), "a portrait changed the sheet");
  int writes = flash.ops;
  CHECK(push(4, obj, TK_ART_LEN, rev) == 1 && flash.ops == writes, "the same picture again");

  /* wrong character, size, version: refused at COMMIT, the stored picture comes back */
  object(obj, BRAM_CID, 0);
  CHECK(push(4, obj, TK_ART_LEN, rev) == -TK_E_CID_MISMATCH && face_is(MARA_CID, 0), "cid");
  object(obj, MARA_CID, 5);
  obj[2] = 64;
  CHECK(push(4, obj, TK_ART_LEN, rev) == -TK_E_DECODE && face_is(MARA_CID, 0), "size");
  object(obj, MARA_CID, 5);
  obj[0] = 2;
  CHECK(push(4, obj, TK_ART_LEN, rev) == -TK_E_DECODE && face_is(MARA_CID, 0), "version");
  CHECK(flash.ops == writes && guards(), "a refusal wrote");

  /* half sent, link drops, resumed to the end. The app asks SETUP again in between (4.4). */
  drop();
  session();
  object(obj, MARA_CID, 2);
  CHECK(begin(4, obj, TK_ART_LEN, rev) == 0, "begin");
  data(obj, 0, 16320);
  CHECK(box.art.filling, "half sent: no face");
  drop();
  session();
  CHECK(art_crc_said() == 0xe3ce0c50u, "SETUP names the stored picture while one is suspended");
  long at = begin(4, obj, TK_ART_LEN, rev);
  CHECK(at == 16320, "resume offset %ld", at);
  if (at >= 0) data(obj, (size_t)at, TK_ART_LEN);
  int r = commit_box();
  CHECK(r == 0 && face_is(MARA_CID, 2), "resumed picture: %d", r);

  /* half sent, link drops, then a PACK: the sheet is right and the stored picture is back */
  drop();
  session();
  object(obj, MARA_CID, 3);
  CHECK(begin(4, obj, TK_ART_LEN, rev) == 0, "begin");
  data(obj, 0, 16320);
  drop();
  session();
  CHECK(push(1, mara, mara_n, rev) == 1, "the same sheet: %d", last[2]);
  CHECK(face_is(MARA_CID, 2) && guards(), "stored picture after a PACK");
  CHECK(begin(4, obj, TK_ART_LEN, rev) == 0, "the dropped half is not resumed");
  drop();

  /* remove, then again */
  session();
  removal(obj, MARA_CID);
  CHECK(push(4, obj, TK_ART_REMOVE, rev) == 0 && art_crc_said() == 0, "remove: %d", last[2]);
  CHECK(push(4, obj, TK_ART_REMOVE, rev) == 1, "remove again: %d", last[2]);
  CHECK(push(4, obj, TK_ART_REMOVE, rev + 1) == -TK_E_REV_CONFLICT, "expect_rev");
  CHECK(box.ch.play.seq == seq && guards(), "removal changed the sheet");

  /* GET of object 4 is not supported */
  uint8_t get[3] = { 7, 0, 4 };
  get[1] = ++next_txn;
  send(get, sizeof get);
  CHECK(last[0] == 0x7f && last[2] == TK_E_UNSUPPORTED && last[3] == 4, "GET 4");

  /* flash that fails is E_STORAGE and the box carries on */
  object(obj, MARA_CID, 4);
  flash.cut_in = 0;
  CHECK(push(4, obj, TK_ART_LEN, rev) == -TK_E_STORAGE, "dead flash: %d", last[2]);
  flash.cut_in = -1;
  CHECK(!box.art.filling && !box.art.crc, "no face after a failed store");
  CHECK(push(4, obj, TK_ART_LEN, rev) == 0 && face_is(MARA_CID, 4), "stored once the flash is back");

  /* another character takes its own slot; going back shows the first picture again */
  CHECK(push(1, bram, bram_n, rev) >= 0 || last[0] == 0x8a, "bram");
  tk_box_answer(&box, true, now += 10);
  drain();
  tk_box_poll(&box, false, false, now += 10);
  CHECK(!memcmp(box.ch.pack.cid, BRAM_CID, 8) && !box.art.crc, "no picture for bram");
}

static size_t read_file(const char *dir, const char *name, uint8_t *out, size_t cap)
{
  char path[1024];
  snprintf(path, sizeof path, "%s/%s", dir, name);
  FILE *h = fopen(path, "rb");
  if (!h) { printf("cannot open %s\n", path); exit(2); }
  size_t n = fread(out, 1, cap, h);
  fclose(h);
  return n;
}

int main(int argc, char **argv)
{
  if (argc != 2) return 2;
  mara_n = read_file(argv[1], "packs/mara-vale.cbor", mara, sizeof mara);
  bram_n = read_file(argv[1], "packs/bram-thorn.cbor", bram, sizeof bram);
  static const struct { const char *name; void (*fn)(void); } groups[] = {
    { "art-vectors", vector_tests }, { "art-check", check_tests }, { "art-slots", slot_tests },
    { "art-remove", remove_tests }, { "art-cuts", cut_tests }, { "art-box", box_tests } };
  int total = 0;
  for (size_t i = 0; i < sizeof groups / sizeof *groups; i++) {
    checks = fails = 0;
    groups[i].fn();
    printf("group %s %d %d\n", groups[i].name, checks - fails, checks);
    total += fails;
  }
  return total ? 1 : 0;
}
