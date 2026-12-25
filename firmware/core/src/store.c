#include <string.h>
#include "tk_store.h"
#include "tk_wire.h"

static const char *const PK[2] = { "pk0", "pk1" };
static const char *const PL[2] = { "pl0", "pl1" };

static void put_crc(uint8_t *p, size_t n)
{
  uint32_t c = tk_crc32(0, p, n);
  for (int i = 0; i < 4; i++) p[n + i] = (uint8_t)(c >> (8 * i));
}

/* Length of the payload of a stored blob, -1 missing, -2 bad. */
static int get_blob(tk_store_t *st, const char *key, uint8_t *buf, size_t cap)
{
  int n = st->kv.get(st->kv.ctx, key, buf, cap);
  if (n < 0) return -1;
  if (n < 5) return -2;
  n -= 4;
  uint32_t want = (uint32_t)buf[n] | ((uint32_t)buf[n + 1] << 8) | ((uint32_t)buf[n + 2] << 16) |
                  ((uint32_t)buf[n + 3] << 24);
  return tk_crc32(0, buf, (size_t)n) == want ? n : -2;
}

/* Verify and decode a pack slot into buf and *pack; the length or -1. */
static int load_pack(tk_store_t *st, int s, tk_pack_t *pack)
{
  int n = get_blob(st, PK[s], st->buf, sizeof st->buf);
  return n > 0 && !tk_pack_decode(st->buf, (size_t)n, pack).code ? n : -1;
}

/* 1 ok, 0 missing, -1 unreadable */
static int load_play(tk_store_t *st, int s, const tk_pack_t *pack, tk_play_t *play)
{
  int n = get_blob(st, PL[s], st->small, sizeof st->small);
  if (n == -1) return 0;
  return n > 0 && !tk_play_decode(st->small, (size_t)n, pack, play).code ? 1 : -1;
}

/* seq of a stored play state that verifies, whatever its pack */
static bool load_seq(tk_store_t *st, int s, uint32_t *seq)
{
  int n = get_blob(st, PL[s], st->small, sizeof st->small);
  return n > 0 && tk_play_seq(st->small, (size_t)n, seq);
}

static bool new_epoch(tk_store_t *st, uint16_t (*rnd)(void))
{
  uint16_t old = st->epoch, e = rnd();
  for (int i = 0; i < 4 && (e == 0 || e == old); i++) e = rnd();
  if (e == 0 || e == old) e = (uint16_t)(old + 1 ? old + 1 : 1);
  st->epoch = e;
  uint8_t b[2] = { (uint8_t)e, (uint8_t)(e >> 8) };
  return st->kv.set(st->kv.ctx, "ep", b, 2);
}

static bool write_play(tk_store_t *st, int s, const tk_pack_t *pack, const tk_play_t *play)
{
  size_t n = tk_play_encode(pack, play, st->small);
  put_crc(st->small, n);
  return st->kv.set(st->kv.ctx, PL[s], st->small, n + 4);
}

static bool write_act(tk_store_t *st, int s)
{
  uint8_t b = (uint8_t)s;
  if (!st->kv.set(st->kv.ctx, "act", &b, 1)) return false;
  st->act = s;
  return true;
}

