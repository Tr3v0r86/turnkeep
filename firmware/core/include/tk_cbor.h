/* The deterministic CBOR subset of CHARACTER-PACK-V2 1.2: check the whole object, then walk it. */
#ifndef TK_CBOR_H
#define TK_CBOR_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

enum { TK_CB_UINT = 0, TK_CB_NEG = 1, TK_CB_BYTES = 2, TK_CB_TEXT = 3, TK_CB_ARRAY = 4, TK_CB_MAP = 5 };

typedef struct {
  const uint8_t *p;
  size_t n, pos;
} tk_cur_t;

typedef struct {
  uint8_t major;
  uint32_t n;
} tk_item_t;

/* One item, nothing after it. For a bundle the outer array does not count towards the depth. */
bool tk_cbor_check(const uint8_t *p, size_t n, bool bundle);

/* The calls below are for checked input only. */
tk_item_t tk_cbor_next(tk_cur_t *c); /* strings: the caller advances pos by n */
void tk_cbor_skip(tk_cur_t *c);
/* In the map at `map`, leave `out` at the value of `key`. */
bool tk_cbor_find(tk_cur_t map, uint32_t key, tk_cur_t *out);
#endif
