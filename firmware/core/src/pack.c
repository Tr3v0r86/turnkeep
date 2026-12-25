/* Mirrors v2/contract/tools/pack.mjs: same checks, same order, same error codes. */
#include <string.h>
#include "tk_cbor.h"
#include "tk_pack.h"

static tk_err_t err(uint8_t code, uint8_t detail)
{
  tk_err_t e = { code, detail };
  return e;
}

/* ---- typed reads on checked CBOR ---- */
static bool get_uint(tk_cur_t c, uint32_t lo, uint32_t hi, uint32_t *out)
{
  tk_item_t it = tk_cbor_next(&c);
  if (it.major != TK_CB_UINT || it.n < lo || it.n > hi) return false;
  *out = it.n;
  return true;
}

static bool get_int(tk_cur_t c, int32_t lo, int32_t hi, int32_t *out)
{
  tk_item_t it = tk_cbor_next(&c);
  int32_t v;
  if (it.major > TK_CB_NEG || it.n > 0x7FFFFFFFu) return false;
  v = it.major == TK_CB_UINT ? (int32_t)it.n : -1 - (int32_t)it.n;
  if (v < lo || v > hi) return false;
  *out = v;
  return true;
}

static bool get_array(tk_cur_t *c, uint32_t lo, uint32_t hi, uint32_t *n)
{
  tk_item_t it = tk_cbor_next(c);
  if (it.major != TK_CB_ARRAY || it.n < lo || it.n > hi) return false;
  *n = it.n;
  return true;
}

static bool get_text(tk_cur_t c, uint32_t max_chars, tk_str_t *out)
{
  tk_item_t it = tk_cbor_next(&c);
  uint32_t chars = 0;
  if (it.major != TK_CB_TEXT) return false;
  for (uint32_t i = 0; i < it.n; i++) {
    uint8_t b = c.p[c.pos + i];
    if (b < 32 || b == 127) return false;
    if ((b & 0xC0) != 0x80) chars++;
  }
  if (chars < 1 || chars > max_chars) return false;
  out->off = (uint16_t)c.pos;
  out->len = (uint16_t)it.n;
  return true;
}

/* Optional uint in a map: false only when present and wrong. */
static bool opt_uint(tk_cur_t map, uint32_t key, uint32_t lo, uint32_t hi, uint32_t *v, bool *present)
{
  tk_cur_t c;
  *present = tk_cbor_find(map, key, &c);
  return !*present || get_uint(c, lo, hi, v);
}

static bool opt_int(tk_cur_t map, uint32_t key, int32_t lo, int32_t hi, int32_t *v, bool *present)
{
  tk_cur_t c;
  *present = tk_cbor_find(map, key, &c);
  return !*present || get_int(c, lo, hi, v);
}

static bool is_map(tk_cur_t c) { return tk_cbor_next(&c).major == TK_CB_MAP; }

/* ---- version ---- */
static tk_err_t version(tk_cur_t top, uint8_t *minor)
{
  tk_cur_t c;
  uint32_t n, major, mn;
  if (!is_map(top) || !tk_cbor_find(top, 0, &c) || !get_array(&c, 2, 0xFFFFFFFFu, &n))
    return err(TK_E_PACK_INVALID, 0);
  if (!get_uint(c, 0, 0xFFFFFFFFu, &major)) return err(TK_E_PACK_INVALID, 0);
  tk_cbor_skip(&c);
  if (!get_uint(c, 0, 0xFFFFFFFFu, &mn)) return err(TK_E_PACK_INVALID, 0);
  if (major != 2) return err(TK_E_PACK_VERSION, 2);
  if (mn > 255) return err(TK_E_PACK_INVALID, 0);
  *minor = (uint8_t)mn;
  return err(TK_OK, 0);
}