unsigned tk_store_boot(tk_store_t *st, const tk_kv_t *kv, uint16_t (*rnd)(void), tk_char_t *out)
{
  unsigned flags = 0;
  uint8_t b[2];
  st->kv = *kv;
  st->act = -1;
  st->epoch = 0;
  st->seq_high = 0;
  if (kv->get(kv->ctx, "ep", b, 2) == 2) st->epoch = (uint16_t)(b[0] | (b[1] << 8));
  if (!st->epoch) new_epoch(st, rnd);
  if (kv->get(kv->ctx, "act", b, 1) != 1 || b[0] > 1) return 0;
  for (int s = 0; s < 2; s++) {
    uint32_t seq;
    if (load_seq(st, s, &seq) && seq > st->seq_high) st->seq_high = seq;
  }
  int s = b[0];
  int n = load_pack(st, s, &out->pack);
  if (n < 0) {
    s = 1 - s;
    n = load_pack(st, s, &out->pack);
    if (n < 0 || load_play(st, s, &out->pack, &out->play) != 1) return 0;
    flags |= TK_BOOT_FELL_BACK;
    write_act(st, s);
  }
  st->act = s;
  memcpy(out->bytes, st->buf, (size_t)n);
  out->len = (uint16_t)n;
  if (load_play(st, s, &out->pack, &out->play) != 1) {
    new_epoch(st, rnd);
    tk_play_fresh(&out->pack, st->seq_high + 1, &out->play);
    if (write_play(st, s, &out->pack, &out->play)) st->seq_high++;
    flags |= TK_BOOT_PLAY_RESET;
  }
  flags |= TK_BOOT_HAVE;
  /* A present but unreadable inactive play state also forgets what was issued. */
  int other = 1 - s, pn = load_pack(st, other, &st->tmp_pack);
  int pl = get_blob(st, PL[other], st->small, sizeof st->small);
  uint32_t seq;
  if (pl == -2 || (pl > 0 && !tk_play_seq(st->small, (size_t)pl, &seq))) new_epoch(st, rnd);
  if (pn > 0 && load_play(st, other, &st->tmp_pack, &st->tmp_play) == 1) flags |= TK_BOOT_ROLLBACK;
  return flags;
}

int tk_store_get(tk_store_t *st, const char *key, uint8_t *buf, size_t cap)
{
  return get_blob(st, key, buf, cap);
}

bool tk_store_put(tk_store_t *st, const char *key, uint8_t *buf, size_t n)
{
  put_crc(buf, n);
  return st->kv.set(st->kv.ctx, key, buf, n + 4);
}

bool tk_store_new_epoch(tk_store_t *st, uint16_t (*rnd)(void)) { return new_epoch(st, rnd); }

bool tk_store_activate(tk_store_t *st, const tk_char_t *c)
{
  int s = st->act < 0 ? 0 : 1 - st->act;
  if (!st->kv.erase(st->kv.ctx, PL[s])) return false;
  memcpy(st->buf, c->bytes, c->len);
  put_crc(st->buf, c->len);
  if (!st->kv.set(st->kv.ctx, PK[s], st->buf, (size_t)c->len + 4)) return false;
  if (!write_play(st, s, &c->pack, &c->play)) return false;
  /* read both back */
  if (load_pack(st, s, &st->tmp_pack) != c->len || memcmp(st->buf, c->bytes, c->len)) return false;
  if (load_play(st, s, &st->tmp_pack, &st->tmp_play) != 1) return false;
  if (!write_act(st, s)) {
    /* a refused sheet must not be offered as the rollback copy */
    st->kv.erase(st->kv.ctx, PL[s]);
    st->kv.erase(st->kv.ctx, PK[s]);
    return false;
  }
  if (c->play.seq > st->seq_high) st->seq_high = c->play.seq;
  return true;
}

bool tk_store_save_play(tk_store_t *st, const tk_char_t *c)
{
  if (st->act < 0 || !write_play(st, st->act, &c->pack, &c->play)) return false;
  if (c->play.seq > st->seq_high) st->seq_high = c->play.seq;
  return true;
}

bool tk_store_swap(tk_store_t *st, const tk_char_t *c)
{
  if (st->act < 0) return false;
  int s = 1 - st->act;
  if (!write_play(st, s, &c->pack, &c->play)) return false;
  if (load_play(st, s, &c->pack, &st->tmp_play) != 1) return false;
  if (!write_act(st, s)) return false;
  if (c->play.seq > st->seq_high) st->seq_high = c->play.seq;
  return true;
}

bool tk_store_peek_other(tk_store_t *st, tk_char_t *out)
{
  if (st->act < 0) return false;
  int s = 1 - st->act;
  tk_pack_t *pack = out ? &out->pack : &st->tmp_pack;
  tk_play_t *play = out ? &out->play : &st->tmp_play;
  int n = load_pack(st, s, pack);
  if (n < 0 || load_play(st, s, pack, play) != 1) return false;
  if (out) {
    memcpy(out->bytes, st->buf, (size_t)n);
    out->len = (uint16_t)n;
  }
  return true;
}
