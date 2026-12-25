/* One LVGL object; its draw-main handler walks the draw list. */
#include <string.h>
#include "lvgl.h"
#include "ui_lvgl.h"

extern const lv_font_t tk_h104, tk_h90, tk_b28, tk_b20, tk_r20;

static tk_view_t shown;
static lv_obj_t *panel;
static const uint8_t *art;

void ui_lvgl_art(const uint8_t *pixels) { art = pixels; }

static void box(lv_layer_t *layer, int x, int y, int w, int h, uint32_t fill, int opa, int radius,
                uint32_t border, int border_w)
{
  static lv_draw_rect_dsc_t d;
  lv_area_t a = { x, y, x + w - 1, y + h - 1 };
  lv_draw_rect_dsc_init(&d);
  d.bg_color = lv_color_hex(fill);
  d.bg_opa = opa;
  d.radius = radius;
  d.border_color = lv_color_hex(border);
  d.border_width = border_w;
  d.border_opa = LV_OPA_COVER;
  lv_draw_rect(layer, &d, &a);
}

static void label(lv_layer_t *layer, const tk_cmd_t *c)
{
  static const lv_font_t *const fonts[] = { &tk_h104, &tk_h90, &tk_b28, &tk_b20, &tk_r20 };
  static lv_draw_label_dsc_t d;
  const lv_font_t *font = fonts[c->font];
  int top = c->y - (font->line_height - font->base_line);
  lv_area_t a = { c->x, top, c->x + c->w + 2, top + font->line_height - 1 };
  lv_draw_label_dsc_init(&d);
  d.color = lv_color_hex(c->rgb);
  d.font = font;
  d.text = c->text;
  d.text_local = 1;
  d.opa = LV_OPA_COVER;
  lv_draw_label(layer, &d, &a);
}

static void arc(lv_layer_t *layer, const tk_cmd_t *c, int end, uint32_t rgb)
{
  static lv_draw_arc_dsc_t d;
  lv_draw_arc_dsc_init(&d);
  d.color = lv_color_hex(rgb);
  d.width = 10;
  d.start_angle = 270;
  d.end_angle = 270 + end;
  d.center.x = c->x;
  d.center.y = c->y;
  d.radius = (uint16_t)(c->w / 2 + 5);
  d.opa = LV_OPA_COVER;
  lv_draw_arc(layer, &d);
}

static void image(lv_layer_t *layer, const tk_cmd_t *c)
{
  static lv_image_dsc_t img;
  static lv_draw_image_dsc_t d;
  lv_area_t a = { c->x, c->y, c->x + c->w - 1, c->y + c->h - 1 };
  if (!art) return;
  img.header.magic = LV_IMAGE_HEADER_MAGIC;
  img.header.cf = LV_COLOR_FORMAT_RGB565;
  img.header.w = c->w;
  img.header.h = c->h;
  img.header.stride = c->w * 2;
  img.data_size = (uint32_t)c->w * c->h * 2;
  img.data = art;
  lv_draw_image_dsc_init(&d);
  d.src = &img;
  lv_draw_image(layer, &d, &a);
}

static void draw(lv_event_t *e)
{
  lv_layer_t *layer = lv_event_get_layer(e);
  for (int i = 0; i < shown.n; i++) {
    const tk_cmd_t *c = &shown.c[i];
    if (c->op == TK_D_RECT) box(layer, c->x, c->y, c->w, c->h, c->rgb, LV_OPA_COVER, 0, 0, 0);
    else if (c->op == TK_D_TEXT) label(layer, c);
    else if (c->op == TK_D_IMAGE) image(layer, c);
    else if (c->op == TK_D_PIPS) {
      int size = c->h ? c->h : 14;
      for (int k = 0; k < c->n; k++) {
        bool full = k < c->full;
        uint32_t fill = k >= c->full - c->pending ? 0xFFB020u : c->rgb;
        box(layer, c->x + k * c->w - size / 2, c->y - size / 2, size, size, fill, full ? LV_OPA_COVER : LV_OPA_TRANSP,
            c->square ? 0 : LV_RADIUS_CIRCLE, full ? fill : 0x6A6A70u, 2);
      }
    } else {
      arc(layer, c, 360, 0x33333Au);
      if (c->n) arc(layer, c, 360 * c->n / 100, c->rgb);
    }
  }
}

void ui_lvgl_init(void)
{
  panel = lv_obj_create(lv_screen_active());
  lv_obj_remove_style_all(panel);
  lv_obj_set_size(panel, 170, 320);
  lv_obj_set_style_bg_color(panel, lv_color_hex(0), 0);
  lv_obj_set_style_bg_opa(panel, LV_OPA_COVER, 0);
  lv_obj_add_event_cb(panel, draw, LV_EVENT_DRAW_MAIN, NULL);
}

void ui_lvgl_show(const tk_view_t *v)
{
  if (v->n == shown.n && !memcmp(v->c, shown.c, sizeof v->c[0] * v->n)) return;
  shown = *v;
  lv_obj_invalidate(panel);
}