/* ---- pack sections ---- */
__attribute__((noinline)) static bool sec_cid(tk_cur_t c, tk_pack_t *o)
{
  tk_item_t it = tk_cbor_next(&c);
  if (it.major != TK_CB_BYTES || it.n != 8) return false;
  memcpy(o->cid, c.p + c.pos, 8);
  return true;
}

__attribute__((noinline)) static bool sec_ident(tk_cur_t m, tk_pack_t *o)
{
  tk_cur_t c;
  uint32_t v = 0;
  bool have;
  if (!is_map(m) || !tk_cbor_find(m, 0, &c) || !get_text(c, 20, &o->name)) return false;
  if (tk_cbor_find(m, 1, &c)) {
    if (!get_text(c, 16, &o->ancestry)) return false;
    o->has |= TK_HAS_ANCESTRY;
  }
  if (tk_cbor_find(m, 2, &c)) {
    if (!get_text(c, 24, &o->cls)) return false;
    o->has |= TK_HAS_CLS;
  }
  if (!opt_uint(m, 3, 1, 20, &v, &have)) return false;
  if (have) { o->level = (uint8_t)v; o->has |= TK_HAS_LEVEL; }
  return true;
}

__attribute__((noinline)) static bool sec_rules(tk_cur_t m, tk_pack_t *o)
{
  static const uint16_t lo[7] = { 0, 0, 0, 0, 0, 0, 1 };
  static const uint16_t hi[7] = { 65535, 255, 100, 100, 20, 6, 10 };
  if (!is_map(m)) return false;
  o->has |= TK_HAS_RULES;
  for (uint32_t k = 0; k < 7; k++) {
    uint32_t v = 0;
    bool have;
    if (!opt_uint(m, k, lo[k], hi[k], &v, &have)) return false;
    if (!have) continue;
    o->has |= TK_HAS_RULE(k);
    switch (k) {
    case 0: o->set = (uint16_t)v; break;
    case 1: o->flags = (uint8_t)v; break;
    case 2: o->lr_hp_pct = (uint8_t)v; break;
    case 3: o->lr_hd_pct = (uint8_t)v; break;
    case 4: o->lr_hd_min = (uint8_t)v; break;
    case 5: o->lr_exh = (uint8_t)v; break;
    default: o->exh_max = (uint8_t)v; break;
    }
  }
  return true;
}

__attribute__((noinline)) static bool sec_core(tk_cur_t m, tk_pack_t *o)
{
  tk_cur_t c;
  uint32_t v = 0;
  int32_t s = 0;
  bool have;
  if (!is_map(m) || !tk_cbor_find(m, 0, &c) || !get_uint(c, 1, 999, &v)) return false;
  o->hp_max = (uint16_t)v;
  if (!opt_uint(m, 1, 0, 99, &v, &have)) return false;
  if (have) { o->ac = (uint8_t)v; o->has |= TK_HAS_AC; }
  if (!opt_uint(m, 2, 0, 995, &v, &have)) return false;
  if (have) { o->speed = (uint16_t)v; o->has |= TK_HAS_SPEED; }
  if (!opt_int(m, 3, -20, 20, &s, &have)) return false;
  if (have) { o->init = (int8_t)s; o->has |= TK_HAS_INIT; }
  if (!opt_uint(m, 4, 0, 20, &v, &have)) return false;
  if (have) { o->prof = (uint8_t)v; o->has |= TK_HAS_PROF; }
  if (!opt_uint(m, 5, 0, 99, &v, &have)) return false;
  if (have) { o->pp = (uint8_t)v; o->has |= TK_HAS_PP; }
  if (!opt_int(m, 6, -20, 20, &s, &have)) return false;
  if (have) { o->hd_mod = (int8_t)s; o->has |= TK_HAS_HD_MOD; }
  return true;
}

static bool sec_six(tk_cur_t c, int32_t lo, int32_t hi, int32_t out[6])
{
  uint32_t n;
  if (!get_array(&c, 6, 6, &n)) return false;
  for (int i = 0; i < 6; i++) {
    if (!get_int(c, lo, hi, &out[i])) return false;
    tk_cbor_skip(&c);
  }
  return true;
}

