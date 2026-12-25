/* Two slots of 64 KiB. A slot is good only once its header, written last, is good. */
#include <string.h>
#include "tk_art.h"
#include "tk_wire.h"

#define HEAD 24

static void wr32(uint8_t *p, uint32_t v)
{
  for (int i = 0; i < 4; i++) p[i] = (uint8_t)(v >> (8 * i));
}
static uint32_t rd32(const uint8_t *p)
{
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static bool header(const tk_art_t *a, int s, uint8_t h[HEAD])
{
  return a->io.read(a->io.ctx, (uint32_t)s * TK_ART_SLOT, h, HEAD) && !memcmp(h, "TKPT", 4) &&
         rd32(h + 4) == TK_ART_LEN && tk_crc32(0, h, 20) == rd32(h + 20);
}

bool tk_art_init(tk_art_t *a, const tk_flash_t *io, uint8_t *buf, size_t cap)
{
  memset(a, 0, sizeof *a);
  if (!io || !buf || cap < TK_ART_LEN) return false;
  a->io = *io;
  a->buf = buf;
  return true;
}

void tk_art_load(tk_art_t *a, const uint8_t cid[8])
{
  uint8_t h[HEAD];
  if (!a->buf) return;
  a->filling = false;
  a->crc = 0;
  a->serial++;
  for (int s = 0; s < 2 && !a->crc; s++)
    if (header(a, s, h) && !memcmp(h + 12, cid, 8) &&
        a->io.read(a->io.ctx, (uint32_t)s * TK_ART_SLOT + TK_ART_AT, a->buf, TK_ART_LEN) &&
        tk_crc32(0, a->buf, TK_ART_LEN) == rd32(h + 8))
      a->crc = rd32(h + 8);
}

tk_err_t tk_art_check(const uint8_t *p, size_t n, const uint8_t cid[8])
{
  tk_err_t e = { TK_E_DECODE, 0 };
  bool remove = n == TK_ART_REMOVE && !p[2] && !p[3];
  bool full = n == TK_ART_LEN && p[2] == TK_ART_SIDE && p[3] == TK_ART_SIDE;
  if (!(remove || full) || p[0] != 1 || p[1] != 1) return e;
  e.code = memcmp(p + 4, cid, 8) ? TK_E_CID_MISMATCH : TK_OK;
  return e;
}

static bool verify(const tk_art_t *a, uint32_t at, const uint8_t *p, size_t n)
{
  uint8_t back[64];
  for (size_t i = 0; i < n; i += sizeof back) {
    size_t k = n - i < sizeof back ? n - i : sizeof back;
    if (!a->io.read(a->io.ctx, at + (uint32_t)i, back, k) || memcmp(back, p + i, k)) return false;
  }
  return true;
}

static bool store(tk_art_t *a, const uint8_t cid[8], uint32_t crc)
{
  uint8_t h[HEAD];
  int at = -1, empty = -1;
  for (int s = 1; s >= 0; s--) {
    if (!header(a, s, h)) empty = s;
    else if (!memcmp(h + 12, cid, 8)) at = s;
  }
  if (at < 0) at = empty >= 0 ? empty : 0; /* both hold other characters: the first goes */
  uint32_t base = (uint32_t)at * TK_ART_SLOT;
  if (!a->io.erase(a->io.ctx, base, TK_ART_ERASE)) return false;
  if (!a->io.write(a->io.ctx, base + TK_ART_AT, a->buf, TK_ART_LEN)) return false;
  if (!verify(a, base + TK_ART_AT, a->buf, TK_ART_LEN)) return false;
  memcpy(h, "TKPT", 4);
  wr32(h + 4, TK_ART_LEN);
  wr32(h + 8, crc);
  memcpy(h + 12, cid, 8);
  wr32(h + 20, tk_crc32(0, h, 20));
  return a->io.write(a->io.ctx, base, h, HEAD) && verify(a, base, h, HEAD);
}

tk_err_t tk_art_commit(tk_art_t *a, const uint8_t cid[8], size_t n, uint32_t crc, bool *unchanged)
{
  *unchanged = false;
  if (!a->buf) return (tk_err_t){ TK_E_UNSUPPORTED, 4 };
  tk_err_t e = tk_art_check(a->buf, n, cid);
  if (e.code) return e;
  bool remove = n == TK_ART_REMOVE;
  if (remove ? !a->crc : a->crc == crc) {
    *unchanged = true;
  } else if (remove) {
    uint8_t h[HEAD];
    for (int s = 0; s < 2; s++)
      if (header(a, s, h) && !memcmp(h + 12, cid, 8) &&
          !a->io.erase(a->io.ctx, (uint32_t)s * TK_ART_SLOT, 0x1000))
        return (tk_err_t){ TK_E_STORAGE, 0 };
    a->crc = 0;
  } else {
    if (!store(a, cid, crc)) {
      a->crc = 0; /* reloaded from flash once the transfer is gone */
      return (tk_err_t){ TK_E_STORAGE, 0 };
    }
    a->crc = crc;
    a->serial++;
  }
  a->filling = false;
  return e;
}
