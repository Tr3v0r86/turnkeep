/* portrait slots over raw flash (round 3, O). No heap, no partition API. */
#ifndef TK_ART_H
#define TK_ART_H
#include "tk_pack.h"

#define TK_ART_LEN 32784u        /* object 4 with pixels */
#define TK_ART_REMOVE 16u        /* object 4 that removes */
#define TK_ART_SIDE 128
#define TK_ART_SLOT 0x10000u     /* slot 0 at 0, slot 1 here */
#define TK_ART_AT 0x100u         /* object inside a slot */
#define TK_ART_ERASE 0x9000u     /* 9 sectors */

typedef struct {
  void *ctx;
  bool (*read)(void *ctx, uint32_t at, uint8_t *out, size_t n);
  bool (*erase)(void *ctx, uint32_t at, size_t n);  /* whole 4096-byte sectors */
  bool (*write)(void *ctx, uint32_t at, const uint8_t *p, size_t n);
} tk_flash_t;

typedef struct {
  tk_flash_t io;
  uint8_t *buf;      /* TK_ART_LEN bytes lent by the caller, NULL: feature off */
  uint32_t crc;      /* stored portrait of the active character, 0 none */
  uint8_t serial;    /* rises with each new picture in buf */
  bool filling;      /* buf holds a transfer, not the stored picture */
} tk_art_t;

bool tk_art_init(tk_art_t *a, const tk_flash_t *io, uint8_t *buf, size_t cap); /* false: off */
void tk_art_load(tk_art_t *a, const uint8_t cid[8]);     /* stored picture into buf; sets crc */
/* Version, format, sizes and exact length (E_DECODE), then cid (E_CID_MISMATCH). */
tk_err_t tk_art_check(const uint8_t *p, size_t n, const uint8_t cid[8]);
/* buf holds n received bytes whose CRC32 is crc. *unchanged: nothing was written. */
tk_err_t tk_art_commit(tk_art_t *a, const uint8_t cid[8], size_t n, uint32_t crc, bool *unchanged);
#endif
