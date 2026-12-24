/* CRC32 (ISO-HDLC) and the USB serial wrap (TRANSFER-PROTOCOL 1.3 and 2.6). */
#ifndef TK_WIRE_H
#define TK_WIRE_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define TK_FRAME_MAX 244
#define TK_WRAP_MAX 250

uint32_t tk_crc32(uint32_t crc, const uint8_t *p, size_t n); /* start 0, chainable */

/* n <= TK_FRAME_MAX; returns the wire length including the 0x00, or 0. */
size_t tk_wrap(const uint8_t *f, size_t n, uint8_t out[TK_WRAP_MAX]);

typedef struct {
  uint16_t n;
  bool over;
  uint8_t buf[249];
} tk_unwrap_t; /* zero-initialise */

/* Returns the frame length when `byte` ends a good block, else 0. */
size_t tk_unwrap_push(tk_unwrap_t *u, uint8_t byte, uint8_t out[249]);
#endif