__attribute__((noinline)) static bool sec_cast(tk_cur_t m, tk_pack_t *o)
{
  tk_cur_t c;
  uint32_t v = 0, n;
  int32_t s = 0;
  bool have;
  if (!is_map(m)) return false;
  o->has |= TK_HAS_CAST;
  if (!opt_uint(m, 0, 0, 99, &v, &have)) return false;
  if (have) { o->dc = (uint8_t)v; o->has |= TK_HAS_DC; }
  if (!opt_int(m, 1, -20, 99, &s, &have)) return false;
  if (have) { o->atk = (int8_t)s; o->has |= TK_HAS_ATK; }
  if (tk_cbor_find(m, 2, &c)) {
    if (!get_array(&c, 1, 9, &n)) return false;
    for (uint32_t i = 0; i < n; i++) {
      if (!get_uint(c, 0, 99, &v)) return false;
      o->slots[i] = (uint8_t)v;
      tk_cbor_skip(&c);
    }
    o->n_slots = (uint8_t)n;
    o->has |= TK_HAS_SLOTS;
  }
  if (tk_cbor_find(m, 3, &c)) {
    if (!get_array(&c, 2, 0xFFFFFFFFu, &n)) return false;
    if (!get_uint(c, 1, 9, &v)) return false;
    o->pact_level = (uint8_t)v;
    tk_cbor_skip(&c);
    if (!get_uint(c, 1, 99, &v)) return false;
    o->pact_max = (uint8_t)v;
  }
  return true;
}

__attribute__((noinline)) static bool sec_res(tk_cur_t c, tk_pack_t *o)
{
  uint32_t n, len, v;
  if (!get_array(&c, 0, 12, &n)) return false;
  o->has |= TK_HAS_RES;
  for (uint32_t i = 0; i < n; i++) {
    tk_cur_t e = c;
    tk_res_t *r = &o->res[i];
    if (!get_array(&e, 5, 0xFFFFFFFFu, &len)) return false;
    if (!get_uint(e, 1, 250, &v)) return false;
    r->id = (uint8_t)v;
    tk_cbor_skip(&e);
    if (!get_text(e, 10, &r->label)) return false;
    tk_cbor_skip(&e);
    if (!get_uint(e, 1, 250, &v)) return false;
    r->max = (uint8_t)v;
    tk_cbor_skip(&e);
    if (!get_uint(e, 0, 255, &v)) return false;
    r->sr = (uint8_t)v;
    tk_cbor_skip(&e);
    if (!get_uint(e, 0, 255, &v)) return false;
    r->lr = (uint8_t)v;
    for (uint32_t k = 0; k < i; k++)
      if (o->res[k].id == r->id) return false;
    tk_cbor_skip(&c);
  }
  o->n_res = (uint8_t)n;
  return true;
}

__attribute__((noinline)) static bool sec_hd(tk_cur_t c, tk_pack_t *o)
{
  uint32_t n, len, v;
  if (!get_array(&c, 0, 4, &n)) return false;
  o->has |= TK_HAS_HD;
  for (uint32_t i = 0; i < n; i++) {
    tk_cur_t e = c;
    if (!get_array(&e, 2, 0xFFFFFFFFu, &len)) return false;
    if (!get_uint(e, 6, 12, &v) || (v & 1u)) return false;
    o->hd[i].die = (uint8_t)v;
    tk_cbor_skip(&e);
    if (!get_uint(e, 1, 40, &v)) return false;
    o->hd[i].max = (uint8_t)v;
    for (uint32_t k = 0; k < i; k++)
      if (o->hd[k].die == o->hd[i].die) return false;
    tk_cbor_skip(&c);
  }
  o->n_hd = (uint8_t)n;
  return true;
}

