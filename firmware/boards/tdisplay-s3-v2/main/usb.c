#include "usb.h"
#include "driver/usb_serial_jtag.h"
#include "esp_err.h"
#include "freertos/FreeRTOS.h"
#include "tk_wire.h"

void usb_start(void)
{
  usb_serial_jtag_driver_config_t cfg = { .tx_buffer_size = 2048, .rx_buffer_size = 2048 };
  ESP_ERROR_CHECK(usb_serial_jtag_driver_install(&cfg));
  usb_serial_jtag_write_bytes("", 1, 0); /* ends the boot text left in the FIFO, so the first reply is not lost */
}

bool usb_plugged(void) { return usb_serial_jtag_is_connected(); }

int usb_receive(uint8_t *buf, size_t cap) { return usb_serial_jtag_read_bytes(buf, (uint32_t)cap, 0); }

void usb_send(const uint8_t *frame, size_t len)
{
  static uint8_t wire[TK_WRAP_MAX];
  size_t n = tk_wrap(frame, len, wire);
  /* a short write reaches the host as a bad CRC, which the protocol retries */
  usb_serial_jtag_write_bytes(wire, n, pdMS_TO_TICKS(50));
}
