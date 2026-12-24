/* What the radio callbacks queue for the app task. Link changes are state, read with ble_link(). */
#ifndef LINK_H
#define LINK_H
#include <stdint.h>

typedef struct {
  uint32_t gen; /* the connection it arrived on */
  uint8_t len;
  uint8_t data[244];
} link_event_t;
#endif
