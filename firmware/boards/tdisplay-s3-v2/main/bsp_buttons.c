#include "bsp_buttons.h"
#include "board.h"
#include "driver/gpio.h"
#include "driver/rtc_io.h"
#include "esp_sleep.h"

void bsp_buttons_init(void)
{
  const gpio_config_t in = { .pin_bit_mask = (1ULL << TK_PIN_LEFT) | (1ULL << TK_PIN_RIGHT),
                             .mode = GPIO_MODE_INPUT, .pull_up_en = GPIO_PULLUP_ENABLE };
  ESP_ERROR_CHECK(gpio_config(&in));
}

void bsp_buttons_read(bool *left, bool *right)
{
  *left = gpio_get_level(TK_PIN_LEFT) == 0;
  *right = gpio_get_level(TK_PIN_RIGHT) == 0;
}

void bsp_buttons_arm_wake(void)
{
  rtc_gpio_pulldown_dis(TK_PIN_LEFT);
  rtc_gpio_pullup_en(TK_PIN_LEFT);
  rtc_gpio_pulldown_dis(TK_PIN_RIGHT);
  rtc_gpio_pullup_en(TK_PIN_RIGHT);
  ESP_ERROR_CHECK(esp_sleep_enable_ext1_wakeup_io((1ULL << TK_PIN_LEFT) | (1ULL << TK_PIN_RIGHT),
                                                  ESP_EXT1_WAKEUP_ANY_LOW));
}
