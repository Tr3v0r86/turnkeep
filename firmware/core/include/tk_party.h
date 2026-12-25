/* beacon, roster, timing (PARTY-LINK.md, round 3 H, I, K). No radio, clock, heap or library. */
#ifndef TK_PARTY_H
#define TK_PARTY_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define TK_BEACON_LEN 52
#define TK_BEACON_BODY 28
#define TK_ROSTER_MAX 8

enum { TK_B_DOWN = 1, TK_B_DEAD = 2, TK_B_STABLE = 4, TK_B_LEAVING = 8, TK_B_ASK = 32, TK_B_DM = 64 };

typedef struct {            /* AES-128-CCM, 13-byte nonce, 8-byte tag */
  void *ctx;
  bool (*seal)(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
               const uint8_t *in, size_t n, uint8_t *out, uint8_t tag[8]);
  bool (*open)(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
               const uint8_t *in, size_t n, uint8_t *out, const uint8_t tag[8]);
} tk_aead_t;

typedef struct {
  uint8_t id[3], flags, ini; /* ini: initiative + 100, 0 none */
  uint16_t epoch, hp, hp_max, temp;
  uint32_t boot, count, heard_at, down_at;
  bool fell; /* went from above 0 to 0 while listed */
  char name[41];            /* UTF-8 */
} tk_member_t;

typedef struct {
  tk_aead_t aead;
  uint8_t id[3], key[16];
  bool on;       /* tk_box_party_init was called */
  bool have_key, counted, failed;
  uint32_t boot, count;
  uint8_t n;
  tk_member_t m[TK_ROSTER_MAX]; /* in the order first heard */
  /* sending */
  bool sent, leave_due;
  uint8_t last[TK_BEACON_BODY], burst_left;
  uint32_t sent_at, burst_at;
  /* DM box: its own rest request */
  bool asking;
  uint8_t close_left;
  uint32_t ask_at, close_at;
  /* player box: a request heard from a DM box */
  bool req, req_shown;
  uint32_t req_heard;
} tk_party_t;

uint16_t tk_party_tag(const uint8_t key[16]);
/* name: one byte per character (0x20 to 0x7E or 0xB7), at most 20 are used. */
void tk_party_body(uint8_t body[TK_BEACON_BODY], uint8_t flags, uint8_t ini, uint16_t hp, uint16_t hp_max,
                   uint16_t temp, const uint8_t *name, size_t n);
/* The next beacon if one is due at t, or `force`. Returns TK_BEACON_LEN or 0. */
size_t tk_party_next(tk_party_t *p, uint16_t epoch, const uint8_t body[TK_BEACON_BODY], bool force, uint32_t t,
                     uint8_t out[TK_BEACON_LEN]);
bool tk_party_rx(tk_party_t *p, const uint8_t *f, size_t n, uint32_t t); /* true: accepted */
void tk_party_prune(tk_party_t *p, uint32_t t);
void tk_party_forget(tk_party_t *p);

bool tk_member_away(const tk_member_t *m);
bool tk_member_stale(const tk_member_t *m, uint32_t t);
bool tk_member_flashing(const tk_member_t *m, uint32_t t);
/* Listed members (no DM box) in screen order: initiative first, highest first. Returns the number. */
int tk_party_list(const tk_party_t *p, uint8_t order[TK_ROSTER_MAX]);
int tk_party_near(const tk_party_t *p, uint32_t t);
#endif
