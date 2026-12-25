/* Host stand-in for the few LVGL 9 names used by the fonts and ui_lvgl.c.
 * It exists so those files can be compiled and the fonts drawn on a PC. It is NOT LVGL and
 * proves nothing about the real API: that needs an ESP-IDF build. */
#ifndef TK_SHIM_LVGL_H
#define TK_SHIM_LVGL_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define LV_ATTRIBUTE_LARGE_CONST
#define LV_FONT_FMT_TXT_CMAP_FORMAT0_TINY 2
#define LV_FONT_SUBPX_NONE 0

typedef struct {
  uint32_t bitmap_index, adv_w;
  uint16_t box_w, box_h;
  int16_t ofs_x, ofs_y;
} lv_font_fmt_txt_glyph_dsc_t;
typedef struct {
  uint32_t range_start;
  uint16_t range_length, glyph_id_start;
  const uint16_t *unicode_list;
  const void *glyph_id_ofs_list;
  uint16_t list_length;
  int type;
} lv_font_fmt_txt_cmap_t;
typedef struct {
  const uint8_t *glyph_bitmap;
  const lv_font_fmt_txt_glyph_dsc_t *glyph_dsc;
  const lv_font_fmt_txt_cmap_t *cmaps;
  const void *kern_dsc;
  uint16_t kern_scale;
  uint16_t cmap_num, bpp, kern_classes, bitmap_format;
} lv_font_fmt_txt_dsc_t;
typedef struct {
  void (*get_glyph_dsc)(void);
  void (*get_glyph_bitmap)(void);
  int32_t line_height, base_line;
  int subpx;
  int8_t underline_position, underline_thickness;
  const void *dsc;
  const void *fallback;
  void *user_data;
} lv_font_t;
void lv_font_get_glyph_dsc_fmt_txt(void);
void lv_font_get_bitmap_fmt_txt(void);

/* drawing */
typedef struct { uint32_t v; } lv_color_t;
typedef struct lv_obj lv_obj_t;
typedef struct lv_layer lv_layer_t;
typedef struct lv_event lv_event_t;
typedef struct { int32_t x1, y1, x2, y2; } lv_area_t;
typedef struct { int32_t x, y; } lv_point_t;
typedef struct { lv_color_t bg_color, border_color; int bg_opa, border_opa; int32_t radius, border_width; } lv_draw_rect_dsc_t;
typedef struct { lv_color_t color; const lv_font_t *font; const char *text; int opa; unsigned text_local; } lv_draw_label_dsc_t;
typedef struct { lv_color_t color; int32_t width, start_angle, end_angle; lv_point_t center; uint16_t radius; int opa; } lv_draw_arc_dsc_t;

#define LV_OPA_TRANSP 0
#define LV_OPA_COVER 255
#define LV_RADIUS_CIRCLE 0x7FFF
#define LV_EVENT_DRAW_MAIN 1

#define LV_IMAGE_HEADER_MAGIC 0x19
#define LV_COLOR_FORMAT_RGB565 0x12
typedef struct { uint32_t magic, cf, w, h, stride; } lv_image_header_t;
typedef struct { lv_image_header_t header; uint32_t data_size; const uint8_t *data; } lv_image_dsc_t;
typedef struct { const void *src; } lv_draw_image_dsc_t;
void lv_draw_image_dsc_init(lv_draw_image_dsc_t *d);
void lv_draw_image(lv_layer_t *l, const lv_draw_image_dsc_t *d, const lv_area_t *a);
lv_color_t lv_color_hex(uint32_t c);
lv_obj_t *lv_screen_active(void);
lv_obj_t *lv_obj_create(lv_obj_t *parent);
void lv_obj_remove_style_all(lv_obj_t *o);
void lv_obj_set_size(lv_obj_t *o, int32_t w, int32_t h);
void lv_obj_set_style_bg_color(lv_obj_t *o, lv_color_t c, uint32_t sel);
void lv_obj_set_style_bg_opa(lv_obj_t *o, int opa, uint32_t sel);
void lv_obj_add_event_cb(lv_obj_t *o, void (*cb)(lv_event_t *), int filter, void *user);
void lv_obj_invalidate(const lv_obj_t *o);
lv_layer_t *lv_event_get_layer(lv_event_t *e);
void lv_draw_rect_dsc_init(lv_draw_rect_dsc_t *d);
void lv_draw_label_dsc_init(lv_draw_label_dsc_t *d);
void lv_draw_arc_dsc_init(lv_draw_arc_dsc_t *d);
void lv_draw_rect(lv_layer_t *l, const lv_draw_rect_dsc_t *d, const lv_area_t *a);
void lv_draw_label(lv_layer_t *l, const lv_draw_label_dsc_t *d, const lv_area_t *a);
void lv_draw_arc(lv_layer_t *l, const lv_draw_arc_dsc_t *d);
#endif
