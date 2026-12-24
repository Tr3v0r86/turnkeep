/* NimBLE GATT server for TRANSFER-PROTOCOL.md 1.1. */
#include "ble.h"
#include <string.h>
#include "esp_err.h"
#include "esp_log.h"
#include "freertos/task.h"
#include "host/ble_hs.h"
#include "link.h"
#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"
#include "services/gap/ble_svc_gap.h"
#include "services/gatt/ble_svc_gatt.h"

/* 73410001..4-7f06-4b82-8176-12364f21eb6f, little end first */
#define TK_UUID(n) BLE_UUID128_INIT(0x6f, 0xeb, 0x21, 0x4f, 0x36, 0x12, 0x76, 0x81, 0x82, 0x4b, 0x06, 0x7f, \
                                    n, 0x00, 0x41, 0x73)
static const ble_uuid128_t SERVICE = TK_UUID(1), RX = TK_UUID(2), TX = TK_UUID(3), INFO = TK_UUID(4);

static const char *TAG = "ble";
static QueueHandle_t queue;
static uint16_t tx_handle;
static volatile uint16_t conn = BLE_HS_CONN_HANDLE_NONE;
static volatile bool synced;
static uint8_t own_addr_type;
static char device_name[16];
static uint8_t info_copy[14];
static portMUX_TYPE info_mux = portMUX_INITIALIZER_UNLOCKED;
static link_event_t event; /* host task only */
static tk_link_t current = { .frame_max = 20 }; /* guarded by info_mux */

static uint16_t frame_max_for(uint16_t mtu)
{
  int n = (int)mtu - 3;
  return (uint16_t)(n < 20 ? 20 : n > 244 ? 244 : n);
}

static int access_cb(uint16_t conn_handle, uint16_t attr, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
  (void)conn_handle;
  (void)attr;
  (void)arg;
  if (ctxt->op == BLE_GATT_ACCESS_OP_READ_CHR) {
    uint8_t copy[14];
    taskENTER_CRITICAL(&info_mux);
    memcpy(copy, info_copy, sizeof copy);
    taskEXIT_CRITICAL(&info_mux);
    return os_mbuf_append(ctxt->om, copy, sizeof copy) ? BLE_ATT_ERR_INSUFFICIENT_RES : 0;
  }
  if (ctxt->op != BLE_GATT_ACCESS_OP_WRITE_CHR) return BLE_ATT_ERR_UNLIKELY;
  uint16_t len = OS_MBUF_PKTLEN(ctxt->om);
  if (len < 1 || len > sizeof event.data) return BLE_ATT_ERR_INVALID_ATTR_VALUE_LEN;
  if (ble_hs_mbuf_to_flat(ctxt->om, event.data, sizeof event.data, &len)) return BLE_ATT_ERR_UNLIKELY;
  event.len = (uint8_t)len;
  event.gen = current.gen; /* only this task writes it */
  /* a frame that cannot be queued is refused, never acknowledged and lost */
  if (xQueueSend(queue, &event, pdMS_TO_TICKS(100)) != pdTRUE) {
    ESP_LOGW(TAG, "queue full");
    return BLE_ATT_ERR_INSUFFICIENT_RES;
  }
  return 0;
}

static const struct ble_gatt_svc_def services[] = {
  { .type = BLE_GATT_SVC_TYPE_PRIMARY, .uuid = &SERVICE.u,
    .characteristics = (struct ble_gatt_chr_def[]){
      { .uuid = &RX.u, .access_cb = access_cb, .flags = BLE_GATT_CHR_F_WRITE },
      { .uuid = &TX.u, .access_cb = access_cb, .flags = BLE_GATT_CHR_F_NOTIFY, .val_handle = &tx_handle },
      { .uuid = &INFO.u, .access_cb = access_cb, .flags = BLE_GATT_CHR_F_READ },
      { 0 } } },
  { 0 }
};

static void set_link(bool up, bool fresh, uint16_t frame_max)
{
  taskENTER_CRITICAL(&info_mux);
  if (fresh) current.gen++;
  current.up = up;
  if (frame_max) current.frame_max = frame_max;
  taskEXIT_CRITICAL(&info_mux);
}

