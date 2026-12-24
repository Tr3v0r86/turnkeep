#include "tk_cbor.h"

static bool utf8_ok(const uint8_t *p, uint32_t n)
{
  uint32_t i = 0;
  while (i < n) {
    uint8_t b = p[i++];
    uint32_t cp, min;
    int more;
    if (b < 0x80) continue;
    if ((b & 0xE0) == 0xC0) { cp = b & 0x1F; more = 1; min = 0x80; }
    else if ((b & 0xF0) == 0xE0) { cp = b & 0x0F; more = 2; min = 0x800; }
    else if ((b & 0xF8) == 0xF0) { cp = b & 0x07; more = 3; min = 0x10000; }
    else return false;
    while (more--) {
      if (i >= n || (p[i] & 0xC0) != 0x80) return false;
      cp = (cp << 6) | (p[i++] & 0x3F);
    }
    if (cp < min || cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
  }
  return true;
}

/* Reads one head with every profile rule that applies to a head. */
static bool head(tk_cur_t *c, tk_item_t *it)
{
  if (c->pos >= c->n) return false;
  uint8_t first = c->p[c->pos++];
  uint8_t major = first >> 5, info = first & 31;
  if (major >= 6) return false;
  uint32_t n = info;
  if (info >= 24) {
    if (info > 26) return false;
    size_t size = (size_t)1 << (info - 24);
    if (size > c->n - c->pos) return false;
    n = 0;
    for (size_t i = 0; i < size; i++) n = (n << 8) | c->p[c->pos++];
    if (n < (info == 24 ? 24u : info == 25 ? 0x100u : 0x10000u)) return false;
  }
  it->major = major;
  it->n = n;
  return true;
}

static bool item(tk_cur_t *c, int depth)
{
  tk_item_t it;
  if (!head(c, &it)) return false;
  if (it.major == TK_CB_UINT) return true;
  if (it.major == TK_CB_NEG) return it.n <= 0x7FFFFFFFu;
  if (it.major == TK_CB_BYTES || it.major == TK_CB_TEXT) {
    if (it.n > c->n - c->pos) return false;
    if (it.major == TK_CB_TEXT && !utf8_ok(c->p + c->pos, it.n)) return false;
    c->pos += it.n;
    return true;
  }
  if (++depth > 4) return false;
  bool have_last = false;
  uint32_t last = 0;
  for (uint32_t i = 0; i < it.n; i++) {
    if (it.major == TK_CB_MAP) {
      tk_cur_t k = *c;
      tk_item_t key;
      if (!head(&k, &key) || key.major != TK_CB_UINT) return false;
      if (have_last && key.n <= last) return false;
      have_last = true;
      last = key.n;
      c->pos = k.pos;
    }
    if (!item(c, depth)) return false;
  }
  return true;
}

bool tk_cbor_check(const uint8_t *p, size_t n, bool bundle)
{
  tk_cur_t c = { p, n, 0 };
  return item(&c, bundle ? -1 : 0) && c.pos == n;
}

tk_item_t tk_cbor_next(tk_cur_t *c)
{
  tk_item_t it = { 0, 0 };
  if (!head(c, &it)) c->pos = c->n;
  return it;
}

void tk_cbor_skip(tk_cur_t *c)
{
  tk_item_t it = tk_cbor_next(c);
  if (it.major == TK_CB_BYTES || it.major == TK_CB_TEXT) c->pos += it.n;
  else if (it.major == TK_CB_ARRAY) for (uint32_t i = 0; i < it.n && c->pos < c->n; i++) tk_cbor_skip(c);
  else if (it.major == TK_CB_MAP)
    for (uint32_t i = 0; i < it.n && c->pos < c->n; i++) { tk_cbor_skip(c); tk_cbor_skip(c); }
}

bool tk_cbor_find(tk_cur_t map, uint32_t key, tk_cur_t *out)
{
  tk_item_t m = tk_cbor_next(&map);
  if (m.major != TK_CB_MAP) return false;
  for (uint32_t i = 0; i < m.n; i++) {
    tk_item_t k = tk_cbor_next(&map);
    if (k.n == key) { *out = map; return true; }
    tk_cbor_skip(&map);
  }
  return false;
}
