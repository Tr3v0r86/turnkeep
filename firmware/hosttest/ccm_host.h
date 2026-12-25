/* AES-128-CCM with a 13-byte nonce and an 8-byte tag, for the host only. Not constant time. */
#ifndef CCM_HOST_H
#define CCM_HOST_H
#include "tk_party.h"

tk_aead_t ccm_host_ops(void);
#endif
