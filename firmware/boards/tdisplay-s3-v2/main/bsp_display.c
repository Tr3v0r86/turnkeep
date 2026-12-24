/* ST7789 170x320 on the 8-bit i80 bus, portrait. Colour settings are the ones v1 proved. */
#include "bsp_display.h"
#include "board.h"
#include "driver/gpio.h"
#include "driver/ledc.h"
#include "esp_check.h"
#include "esp_lcd_panel_vendor.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static const char *TAG = "display";

void bsp_display_backlight(int percent)
{
  ledc_set_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0, (uint32_t)percent * 1023 / 100);
  ledc_update_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0);
}

void bsp_display_power_off(esp_lcd_panel_handle_t panel)
{
  bsp_display_backlight(0);
  if (panel) esp_lcd_panel_disp_on_off(panel, false);
  gpio_set_level(TK_PIN_POWER, 0);
}

static esp_err_t backlight_init(void)
{
  const ledc_timer_config_t timer = { .speed_mode = LEDC_LOW_SPEED_MODE, .timer_num = LEDC_TIMER_0,
    .duty_resolution = LEDC_TIMER_10_BIT, .freq_hz = 5000, .clk_cfg = LEDC_AUTO_CLK };
  const ledc_channel_config_t channel = { .speed_mode = LEDC_LOW_SPEED_MODE, .channel = LEDC_CHANNEL_0,
    .timer_sel = LEDC_TIMER_0, .gpio_num = TK_PIN_BL, .duty = 0 };
  ESP_RETURN_ON_ERROR(ledc_timer_config(&timer), TAG, "backlight timer");
  return ledc_channel_config(&channel);
}

esp_err_t bsp_display_init(esp_lcd_panel_io_handle_t *ret_io, esp_lcd_panel_handle_t *ret_panel)
{
  const gpio_config_t out = { .pin_bit_mask = (1ULL << TK_PIN_POWER) | (1ULL << TK_PIN_RD),
                              .mode = GPIO_MODE_OUTPUT };
  ESP_RETURN_ON_ERROR(gpio_config(&out), TAG, "gpio");
  gpio_set_level(TK_PIN_POWER, 1);
  gpio_set_level(TK_PIN_RD, 1);
  ESP_RETURN_ON_ERROR(backlight_init(), TAG, "backlight");
  vTaskDelay(pdMS_TO_TICKS(20));

  esp_lcd_i80_bus_handle_t bus = NULL;
  const esp_lcd_i80_bus_config_t bus_cfg = {
    .dc_gpio_num = TK_PIN_DC, .wr_gpio_num = TK_PIN_WR, .clk_src = LCD_CLK_SRC_DEFAULT,
    .data_gpio_nums = TK_PINS_DATA, .bus_width = 8, .max_transfer_bytes = TK_LCD_W * 80 * 2,
  };
  ESP_RETURN_ON_ERROR(esp_lcd_new_i80_bus(&bus_cfg, &bus), TAG, "i80 bus");

  const esp_lcd_panel_io_i80_config_t io_cfg = {
    .cs_gpio_num = TK_PIN_CS, .pclk_hz = 6 * 1000 * 1000, .trans_queue_depth = 10,
    .dc_levels = { .dc_idle_level = 0, .dc_cmd_level = 0, .dc_dummy_level = 0, .dc_data_level = 1 },
    .lcd_cmd_bits = 8, .lcd_param_bits = 8, .flags = { .swap_color_bytes = 1 },
  };
  ESP_RETURN_ON_ERROR(esp_lcd_new_panel_io_i80(bus, &io_cfg, ret_io), TAG, "panel io");

  const esp_lcd_panel_dev_config_t panel_cfg = {
    .reset_gpio_num = TK_PIN_RST, .rgb_ele_order = LCD_RGB_ELEMENT_ORDER_RGB, .bits_per_pixel = 16,
  };
  ESP_RETURN_ON_ERROR(esp_lcd_new_panel_st7789(*ret_io, &panel_cfg, ret_panel), TAG, "st7789");
  ESP_RETURN_ON_ERROR(esp_lcd_panel_reset(*ret_panel), TAG, "reset");
  ESP_RETURN_ON_ERROR(esp_lcd_panel_init(*ret_panel), TAG, "init");
  ESP_RETURN_ON_ERROR(esp_lcd_panel_invert_color(*ret_panel, true), TAG, "invert");
  ESP_RETURN_ON_ERROR(esp_lcd_panel_set_gap(*ret_panel, TK_LCD_GAP_X, TK_LCD_GAP_Y), TAG, "gap");
  return esp_lcd_panel_disp_on_off(*ret_panel, true);
}