__attribute__((noinline)) static bool sec_quick(tk_cur_t c, tk_pack_t *o)
{
  uint32_t n, len, v;
  if (!get_array(&c, 0, 12, &n)) return false;
  o->has |= TK_HAS_QUICK;
  for (uint32_t i = 0; i < n; i++) {
    tk_cur_t e = c;
    tk_quick_t *q = &o->quick[i];
    if (!get_array(&e, 4, 0xFFFFFFFFu, &len)) return false;
    if (!get_uint(e, 1, 250, &v)) return false;
    q->id = (uint8_t)v;
    tk_cbor_skip(&e);
    if (!get_uint(e, 0, 0xFFFFFFFFu, &v)) return false;
    q->kind = (uint8_t)(v > 255 ? 255 : v); /* above 2 reads as note */
    tk_cbor_skip(&e);
    if (!get_text(e, 16, &q->label)) return false;
    tk_cbor_skip(&e);
    if (!get_text(e, 40, &q->detail)) return false;
    tk_cbor_skip(&e);
    q->flags = 0;
    if (len >= 5) {
      if (!get_uint(e, 0, 255, &v)) return false;
      q->flags = (uint8_t)v;
    }
    for (uint32_t k = 0; k < i; k++)
      if (o->quick[k].id == q->id) return false;
    tk_cbor_skip(&c);
  }
  o->n_quick = (uint8_t)n;
  return true;
}

/* kept out of line so the decoder does not build one large stack frame */
__attribute__((noinline)) static bool section(uint32_t key, tk_cur_t c, tk_pack_t *o)
{
  uint32_t v = 0;
  int32_t six[6];
  switch (key) {
  case 1: return sec_cid(c, o);
  case 2: if (!get_uint(c, 1, 0xFFFFFFFFu, &o->rev)) return false; return true;
  case 3: return sec_ident(c, o);
  case 4: return sec_rules(c, o);
  case 5: return sec_core(c, o);
  case 6:
    if (!sec_six(c, 1, 30, six)) return false;
    for (int i = 0; i < 6; i++) o->abil[i] = (uint8_t)six[i];
    o->has |= TK_HAS_ABIL;
    return true;
  case 7:
    if (!sec_six(c, -30, 30, six)) return false;
    for (int i = 0; i < 6; i++) o->saves[i] = (int8_t)six[i];
    o->has |= TK_HAS_SAVES;
    return true;
  case 8:
    if (!get_uint(c, 0, 63, &v)) return false;
    o->save_prof = (uint8_t)v;
    o->has |= TK_HAS_SAVE_PROF;
    return true;
  case 9: return sec_cast(c, o);
  case 10: return sec_res(c, o);
  case 11: return sec_hd(c, o);
  default: return sec_quick(c, o);
  }
}

tk_err_t tk_pack_decode(const uint8_t *p, size_t n, tk_pack_t *out)
{
  tk_cur_t top = { p, n, 0 }, c;
  memset(out, 0, sizeof *out);
  /* 2014 preset (pack 2.2) */
  out->set = 2014; out->flags = 0x37; out->lr_hp_pct = 100; out->lr_hd_pct = 50;
  out->lr_hd_min = 1; out->lr_exh = 1; out->exh_max = 6;
  if (n > 0xFFFF || !tk_cbor_check(p, n, false)) return err(TK_E_DECODE, 0);
  tk_err_t e = version(top, &out->v_minor);
  if (e.code) return e;
  for (uint32_t key = 1; key <= 12; key++) {
    if (!tk_cbor_find(top, key, &c)) {
      if (key == 1 || key == 2 || key == 3 || key == 5) return err(TK_E_PACK_INVALID, (uint8_t)key);
      continue;
    }
    if (!section(key, c, out)) return err(TK_E_PACK_INVALID, (uint8_t)key);
  }
  return err(TK_OK, 0);
}

