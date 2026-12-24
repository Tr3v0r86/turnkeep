#ifndef BSP_DISPLAY_H
#define BSP_DISPLAY_H
#include "esp_err.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_panel_ops.h"

/* Power hold, i80 bus and ST7789. The backlight stays off until bsp_display_backlight(). */
esp_err_t bsp_display_init(esp_lcd_panel_io_handle_t *io, esp_lcd_panel_handle_t *panel);
void bsp_display_backlight(int percent);
void bsp_display_power_off(esp_lcd_panel_handle_t panel);
#endif
