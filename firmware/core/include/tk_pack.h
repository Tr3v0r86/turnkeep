/* CharacterPack v2 and play state (CHARACTER-PACK-V2 1 to 3). */
#ifndef TK_PACK_H
#define TK_PACK_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define TK_PACK_CAP 4096
#define TK_PLAY_CAP 256
#define TK_BUNDLE_CAP 4353

/* Protocol 3.8 numbers. */
enum {
  TK_OK = 0, TK_E_NOT_AUTHORISED, TK_E_BUSY, TK_E_PROTOCOL, TK_E_BAD_FRAME, TK_E_BAD_STATE,
  TK_E_REV_CONFLICT, TK_E_TOO_LARGE, TK_E_LENGTH, TK_E_CRC, TK_E_DECODE, TK_E_PACK_VERSION,
  TK_E_PACK_INVALID, TK_E_CID_MISMATCH, TK_E_SEQ_CONFLICT, TK_E_STORAGE, TK_E_TIMEOUT,
  TK_E_NO_OBJECT, TK_E_UNSUPPORTED, TK_E_USER_DECLINED, TK_E_LOW_BATTERY, TK_E_PROMPT_TIMEOUT
};

typedef struct { uint8_t code, detail; } tk_err_t;
typedef struct { uint16_t off, len; } tk_str_t; /* into the pack bytes; len 0 absent */
typedef struct { uint8_t id, max, sr, lr; tk_str_t label; } tk_res_t;
typedef struct { uint8_t id, kind, flags; tk_str_t label, detail; } tk_quick_t;
typedef struct { uint8_t die, max; } tk_hd_t;

/* has: which optional fields were present */
#define TK_HAS_ANCESTRY (1u << 0)
#define TK_HAS_CLS (1u << 1)
#define TK_HAS_LEVEL (1u << 2)
#define TK_HAS_AC (1u << 3)
#define TK_HAS_SPEED (1u << 4)
#define TK_HAS_INIT (1u << 5)
#define TK_HAS_PROF (1u << 6)
#define TK_HAS_PP (1u << 7)
#define TK_HAS_HD_MOD (1u << 8)
#define TK_HAS_ABIL (1u << 9)
#define TK_HAS_SAVES (1u << 10)
#define TK_HAS_SAVE_PROF (1u << 11)
#define TK_HAS_CAST (1u << 12)
#define TK_HAS_DC (1u << 13)
#define TK_HAS_ATK (1u << 14)
#define TK_HAS_SLOTS (1u << 15)
#define TK_HAS_RES (1u << 16)
#define TK_HAS_HD (1u << 17)
#define TK_HAS_QUICK (1u << 18)
#define TK_HAS_RULES (1u << 19)
#define TK_HAS_RULE(k) (1u << (20 + (k))) /* k 0..6, rules map keys */

typedef struct {
  uint8_t v_minor, cid[8];
  uint32_t rev, has;
  tk_str_t name, ancestry, cls;
  uint8_t level;
  uint16_t set;
  uint8_t flags, lr_hp_pct, lr_hd_pct, lr_hd_min, lr_exh, exh_max;
  uint16_t hp_max, speed;
  uint8_t ac, prof, pp;
  int8_t init, hd_mod;
  uint8_t abil[6];
  int8_t saves[6];
  uint8_t save_prof;
  uint8_t dc;
  int8_t atk;
  uint8_t slots[9], n_slots, pact_level, pact_max;
  uint8_t n_res, n_hd, n_quick;
  tk_res_t res[12];
  tk_hd_t hd[4];
  tk_quick_t quick[12];
} tk_pack_t;

typedef struct { /* counts are SPENT */
  uint8_t v_minor;
  uint32_t pack_rev, seq;
  uint16_t hp, temp;
  uint8_t slots[9], pact, res[12], hd[4], death[2]; /* res, hd by pack position */
  uint32_t cond;
  uint8_t exh, conc;
  uint8_t ini; /* initiative + 100, 0 none */
} tk_play_t;

typedef struct {
  uint8_t bytes[TK_PACK_CAP];
  uint16_t len;
  tk_pack_t pack;
  tk_play_t play;
} tk_char_t;

tk_err_t tk_pack_decode(const uint8_t *p, size_t n, tk_pack_t *out);
tk_err_t tk_play_decode(const uint8_t *p, size_t n, const tk_pack_t *pack, tk_play_t *out);
/* Checks the bundle's profile and shape; the pack is p[1 .. 1+pack_len]. */
tk_err_t tk_bundle_split(const uint8_t *p, size_t n, size_t *pack_len);
size_t tk_play_encode(const tk_pack_t *pack, const tk_play_t *play, uint8_t out[TK_PLAY_CAP]);
void tk_play_fresh(const tk_pack_t *pack, uint32_t seq, tk_play_t *out);
bool tk_play_same(const tk_play_t *a, const tk_play_t *b); /* ignores seq, pack_rev, v */
/* Copy a pack string for drawing; anything outside the font becomes '?'. UTF-8 out. */
void tk_text(const uint8_t *bytes, tk_str_t s, char *out, size_t cap);
/* seq of an already profile-checked play state, for seq_high. */
bool tk_play_seq(const uint8_t *p, size_t n, uint32_t *seq);
#endif