/* ---- play state ---- */
static bool spent_array(tk_cur_t c, const uint8_t max[9], uint8_t out[9])
{
  uint32_t n, v;
  if (!get_array(&c, 0, 9, &n)) return false;
  for (uint32_t i = 0; i < n; i++) {
    if (!get_uint(c, 0, max[i], &v)) return false;
    out[i] = (uint8_t)v;
    tk_cbor_skip(&c);
  }
  return true;
}

/* A map of id to count; `ids` and `max` describe the pack's entries. */
static bool spent_map(tk_cur_t c, const uint8_t *ids, const uint8_t *max, int count, uint8_t *out)
{
  tk_item_t m = tk_cbor_next(&c);
  if (m.major != TK_CB_MAP) return false;
  for (uint32_t i = 0; i < m.n; i++) {
    tk_item_t k = tk_cbor_next(&c);
    int at = -1;
    uint32_t v;
    for (int j = 0; j < count; j++)
      if (ids[j] == k.n) at = j;
    if (at < 0 || !get_uint(c, 0, max[at], &v)) return false;
    out[at] = (uint8_t)v;
    tk_cbor_skip(&c);
  }
  return true;
}

static bool play_key(uint32_t key, tk_cur_t c, const tk_pack_t *p, tk_play_t *o)
{
  uint32_t v = 0, n;
  uint8_t ids[12], max[12];
  switch (key) {
  case 2: return get_uint(c, 1, 0xFFFFFFFFu, &o->pack_rev);
  case 3: return get_uint(c, 0, 0xFFFFFFFFu, &o->seq);
  case 4: if (!get_uint(c, 0, p->hp_max, &v)) return false; o->hp = (uint16_t)v; return true;
  case 5: if (!get_uint(c, 0, 999, &v)) return false; o->temp = (uint16_t)v; return true;
  case 6: return spent_array(c, p->slots, o->slots);
  case 7: if (!get_uint(c, 0, p->pact_max, &v)) return false; o->pact = (uint8_t)v; return true;
  case 8:
    for (int i = 0; i < p->n_res; i++) { ids[i] = p->res[i].id; max[i] = p->res[i].max; }
    return spent_map(c, ids, max, p->n_res, o->res);
  case 9:
    for (int i = 0; i < p->n_hd; i++) { ids[i] = p->hd[i].die; max[i] = p->hd[i].max; }
    return spent_map(c, ids, max, p->n_hd, o->hd);
  case 10:
    if (!get_array(&c, 2, 2, &n)) return false;
    for (int i = 0; i < 2; i++) {
      if (!get_uint(c, 0, 3, &v)) return false;
      o->death[i] = (uint8_t)v;
      tk_cbor_skip(&c);
    }
    return true;
  case 11: return get_uint(c, 0, 0xFFFFFFFFu, &o->cond);
  case 12: if (!get_uint(c, 0, p->exh_max, &v)) return false; o->exh = (uint8_t)v; return true;
  case 14: {
    tk_item_t it = tk_cbor_next(&c);
    if (it.major == TK_CB_UINT && it.n <= 60) o->ini = (uint8_t)(100 + it.n);
    else if (it.major == TK_CB_NEG && it.n <= 19) o->ini = (uint8_t)(99 - it.n);
    else return false;
    return true;
  }
  default:
    if (!get_uint(c, 0, 255, &v)) return false;
    o->conc = (uint8_t)v;
    if (v == 0 || v == 255) return true;
    for (int i = 0; i < p->n_quick; i++)
      if (p->quick[i].id == v) return true;
    return false;
  }
}