void ble_link(tk_link_t *out)
{
  taskENTER_CRITICAL(&info_mux);
  *out = current;
  taskEXIT_CRITICAL(&info_mux);
}

static int gap_cb(struct ble_gap_event *e, void *arg)
{
  (void)arg;
  if (e->type == BLE_GAP_EVENT_CONNECT && e->connect.status == 0) {
    conn = e->connect.conn_handle;
    set_link(true, true, frame_max_for(ble_att_mtu(conn)));
  } else if (e->type == BLE_GAP_EVENT_DISCONNECT) {
    conn = BLE_HS_CONN_HANDLE_NONE;
    set_link(false, false, 0);
  } else if (e->type == BLE_GAP_EVENT_MTU) {
    set_link(current.up, false, frame_max_for(e->mtu.value));
  }
  return 0;
}

void ble_advertise(bool on)
{
  static const uint8_t flags = BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP;
  if (!synced) return;
  if (!on) {
    if (ble_gap_adv_active()) ble_gap_adv_stop();
    return;
  }
  if (ble_gap_adv_active() || conn != BLE_HS_CONN_HANDLE_NONE) return;
  static struct ble_hs_adv_fields adv, scan; /* too large for the stack together */
  adv = (struct ble_hs_adv_fields){ .flags = flags, .uuids128 = &SERVICE, .num_uuids128 = 1,
                                    .uuids128_is_complete = 1 };
  scan = (struct ble_hs_adv_fields){ .name = (const uint8_t *)device_name,
                                     .name_len = (uint8_t)strlen(device_name), .name_is_complete = 1 };
  const struct ble_gap_adv_params params = { .conn_mode = BLE_GAP_CONN_MODE_UND,
                                             .disc_mode = BLE_GAP_DISC_MODE_GEN };
  int rc = ble_gap_adv_set_fields(&adv);
  if (!rc) rc = ble_gap_adv_rsp_set_fields(&scan);
  if (!rc) rc = ble_gap_adv_start(own_addr_type, NULL, BLE_HS_FOREVER, &params, gap_cb, NULL);
  if (rc) ESP_LOGW(TAG, "advertise: %d", rc);
}

void ble_stop(void)
{
  if (synced && ble_gap_adv_active()) ble_gap_adv_stop();
  synced = false;
  int rc = nimble_port_stop();
  if (rc == 0) rc = nimble_port_deinit();
  if (rc) ESP_LOGW(TAG, "stop: %d", rc);
}

void ble_disconnect(void)
{
  uint16_t h = conn;
  if (h != BLE_HS_CONN_HANDLE_NONE) ble_gap_terminate(h, BLE_ERR_REM_USER_CONN_TERM);
}

bool ble_send(const uint8_t *frame, size_t len)
{
  uint16_t h = conn;
  if (h == BLE_HS_CONN_HANDLE_NONE) return true; /* nobody to tell */
  struct os_mbuf *om = ble_hs_mbuf_from_flat(frame, (uint16_t)len);
  return om && ble_gatts_notify_custom(h, tx_handle, om) == 0;
}

void ble_set_info(const uint8_t info[14])
{
  taskENTER_CRITICAL(&info_mux);
  memcpy(info_copy, info, sizeof info_copy);
  taskEXIT_CRITICAL(&info_mux);
}

static void on_sync(void)
{
  if (ble_hs_id_infer_auto(0, &own_addr_type) == 0) synced = true;
}

static void host_task(void *arg)
{
  (void)arg;
  nimble_port_run();
  nimble_port_freertos_deinit();
}

void ble_start(QueueHandle_t events, const char *name)
{
  queue = events;
  strlcpy(device_name, name, sizeof device_name);
  ESP_ERROR_CHECK(nimble_port_init());
  ble_hs_cfg.sync_cb = on_sync;
  ble_svc_gap_init();
  ble_svc_gatt_init();
  ESP_ERROR_CHECK(ble_gatts_count_cfg(services));
  ESP_ERROR_CHECK(ble_gatts_add_svcs(services));
  ESP_ERROR_CHECK(ble_svc_gap_device_name_set(device_name));
  ESP_ERROR_CHECK(ble_att_set_preferred_mtu(247));
  nimble_port_freertos_init(host_task);
}
