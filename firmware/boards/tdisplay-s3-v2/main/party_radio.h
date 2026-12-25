/* ESP-NOW broadcast for the party beacon (PARTY-LINK.md 4). Never connects to anything.
 * Call from the app task only, after nvs_flash_init. A radio that fails to start stays off until
 * the next boot and the box runs on without it. */
#ifndef PARTY_RADIO_H
#define PARTY_RADIO_H
#include <stdbool.h>
#include <stdint.h>
#include "tk_party.h"

/* on: from TK_W_PARTY, off pauses the radio (link window, Bluetooth). listen: from TK_W_PARTY_RX. */
void tk_radio_apply(bool on, bool listen);
/* Broadcasts one beacon, starting the radio if it is off. false: not sent. */
bool tk_radio_send(const uint8_t frame[TK_BEACON_LEN]);
/* The next received 52 byte frame, false when there is none. Never blocks. */
bool tk_radio_receive(uint8_t frame[TK_BEACON_LEN]);
/* Waits up to 50 ms for the last send, then stops the radio. Also before deep sleep. */
void tk_radio_stop(void);
#endif
