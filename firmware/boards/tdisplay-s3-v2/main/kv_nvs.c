#include "kv_nvs.h"
#include "esp_log.h"
#include "nvs.h"
#include "nvs_flash.h"

static nvs_handle_t handle;
static bool ready;

static int kv_get(void *ctx, const char *key, uint8_t *buf, size_t cap)
{
  size_t n = cap;
  (void)ctx;
  if (!ready || nvs_get_blob(handle, key, buf, &n) != ESP_OK) return -1;
  return (int)n;
}

static bool kv_set(void *ctx, const char *key, const uint8_t *p, size_t n)
{
  (void)ctx;
  return ready && nvs_set_blob(handle, key, p, n) == ESP_OK && nvs_commit(handle) == ESP_OK;
}

static bool kv_erase(void *ctx, const char *key)
{
  (void)ctx;
  if (!ready) return false;
  esp_err_t e = nvs_erase_key(handle, key);
  if (e == ESP_ERR_NVS_NOT_FOUND) return true;
  return e == ESP_OK && nvs_commit(handle) == ESP_OK;
}

bool kv_nvs_ready(void) { return ready; }

tk_kv_t kv_nvs_open(void)
{
  esp_err_t e = nvs_flash_init_partition("tkdata");
  if (e == ESP_OK) e = nvs_open_from_partition("tkdata", "tk", NVS_READWRITE, &handle);
  ready = e == ESP_OK;
  if (!ready) ESP_LOGE("store", "tkdata unusable: %s", esp_err_to_name(e));
  return (tk_kv_t){ .ctx = NULL, .get = kv_get, .set = kv_set, .erase = kv_erase };
}
