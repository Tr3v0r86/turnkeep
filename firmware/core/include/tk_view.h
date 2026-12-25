/* The screen as a short draw list for the 170 x 320 portrait panel. */
#ifndef TK_VIEW_H
#define TK_VIEW_H
#include <stdbool.h>
#include <stdint.h>

struct tk_box;

typedef enum { TK_D_RECT, TK_D_TEXT, TK_D_PIPS, TK_D_RING, TK_D_IMAGE } tk_op_t;
typedef enum { TK_F_H104, TK_F_H90, TK_F_B28, TK_F_B20, TK_F_R20 } tk_font_id_t;

/* TEXT: x left edge, y baseline, w measured width.
 * PIPS: x,y first centre, w pitch, h diameter (0: 14), n pips, the first `full` filled, the last
 *       `pending` of those amber.
 * RING: x,y centre, w diameter, n percent.
 * IMAGE: the portrait, x,y top left, w x h pixels of box->art.buf + 16 (RGB565, little-endian);
 *        n rises with each new picture. */
typedef struct {
  uint8_t op, font, n, full, pending, square;
  int16_t x, y, w, h;
  uint32_t rgb;
  char text[40];
} tk_cmd_t;

#define TK_VIEW_MAX 64
typedef struct {
  uint8_t n;
  bool overflow; /* a command or a text fell outside the panel margins */
  tk_cmd_t c[TK_VIEW_MAX];
} tk_view_t;

int tk_text_w(tk_font_id_t font, const char *text); /* table from ttf2lv.py */
#endif
