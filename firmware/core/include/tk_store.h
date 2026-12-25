/* Two-slot character storage and atomic activation (protocol 5.2). */
#ifndef TK_STORE_H
#define TK_STORE_H
#include "tk_pack.h"

typedef struct {
  void *ctx;
  int (*get)(void *ctx, const char *key, uint8_t *buf, size_t cap); /* length, or -1 */
  bool (*set)(void *ctx, const char *key, const uint8_t *p, size_t n); /* commits */
  bool (*erase)(void *ctx, const char *key);                          /* missing is success */
} tk_kv_t;

enum { TK_BOOT_HAVE = 1, TK_BOOT_ROLLBACK = 2, TK_BOOT_PLAY_RESET = 4, TK_BOOT_FELL_BACK = 8 };

typedef struct {
  tk_kv_t kv;
  int act; /* -1 none */
  uint16_t epoch;
  uint32_t seq_high;
  uint8_t buf[TK_PACK_CAP + 4];
  uint8_t small[TK_PLAY_CAP + 4];
  tk_pack_t tmp_pack;
  tk_play_t tmp_play;
} tk_store_t;

unsigned tk_store_boot(tk_store_t *st, const tk_kv_t *kv, uint16_t (*rnd)(void), tk_char_t *out);
bool tk_store_activate(tk_store_t *st, const tk_char_t *c); /* into the other slot, `act` last */
bool tk_store_save_play(tk_store_t *st, const tk_char_t *c);
bool tk_store_swap(tk_store_t *st, const tk_char_t *c);     /* rollback: other slot, new play */
bool tk_store_peek_other(tk_store_t *st, tk_char_t *out);   /* out NULL: does it exist */

/* Small blobs stored with their CRC32 (role, party code and counter, session log).
 * get: the payload length, -1 missing, -2 bad. put: buf has room for 4 bytes after n. */
int tk_store_get(tk_store_t *st, const char *key, uint8_t *buf, size_t cap);
bool tk_store_put(tk_store_t *st, const char *key, uint8_t *buf, size_t n);
bool tk_store_new_epoch(tk_store_t *st, uint16_t (*rnd)(void)); /* false: not stored */
#endif
