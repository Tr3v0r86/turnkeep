#ifndef BLE_H
#define BLE_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "tk_link.h"

void ble_start(QueueHandle_t events, const char *name);
void ble_advertise(bool on);
void ble_link(tk_link_t *out);
void ble_stop(void); /* before deep sleep: the radio stack is shut down */
void ble_disconnect(void);
bool ble_send(const uint8_t *frame, size_t len); /* false: try again later */
void ble_set_info(const uint8_t info[14]);
#endif
