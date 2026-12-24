#ifndef USB_H
#define USB_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

void usb_start(void);
bool usb_plugged(void);
int usb_read(uint8_t *buf, size_t cap); /* never blocks */
void usb_send(const uint8_t *frame, size_t len); /* wraps: TRANSFER-PROTOCOL.md 1.3 */
#endif
