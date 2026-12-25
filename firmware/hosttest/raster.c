/* Draws a view with the generated device fonts into a PPM. An approximation of LVGL, not LVGL. */
#include <math.h>
#include <stdio.h>
#include <string.h>
#include "lvgl.h"
#include "raster.h"

extern const lv_font_t tk_h104, tk_h90, tk_b28, tk_b20, tk_r20;
void lv_font_get_glyph_dsc_fmt_txt(void) {}
void lv_font_get_bitmap_fmt_txt(void) {}

#define W 170
#define H 320
static uint8_t px[H][W][3];

static void blend(int x, int y, uint32_t rgb, int a)
{
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  for (int i = 0; i < 3; i++) {
    int c = (rgb >> (16 - 8 * i)) & 255;
    px[y][x][i] = (uint8_t)(px[y][x][i] + (c - px[y][x][i]) * a / 255);
  }
}

static const lv_font_fmt_txt_glyph_dsc_t *glyph(const lv_font_fmt_txt_dsc_t *d, uint32_t cp)
{
  for (int i = 0; i < d->cmap_num; i++) {
    const lv_font_fmt_txt_cmap_t *m = &d->cmaps[i];
    if (cp >= m->range_start && cp < m->range_start + m->range_length)
      return &d->glyph_dsc[m->glyph_id_start + cp - m->range_start];
  }
  return NULL;
}

static void draw_text(const lv_font_t *f, const char *s, int x, int base, uint32_t rgb)
{
  const lv_font_fmt_txt_dsc_t *d = f->dsc;
  for (const uint8_t *p = (const uint8_t *)s; *p; p++) {
    uint32_t cp = *p;
    if (cp == 0xC2 && p[1]) cp = *++p;
    const lv_font_fmt_txt_glyph_dsc_t *g = glyph(d, cp);
    if (!g) continue;
    const uint8_t *bits = d->glyph_bitmap + g->bitmap_index;
    int n = 0;
    for (int row = 0; row < g->box_h; row++)
      for (int col = 0; col < g->box_w; col++, n++) {
        int a = (n & 1) ? bits[n / 2] & 15 : bits[n / 2] >> 4;
        blend(x + g->ofs_x + col, base - g->ofs_y - g->box_h + row, rgb, a * 17);
      }
    x += (int)((g->adv_w + 8) >> 4);
  }
}

static void image(const uint8_t *p, int x, int y, int w, int h)
{
  for (int row = 0; p && row < h; row++)
    for (int col = 0; col < w; col++, p += 2) {
      uint32_t c = p[0] | (p[1] << 8);
      uint32_t r = (c >> 11) * 255 / 31, g = ((c >> 5) & 63) * 255 / 63, b = (c & 31) * 255 / 31;
      blend(x + col, y + row, (r << 16) | (g << 8) | b, 255);
    }
}

static void pip(int cx, int cy, int d, bool full, bool square, uint32_t fill)
{
  int half = d / 2;
  for (int y = cy - half; y <= cy + half; y++)
    for (int x = cx - half; x <= cx + half; x++) {
      double dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      double r = square ? fmax(fabs(dx), fabs(dy)) : sqrt(dx * dx + dy * dy);
      if (r > half) continue;
      if (full) blend(x, y, fill, 255);
      else if (r >= half - 2) blend(x, y, 0x6A6A70, 255);
    }
}

static void ring(int cx, int cy, int diameter, int pct, uint32_t rgb)
{
  int outer = diameter / 2 + 5, inner = diameter / 2 - 5;
  for (int y = cy - outer; y <= cy + outer; y++)
    for (int x = cx - outer; x <= cx + outer; x++) {
      double dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = sqrt(dx * dx + dy * dy);
      if (r > outer || r < inner) continue;
      double turn = atan2(dx, -dy) / 6.283185307179586;
      if (turn < 0) turn += 1;
      blend(x, y, turn * 100 < pct ? rgb : 0x33333A, 255);
    }
}

bool raster_ppm(const tk_view_t *v, const uint8_t *img, const char *path)
{
  static const lv_font_t *const fonts[] = { &tk_h104, &tk_h90, &tk_b28, &tk_b20, &tk_r20 };
  memset(px, 0, sizeof px);
  for (int i = 0; i < v->n; i++) {
    const tk_cmd_t *c = &v->c[i];
    if (c->op == TK_D_RECT)
      for (int y = c->y; y < c->y + c->h; y++)
        for (int x = c->x; x < c->x + c->w; x++) blend(x, y, c->rgb, 255);
    else if (c->op == TK_D_TEXT) draw_text(fonts[c->font], c->text, c->x, c->y, c->rgb);
    else if (c->op == TK_D_PIPS)
      for (int k = 0; k < c->n; k++)
        pip(c->x + k * c->w, c->y, c->h ? c->h : 14, k < c->full, c->square,
            k >= c->full - c->pending ? 0xFFB020 : c->rgb);
    else if (c->op == TK_D_IMAGE) image(img, c->x, c->y, c->w, c->h);
    else ring(c->x, c->y, c->w, c->n, c->rgb);
  }
  FILE *f = fopen(path, "wb");
  if (!f) return false;
  fprintf(f, "P6\n%d %d\n255\n", W, H);
  bool ok = fwrite(px, 1, sizeof px, f) == sizeof px;
  return fclose(f) == 0 && ok;
}
