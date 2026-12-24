#include "tk_wire.h"

uint32_t tk_crc32(uint32_t crc, const uint8_t *p, size_t n)
{
  crc = ~crc;
  while (n--) {
    crc ^= *p++;
    for (int i = 0; i < 8; i++) crc = (crc >> 1) ^ (0xEDB88320u & (0u - (crc & 1u)));
  }
  return ~crc;
}

size_t tk_wrap(const uint8_t *f, size_t n, uint8_t out[TK_WRAP_MAX])
{
  if (n > TK_FRAME_MAX) return 0;
  uint32_t c = tk_crc32(0, f, n);
  size_t at = 0, len = 1;
  uint8_t code = 1;
  for (size_t i = 0; i < n + 4; i++) {
    uint8_t b = i < n ? f[i] : (uint8_t)(c >> (8 * (i - n)));
    if (b != 0) { out[len++] = b; code++; }
    if (b == 0 || code == 255) { out[at] = code; at = len++; code = 1; }
  }
  out[at] = code;
  out[len++] = 0;
  return len;
}

size_t tk_unwrap_push(tk_unwrap_t *u, uint8_t byte, uint8_t out[249])
{
  if (byte != 0) {
    if (u->n >= sizeof u->buf) u->over = true;
    else u->buf[u->n++] = byte;
    return 0;
  }
  size_t n = u->n, i = 0, len = 0;
  bool over = u->over;
  u->n = 0;
  u->over = false;
  if (over || n == 0) return 0;
  while (i < n) {
    uint8_t code = u->buf[i++];
    if (i + code - 1 > n) return 0;
    for (uint8_t k = 1; k < code; k++) out[len++] = u->buf[i++];
    if (code != 255 && i < n) out[len++] = 0;
  }
  if (len < 6) return 0;
  len -= 4;
  uint32_t want = (uint32_t)out[len] | ((uint32_t)out[len + 1] << 8) |
                  ((uint32_t)out[len + 2] << 16) | ((uint32_t)out[len + 3] << 24);
  return tk_crc32(0, out, len) == want ? len : 0;
}
