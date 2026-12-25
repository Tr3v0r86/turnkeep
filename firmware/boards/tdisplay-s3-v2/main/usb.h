#ifndef USB_H
#define USB_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

void usb_start(void);
bool usb_plugged(void);
/* not usb_read: the ESP32-S3 ROM owns that name and the linker picks it silently */
int usb_receive(uint8_t *buf, size_t cap); /* never blocks */
void usb_send(const uint8_t *frame, size_t len); /* wraps: TRANSFER-PROTOCOL.md 1.3 */
#endif
