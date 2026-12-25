/* AES-128-CCM for the party beacon (PARTY-LINK.md 3.2): 13 byte nonce, 8 byte tag, mbedTLS.
 * Call from the app task only. */
#ifndef SEAL_H
#define SEAL_H
#include <stdbool.h>
#include "tk_party.h"

tk_aead_t tk_seal_ops(void); /* for tk_box_party_init */
bool tk_seal_selftest(void); /* opens vector P1 and seals it again; false: do not start the radio */
#endif
