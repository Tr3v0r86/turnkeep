/* Turnkeep v2: one app task owns the box; radio callbacks only queue. */
#include <stdio.h>
#include "art_flash.h"
#include "ble.h"
#include "board.h"
#include "bsp_buttons.h"
#include "bsp_display.h"
#include "bsp_power.h"
#include "esp_log.h"
#include "esp_lvgl_port.h"
#include "esp_mac.h"
#include "esp_random.h"
#include "esp_sleep.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/task.h"
#include "kv_nvs.h"
#include "link.h"
#include "nvs_flash.h"
#include "party_radio.h"
#include "party_aead.h"
#include "tk_box.h"
#include "tk_wire.h"
#include "ui_lvgl.h"
#include "usb.h"

static const char *TAG = "turnkeep";
static tk_box_t box;
static tk_view_t view;
static esp_lcd_panel_handle_t panel;
static QueueHandle_t events;

static uint32_t ms(void) { return (uint32_t)(esp_timer_get_time() / 1000); }
static uint16_t random16(void) { return (uint16_t)esp_random(); }

static void flush_tx(void)
{
  static uint8_t frame[244];
  uint8_t carrier;
  size_t n;
  while ((n = tk_box_tx(&box, frame, &carrier)) != 0) {
    if (carrier == TK_USB) usb_send(frame, n);
    else if (!ble_send(frame, n)) break; /* keep it for the next pass */
    tk_box_tx_pop(&box);
  }
}

#define QUEUE_LEN 16

static void radio_events(void)
{
  static link_event_t e;
  static tk_link_seen_t seen;
  tk_link_t before, now;
  ble_link(&before); /* a disconnect applies after the frames that came before it */
  for (int i = 0; i < QUEUE_LEN && xQueueReceive(events, &e, 0) == pdTRUE; i++) {
    ble_link(&now);
    tk_link_frame(&box, &seen, &now, e.gen, e.data, e.len, ms());
    flush_tx();
  }
  tk_link_sync(&box, &seen, &before, ms());
  flush_tx();
}

static void usb_events(void)
{
  static tk_unwrap_t unwrap;
  static uint8_t in[64], frame[249];
  static bool was_plugged;
  bool plugged = usb_plugged();
  if (was_plugged && !plugged) tk_box_disconnect(&box, TK_USB, ms());
  was_plugged = plugged;
  for (int round = 0; round < 8; round++) {
    int n = usb_receive(in, sizeof in);
    if (n <= 0) break;
    for (int i = 0; i < n; i++) {
      size_t len = tk_unwrap_push(&unwrap, in[i], frame);
      if (!len) continue;
      tk_box_rx(&box, TK_USB, frame, len, ms());
      flush_tx();
    }
  }
}

static void party_events(void)
{
  uint8_t beacon[TK_BEACON_LEN];
  for (int i = 0; i < 8 && tk_radio_receive(beacon); i++) tk_box_party_rx(&box, beacon, sizeof beacon, ms());
}

static void deep_sleep(void)
{
  ESP_LOGI(TAG, "deep sleep, either button wakes");
  tk_radio_stop(); /* waits for the leaving beacon */
  ble_stop(); /* ESP-IDF requires the radio to be shut down before deep sleep */
  if (lvgl_port_lock(0)) bsp_display_power_off(panel); /* lock kept: nothing draws after this */
  bsp_buttons_arm_wake();
  esp_deep_sleep_start();
}

static void start_display(void)
{
  esp_lcd_panel_io_handle_t io;
  ESP_ERROR_CHECK(bsp_display_init(&io, &panel));
  const lvgl_port_cfg_t port = ESP_LVGL_PORT_INIT_CONFIG();
  ESP_ERROR_CHECK(lvgl_port_init(&port));
  const lvgl_port_display_cfg_t disp = {
    .io_handle = io,
    .panel_handle = panel,
    .buffer_size = TK_LCD_W * 40,
    .double_buffer = true,
    .hres = TK_LCD_W,
    .vres = TK_LCD_H,
    .rotation = { .swap_xy = false, .mirror_x = TK_LCD_MIRROR_X, .mirror_y = TK_LCD_MIRROR_Y },
    .flags = { .buff_dma = true, .swap_bytes = false },
  };
  if (!lvgl_port_add_disp(&disp)) abort();
  if (lvgl_port_lock(0)) {
    ui_lvgl_init();
    lvgl_port_unlock();
  }
}

