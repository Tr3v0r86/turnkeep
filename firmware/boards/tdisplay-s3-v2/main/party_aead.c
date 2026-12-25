#include <string.h>
#include "mbedtls/ccm.h"
#include "party_aead.h"

#define NONCE_LEN 13
#define TAG_LEN 8

/* one caller (the app task); static because the context is large for a 256 byte frame */
static mbedtls_ccm_context ccm;

static bool begin(const uint8_t key[16])
{
  mbedtls_ccm_init(&ccm);
  return mbedtls_ccm_setkey(&ccm, MBEDTLS_CIPHER_ID_AES, key, 128) == 0;
}

static bool seal(void *ctx, const uint8_t key[16], const uint8_t nonce[NONCE_LEN], const uint8_t *aad, size_t aad_n,
                 const uint8_t *in, size_t n, uint8_t *out, uint8_t tag[TAG_LEN])
{
  (void)ctx;
  bool ok = begin(key) &&
            mbedtls_ccm_encrypt_and_tag(&ccm, n, nonce, NONCE_LEN, aad, aad_n, in, out, tag, TAG_LEN) == 0;
  mbedtls_ccm_free(&ccm);
  return ok;
}

static bool open_sealed(void *ctx, const uint8_t key[16], const uint8_t nonce[NONCE_LEN], const uint8_t *aad,
                        size_t aad_n, const uint8_t *in, size_t n, uint8_t *out, const uint8_t tag[TAG_LEN])
{
  (void)ctx;
  bool ok = begin(key) &&
            mbedtls_ccm_auth_decrypt(&ccm, n, nonce, NONCE_LEN, aad, aad_n, in, out, tag, TAG_LEN) == 0;
  mbedtls_ccm_free(&ccm);
  return ok;
}

tk_aead_t tk_seal_ops(void)
{
  return (tk_aead_t){ .ctx = NULL, .seal = seal, .open = open_sealed };
}

bool tk_seal_selftest(void)
{
  /* PARTY-LINK.md 3.4, P1: code MARA42, Mara Vale 27/40, temp 5 */
  static const uint8_t key[16] = { 0x03, 0x17, 0x5c, 0xad, 0x55, 0xd9, 0x49, 0x59,
                                   0x54, 0xd1, 0x3d, 0x14, 0x32, 0x74, 0xea, 0xcc };
  static const uint8_t body[TK_BEACON_BODY] = { 0x00, 0x00, 0x1b, 0x00, 0x28, 0x00, 0x05, 0x00,
                                                'M', 'a', 'r', 'a', ' ', 'V', 'a', 'l', 'e' };
  static const uint8_t frame[TK_BEACON_LEN] = {
    0x54, 0x4b, 0x01, 0xc3, 0x1a, 0x2b, 0xed, 0x5e, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00,
    0x09, 0x5e, 0xcd, 0x43, 0x1d, 0xd5, 0xd7, 0x5e, 0x29, 0x19, 0x76, 0x24, 0x28, 0x4e, 0x1e, 0x17,
    0xe7, 0x8d, 0x6a, 0x00, 0x95, 0xc8, 0xca, 0x27, 0xf4, 0xd6, 0x02, 0x08, 0xc9, 0xcd, 0x8a, 0x4d,
    0x29, 0x60, 0xd2, 0x2d
  };
  uint8_t plain[TK_BEACON_BODY], sealed[TK_BEACON_BODY], tag[TAG_LEN];
  /* nonce: header bytes 3 to 15; authenticated data: header bytes 0 to 15 */
  if (!open_sealed(NULL, key, frame + 3, frame, 16, frame + 16, TK_BEACON_BODY, plain, frame + 44) ||
      memcmp(plain, body, sizeof body))
    return false;
  return seal(NULL, key, frame + 3, frame, 16, body, TK_BEACON_BODY, sealed, tag) &&
         !memcmp(sealed, frame + 16, sizeof sealed) && !memcmp(tag, frame + 44, sizeof tag);
}
