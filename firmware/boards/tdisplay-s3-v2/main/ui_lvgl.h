#ifndef UI_LVGL_H
#define UI_LVGL_H
#include "tk_view.h"

/* Both calls need the LVGL lock. */
void ui_lvgl_init(void);
void ui_lvgl_show(const tk_view_t *v); /* copies, and redraws only on change */
#endif