void app_main(void)
{
  static const tk_cfg_t cfg = { .undo_ms = 5000, .wake_consumes = true, .start_dim = false, .guard_boot = true,
                               .wake_lock_ms = 500, .mark_lock_ms = 1500 };
  static char name[16];
  uint8_t mac[6], info[14];

  bsp_buttons_init();
  start_display(); /* drives the power hold first */
  bsp_power_init();

  /* system settings and radio calibration; the characters are on another partition */
  esp_err_t e = nvs_flash_init();
  if (e == ESP_ERR_NVS_NO_FREE_PAGES || e == ESP_ERR_NVS_NEW_VERSION_FOUND) {
    ESP_ERROR_CHECK(nvs_flash_erase());
    e = nvs_flash_init();
  }
  ESP_ERROR_CHECK(e);

  tk_kv_t kv = kv_nvs_open();
  tk_box_init(&box, &kv, random16, &cfg, ms());
  if (!kv_nvs_ready()) tk_box_storage_fault(&box);
  ESP_ERROR_CHECK(esp_read_mac(mac, ESP_MAC_BT));
  snprintf(name, sizeof name, "Turnkeep-%02X%02X", mac[4], mac[5]);
  tk_box_set_name(&box, name + 9);
  const tk_aead_t aead = tk_seal_ops();
  tk_box_party_init(&box, mac + 3, &aead);
  tk_flash_t art_io;
  uint8_t *art = bsp_art_flash_open(&art_io) ? bsp_art_buffer() : NULL;
  if (art) {
    tk_box_art_init(&box, &art_io, art, TK_ART_LEN);
    if (lvgl_port_lock(0)) {
      ui_lvgl_art(art + TK_ART_REMOVE); /* the pixels follow the object header */
      lvgl_port_unlock();
    }
  }

  events = xQueueCreate(QUEUE_LEN, sizeof(link_event_t));
  if (!events) abort();
  usb_start();
  ble_start(events, name);

  TickType_t tick = xTaskGetTickCount();
  uint32_t batt_at = ms();
  bool external;
  int batt = bsp_battery_percent(&external), light = 0;
  for (;;) {
    bool left, right;
    radio_events();
    usb_events();
    party_events();
    bsp_buttons_read(&left, &right);
    tk_box_poll(&box, left, right, ms());
    flush_tx();
    /* send before the want bits are applied, so a leaving beacon goes out before the radio pauses */
    uint8_t beacon[TK_BEACON_LEN];
    if (tk_box_party_tx(&box, beacon)) tk_radio_send(beacon);

    unsigned want = tk_box_want(&box);
    tk_radio_apply(want & TK_W_PARTY, want & TK_W_PARTY_RX);
    ble_advertise(want & TK_W_ADVERTISE);
    if (want & TK_W_DISCONNECT) ble_disconnect();
    tk_xfer_info(&box.xfer, info);
    ble_set_info(info);

    if (ms() - batt_at >= 10000) {
      batt_at = ms();
      batt = bsp_battery_percent(&external);
    }
    tk_box_set_power(&box, batt, external || usb_plugged());
    tk_view_build(&box, ms(), &view);
    if (lvgl_port_lock(10)) {
      ui_lvgl_show(&view);
      lvgl_port_unlock();
    }
    /* the light comes on after the first frame has been handed over */
    int target = (want & TK_W_DIM) ? TK_BL_DIM_PCT : TK_BL_FULL_PCT;
    if (target != light && ms() > 200) {
      light = target;
      bsp_display_backlight(light);
    }
    if (want & TK_W_SLEEP) deep_sleep();
    vTaskDelayUntil(&tick, pdMS_TO_TICKS(TK_POLL_MS));
  }
}
