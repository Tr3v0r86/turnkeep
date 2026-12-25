/* tk_flash_t over the `assets` partition. Offsets are from the start of the partition. */
#include "art_flash.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_partition.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#define SECTOR 4096u

static const char *TAG = "art";

static bool art_read(void *ctx, uint32_t at, uint8_t *out, size_t n)
{
  return esp_partition_read(ctx, at, out, n) == ESP_OK;
}

/* One sector at a time: an erase is the step most likely to disturb Bluetooth,
 * so the radio tasks run in between. */
static bool art_erase(void *ctx, uint32_t at, size_t n)
{
  for (size_t i = 0; i < n; i += SECTOR) {
    if (i) vTaskDelay(1);
    if (esp_partition_erase_range(ctx, at + i, SECTOR) != ESP_OK) return false;
  }
  return true;
}

static bool art_write(void *ctx, uint32_t at, const uint8_t *p, size_t n)
{
  return esp_partition_write(ctx, at, p, n) == ESP_OK;
}

bool bsp_art_flash_open(tk_flash_t *io)
{
  const esp_partition_t *p =
      esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, "assets");
  if (!p || p->size < 2 * TK_ART_SLOT) {
    ESP_LOGE(TAG, "no assets partition: portraits off");
    return false;
  }
  *io = (tk_flash_t){ (void *)p, art_read, art_erase, art_write };
  return true;
}

uint8_t *bsp_art_buffer(void)
{
  uint8_t *b = heap_caps_malloc(TK_ART_LEN, MALLOC_CAP_SPIRAM);
  if (!b) ESP_LOGE(TAG, "no PSRAM buffer: portraits off");
  return b;
}