tk_err_t tk_play_decode(const uint8_t *p, size_t n, const tk_pack_t *pack, tk_play_t *out)
{
  tk_cur_t top = { p, n, 0 }, c;
  memset(out, 0, sizeof *out);
  if (!tk_cbor_check(p, n, false)) return err(TK_E_DECODE, 0);
  tk_err_t e = version(top, &out->v_minor);
  if (e.code) return e;
  if (!tk_cbor_find(top, 1, &c)) return err(TK_E_PACK_INVALID, 0x81);
  tk_item_t it = tk_cbor_next(&c);
  if (it.major != TK_CB_BYTES || it.n != 8) return err(TK_E_PACK_INVALID, 0x81);
  if (memcmp(c.p + c.pos, pack->cid, 8) != 0) return err(TK_E_CID_MISMATCH, 0);
  for (uint32_t key = 2; key <= 14; key++) {
    if (!tk_cbor_find(top, key, &c)) {
      if (key <= 4) return err(TK_E_PACK_INVALID, (uint8_t)(0x80 + key));
      continue;
    }
    if (!play_key(key, c, pack, out)) return err(TK_E_PACK_INVALID, (uint8_t)(0x80 + key));
  }
  return err(TK_OK, 0);
}

bool tk_play_seq(const uint8_t *p, size_t n, uint32_t *seq)
{
  tk_cur_t top = { p, n, 0 }, c;
  if (!tk_cbor_check(p, n, false) || !tk_cbor_find(top, 3, &c)) return false;
  return get_uint(c, 0, 0xFFFFFFFFu, seq);
}

tk_err_t tk_bundle_split(const uint8_t *p, size_t n, size_t *pack_len)
{
  tk_cur_t c = { p, n, 0 };
  if (!tk_cbor_check(p, n, true)) return err(TK_E_DECODE, 0);
  tk_item_t a = tk_cbor_next(&c);
  if (a.major != TK_CB_ARRAY || a.n != 2 || !is_map(c)) return err(TK_E_DECODE, 0);
  size_t start = c.pos;
  tk_cbor_skip(&c);
  if (!is_map(c)) return err(TK_E_DECODE, 0);
  *pack_len = c.pos - start;
  return err(TK_OK, 0);
}

/* ---- encode ---- */
static uint8_t *put(uint8_t *o, uint8_t major, uint32_t n)
{
  uint8_t m = (uint8_t)(major << 5);
  if (n < 24) *o++ = (uint8_t)(m | n);
  else if (n < 0x100) { *o++ = m | 24; *o++ = (uint8_t)n; }
  else if (n < 0x10000) { *o++ = m | 25; *o++ = (uint8_t)(n >> 8); *o++ = (uint8_t)n; }
  else {
    *o++ = m | 26;
    for (int s = 24; s >= 0; s -= 8) *o++ = (uint8_t)(n >> s);
  }
  return o;
}

static uint8_t *pair(uint8_t *o, uint32_t key, uint32_t value)
{
  return put(put(o, TK_CB_UINT, key), TK_CB_UINT, value);
}

/* Non-zero entries, keys ascending. */
static uint8_t *put_spent(uint8_t *o, uint32_t key, const uint8_t *ids, const uint8_t *spent, int n)
{
  uint32_t used = 0;
  for (int i = 0; i < n; i++) used += spent[i] != 0;
  if (!used) return o;
  o = put(put(o, TK_CB_UINT, key), TK_CB_MAP, used);
  for (uint32_t last = 0, k = 0; k < used; k++) {
    int best = -1;
    for (int i = 0; i < n; i++)
      if (spent[i] && ids[i] > last && (best < 0 || ids[i] < ids[best])) best = i;
    o = pair(o, ids[best], spent[best]);
    last = ids[best];
  }
  return o;
}

