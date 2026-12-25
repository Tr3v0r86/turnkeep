#include <string.h>
#include "ccm_host.h"

static uint8_t sbox[256];

static uint8_t xtime(uint8_t x) { return (uint8_t)((x << 1) ^ ((x >> 7) * 0x1b)); }
static uint8_t rot(uint8_t x, int n) { return (uint8_t)((x << n) | (x >> (8 - n))); }

static void build_sbox(void)
{
  uint8_t p = 1, q = 1;
  if (sbox[0]) return;
  do { /* p runs through the powers of 3, q through their inverses */
    p = (uint8_t)(p ^ xtime(p));
    q ^= (uint8_t)(q << 1);
    q ^= (uint8_t)(q << 2);
    q ^= (uint8_t)(q << 4);
    if (q & 0x80) q ^= 0x09;
    sbox[p] = (uint8_t)(q ^ rot(q, 1) ^ rot(q, 2) ^ rot(q, 3) ^ rot(q, 4) ^ 0x63);
  } while (p != 1);
  sbox[0] = 0x63;
}

static void encrypt(const uint8_t key[16], uint8_t s[16])
{
  uint8_t k[16], t[16], rcon = 1;
  memcpy(k, key, 16);
  for (int i = 0; i < 16; i++) s[i] ^= k[i];
  for (int round = 1; round <= 10; round++) {
    for (int i = 0; i < 16; i++) t[i] = sbox[s[(i + 4 * (i % 4)) % 16]]; /* SubBytes and ShiftRows */
    if (round < 10)
      for (int c = 0; c < 16; c += 4) {
        uint8_t a = t[c], b = t[c + 1], d = t[c + 2], e = t[c + 3], all = (uint8_t)(a ^ b ^ d ^ e);
        t[c] ^= (uint8_t)(all ^ xtime((uint8_t)(a ^ b)));
        t[c + 1] ^= (uint8_t)(all ^ xtime((uint8_t)(b ^ d)));
        t[c + 2] ^= (uint8_t)(all ^ xtime((uint8_t)(d ^ e)));
        t[c + 3] ^= (uint8_t)(all ^ xtime((uint8_t)(e ^ a)));
      }
    for (int i = 0; i < 4; i++) k[i] ^= (uint8_t)(sbox[k[12 + (i + 1) % 4]] ^ (i ? 0 : rcon));
    for (int i = 4; i < 16; i++) k[i] ^= k[i - 4];
    rcon = xtime(rcon);
    for (int i = 0; i < 16; i++) s[i] = (uint8_t)(t[i] ^ k[i]);
  }
}

static void absorb(const uint8_t key[16], uint8_t mac[16], size_t *at, const uint8_t *p, size_t n)
{
  for (size_t i = 0; i < n; i++) {
    mac[(*at)++] ^= p[i];
    if (*at == 16) { encrypt(key, mac); *at = 0; }
  }
}

static void pad(const uint8_t key[16], uint8_t mac[16], size_t *at)
{
  if (*at) { encrypt(key, mac); *at = 0; }
}

static void tag_of(const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
                   const uint8_t *plain, size_t n, uint8_t tag[8])
{
  uint8_t mac[16], len[2] = { (uint8_t)(aad_n >> 8), (uint8_t)aad_n };
  size_t at = 0;
  mac[0] = (uint8_t)((aad_n ? 0x40 : 0) | (3 << 3) | 1);
  memcpy(mac + 1, nonce, 13);
  mac[14] = (uint8_t)(n >> 8);
  mac[15] = (uint8_t)n;
  encrypt(key, mac);
  if (aad_n) {
    absorb(key, mac, &at, len, 2);
    absorb(key, mac, &at, aad, aad_n);
    pad(key, mac, &at);
  }
  absorb(key, mac, &at, plain, n);
  pad(key, mac, &at);
  memcpy(tag, mac, 8);
}

/* Counter block i of the stream; block 0 covers the tag. */
static void stream(const uint8_t key[16], const uint8_t nonce[13], unsigned i, uint8_t out[16])
{
  out[0] = 1;
  memcpy(out + 1, nonce, 13);
  out[14] = (uint8_t)(i >> 8);
  out[15] = (uint8_t)i;
  encrypt(key, out);
}

static void crypt(const uint8_t key[16], const uint8_t nonce[13], const uint8_t *in, size_t n, uint8_t *out)
{
  uint8_t s[16];
  for (size_t i = 0; i < n; i++) {
    if (!(i % 16)) stream(key, nonce, (unsigned)(i / 16 + 1), s);
    out[i] = (uint8_t)(in[i] ^ s[i % 16]);
  }
}

static bool seal(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
                 const uint8_t *in, size_t n, uint8_t *out, uint8_t tag[8])
{
  uint8_t s[16];
  (void)ctx;
  build_sbox();
  tag_of(key, nonce, aad, aad_n, in, n, tag);
  stream(key, nonce, 0, s);
  for (int i = 0; i < 8; i++) tag[i] ^= s[i];
  crypt(key, nonce, in, n, out);
  return true;
}

static bool unseal(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
                   const uint8_t *in, size_t n, uint8_t *out, const uint8_t tag[8])
{
  uint8_t s[16], want[8], diff = 0;
  (void)ctx;
  build_sbox();
  crypt(key, nonce, in, n, out);
  tag_of(key, nonce, aad, aad_n, out, n, want);
  stream(key, nonce, 0, s);
  for (int i = 0; i < 8; i++) diff |= (uint8_t)(want[i] ^ s[i] ^ tag[i]);
  return !diff;
}

tk_aead_t ccm_host_ops(void)
{
  tk_aead_t a = { NULL, seal, unseal };
  return a;
}
