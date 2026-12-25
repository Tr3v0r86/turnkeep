#include <stdatomic.h>
#include <string.h>
#include "esp_event.h"
#include "esp_log.h"
#include "esp_now.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/task.h"
#include "party_radio.h"
#include "party_aead.h"

#define CHANNEL 11        /* misses the three Bluetooth advertising channels */
#define TX_POWER 52       /* 13 dBm, in steps of 0.25 dBm */
#define RX_DEPTH 8
#define SEND_WAIT_MS 50

static const char *TAG = "party";
static const uint8_t everyone[ESP_NOW_ETH_ALEN] = { 0xff, 0xff, 0xff, 0xff, 0xff, 0xff };

static QueueHandle_t received;
static atomic_int in_flight;
static bool ready, running, dead, listening;

/* Wi-Fi task: only check the length and queue; dropped when full. */
static void on_receive(const esp_now_recv_info_t *info, const uint8_t *data, int len)
{
  (void)info;
  if (len == TK_BEACON_LEN) xQueueSend(received, data, 0);
}

static void on_sent(const uint8_t *mac, esp_now_send_status_t status)
{
  (void)mac;
  (void)status;
  if (atomic_load(&in_flight) > 0) atomic_fetch_sub(&in_flight, 1);
}

static bool check(esp_err_t e, const char *what)
{
  if (e == ESP_OK) return true;
  ESP_LOGE(TAG, "%s: %s, party link off", what, esp_err_to_name(e));
  dead = true;
  return false;
}

/* The default config is larger than the 256 byte frame rule allows; the main task has room. */
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wframe-larger-than="
static esp_err_t wifi_init(void)
{
  static wifi_init_config_t config;
  config = (wifi_init_config_t)WIFI_INIT_CONFIG_DEFAULT();
  return esp_wifi_init(&config);
}
#pragma GCC diagnostic pop

/* once per boot */
static bool prepare(void)
{
  if (!tk_seal_selftest()) {
    ESP_LOGE(TAG, "AES-CCM does not reproduce vector P1, party link off");
    dead = true;
    return false;
  }
  received = xQueueCreate(RX_DEPTH, TK_BEACON_LEN);
  if (!received) return check(ESP_ERR_NO_MEM, "queue");
  esp_err_t e = esp_event_loop_create_default();
  if (e != ESP_ERR_INVALID_STATE && !check(e, "event loop")) return false;
  ready = check(wifi_init(), "wifi init") && check(esp_wifi_set_storage(WIFI_STORAGE_RAM), "wifi storage") &&
          check(esp_wifi_set_mode(WIFI_MODE_STA), "station mode");
  return ready;
}

/* ESP-NOW is set up after every start and torn down before every stop. */
static bool start(void)
{
  if (running) return true;
  if (dead || (!ready && !prepare())) return false;
  const esp_now_peer_info_t peer = { .peer_addr = { 0xff, 0xff, 0xff, 0xff, 0xff, 0xff },
                                     .channel = CHANNEL, .ifidx = WIFI_IF_STA };
  /* modem sleep is what lets Wi-Fi share the radio with Bluetooth */
  if (!check(esp_wifi_set_ps(WIFI_PS_MIN_MODEM), "power save") || !check(esp_wifi_start(), "wifi start"))
    return false;
  /* rate: the ESP-NOW default, 1 Mbit/s */
  if (!check(esp_wifi_set_max_tx_power(TX_POWER), "tx power") ||
      !check(esp_wifi_set_channel(CHANNEL, WIFI_SECOND_CHAN_NONE), "channel") ||
      !check(esp_now_init(), "esp-now init") || !check(esp_now_register_recv_cb(on_receive), "receive callback") ||
      !check(esp_now_register_send_cb(on_sent), "send callback") || !check(esp_now_add_peer(&peer), "peer") ||
      !check(esp_now_set_wake_window(0), "wake window")) {
    esp_now_deinit();
    esp_wifi_stop();
    return false;
  }
  atomic_store(&in_flight, 0);
  listening = false;
  running = true;
  return true;
}

void tk_radio_stop(void)
{
  if (!running) return;
  for (TickType_t from = xTaskGetTickCount();
       atomic_load(&in_flight) > 0 && xTaskGetTickCount() - from < pdMS_TO_TICKS(SEND_WAIT_MS);)
    vTaskDelay(1);
  running = listening = false;
  esp_now_deinit();
  esp_err_t e = esp_wifi_stop();
  if (e != ESP_OK) ESP_LOGE(TAG, "wifi stop: %s", esp_err_to_name(e));
  xQueueReset(received);
}

void tk_radio_apply(bool on, bool listen)
{
  if (!on) {
    tk_radio_stop();
    return;
  }
  if (!start() || listen == listening) return;
  /* sending works while the radio sleeps, so only listening needs a window */
  esp_err_t e = esp_now_set_wake_window(listen ? 65535 : 0);
  if (e != ESP_OK) {
    ESP_LOGE(TAG, "wake window: %s", esp_err_to_name(e));
    return;
  }
  listening = listen;
  if (!listen) xQueueReset(received);
}

bool tk_radio_send(const uint8_t frame[TK_BEACON_LEN])
{
  if (!start()) return false;
  atomic_fetch_add(&in_flight, 1);
  esp_err_t e = esp_now_send(everyone, frame, TK_BEACON_LEN);
  if (e == ESP_OK) return true;
  atomic_fetch_sub(&in_flight, 1);
  ESP_LOGW(TAG, "send: %s", esp_err_to_name(e));
  return false;
}

bool tk_radio_receive(uint8_t frame[TK_BEACON_LEN])
{
  return received && xQueueReceive(received, frame, 0) == pdTRUE;
}