size_t tk_play_encode(const tk_pack_t *pk, const tk_play_t *s, uint8_t out[TK_PLAY_CAP])
{
  uint8_t ids[12], *o = out + 1;
  int slots = 9, count = 5;
  uint32_t res_used = 0, hd_used = 0;
  while (slots && !s->slots[slots - 1]) slots--;
  for (int i = 0; i < pk->n_res; i++) res_used += s->res[i] != 0;
  for (int i = 0; i < pk->n_hd; i++) hd_used += s->hd[i] != 0;
  count += (s->temp != 0) + (slots != 0) + (s->pact != 0) + (res_used != 0) + (hd_used != 0) +
           (s->death[0] || s->death[1]) + (s->cond != 0) + (s->exh != 0) + (s->conc != 0) +
           (s->ini != 0);
  out[0] = (uint8_t)(0xA0 | count); /* at most 15 pairs */
  o = put(put(o, TK_CB_UINT, 0), TK_CB_ARRAY, 2);
  /* key 14 needs minor version 1 or higher */
  o = put(put(o, TK_CB_UINT, 2), TK_CB_UINT, s->ini && !s->v_minor ? 1 : s->v_minor);
  o = put(put(o, TK_CB_UINT, 1), TK_CB_BYTES, 8);
  memcpy(o, pk->cid, 8);
  o += 8;
  o = pair(o, 2, s->pack_rev);
  o = pair(o, 3, s->seq);
  o = pair(o, 4, s->hp);
  if (s->temp) o = pair(o, 5, s->temp);
  if (slots) {
    o = put(put(o, TK_CB_UINT, 6), TK_CB_ARRAY, (uint32_t)slots);
    for (int i = 0; i < slots; i++) o = put(o, TK_CB_UINT, s->slots[i]);
  }
  if (s->pact) o = pair(o, 7, s->pact);
  for (int i = 0; i < pk->n_res; i++) ids[i] = pk->res[i].id;
  o = put_spent(o, 8, ids, s->res, pk->n_res);
  for (int i = 0; i < pk->n_hd; i++) ids[i] = pk->hd[i].die;
  o = put_spent(o, 9, ids, s->hd, pk->n_hd);
  if (s->death[0] || s->death[1]) {
    o = put(put(o, TK_CB_UINT, 10), TK_CB_ARRAY, 2);
    o = put(o, TK_CB_UINT, s->death[0]);
    o = put(o, TK_CB_UINT, s->death[1]);
  }
  if (s->cond) o = pair(o, 11, s->cond);
  if (s->exh) o = pair(o, 12, s->exh);
  if (s->conc) o = pair(o, 13, s->conc);
  if (s->ini >= 100) o = pair(o, 14, s->ini - 100u);
  else if (s->ini) o = put(put(o, TK_CB_UINT, 14), TK_CB_NEG, 99u - s->ini);
  return (size_t)(o - out);
}

void tk_play_fresh(const tk_pack_t *pack, uint32_t seq, tk_play_t *out)
{
  memset(out, 0, sizeof *out);
  out->pack_rev = pack->rev;
  out->seq = seq;
  out->hp = pack->hp_max;
}

bool tk_play_same(const tk_play_t *a, const tk_play_t *b)
{
  return a->hp == b->hp && a->temp == b->temp && a->pact == b->pact && a->cond == b->cond &&
         a->exh == b->exh && a->conc == b->conc && a->ini == b->ini && !memcmp(a->slots, b->slots, 9) &&
         !memcmp(a->res, b->res, 12) && !memcmp(a->hd, b->hd, 4) && !memcmp(a->death, b->death, 2);
}

void tk_text(const uint8_t *bytes, tk_str_t s, char *out, size_t cap)
{
  size_t o = 0;
  const uint8_t *p = bytes + s.off;
  if (!cap) return;
  for (uint32_t i = 0; i < s.len;) {
    uint8_t b = p[i];
    uint32_t n = b < 0x80 ? 1 : (b & 0xE0) == 0xC0 ? 2 : (b & 0xF0) == 0xE0 ? 3 : 4;
    bool dot = b == 0xC2 && i + 1 < s.len && p[i + 1] == 0xB7;
    size_t need = dot ? 2 : 1;
    if (o + need >= cap) break;
    if (dot) { out[o++] = (char)0xC2; out[o++] = (char)0xB7; }
    else out[o++] = (b >= 0x20 && b < 0x7F) ? (char)b : '?';
    i += n;
  }
  out[o] = 0;
}
