/* Tiny helpers shared by vec.c and sim.c: hex in, canonical JSON out. */
#ifndef TK_HOST_JSON_H
#define TK_HOST_JSON_H
#include <stdio.h>
#include <string.h>
#include "tk_pack.h"

static int hexval(char c)
{
  return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : -1;
}

/* Returns the byte count, or -1. */
static long unhex(const char *s, uint8_t *out, size_t cap)
{
  size_t n = 0;
  while (s[0] && s[0] != ' ' && s[0] != '\r' && s[0] != '\n') {
    int a = hexval(s[0]), b = a < 0 ? -1 : hexval(s[1]);
    if (b < 0 || n >= cap) return -1;
    out[n++] = (uint8_t)(a * 16 + b);
    s += 2;
  }
  return (long)n;
}

static void puthex(const uint8_t *p, size_t n)
{
  for (size_t i = 0; i < n; i++) printf("%02x", p[i]);
}

static void json_str(const uint8_t *p, size_t n)
{
  putchar('"');
  for (size_t i = 0; i < n; i++) {
    if (p[i] == '"' || p[i] == '\\') { putchar('\\'); putchar(p[i]); }
    else if (p[i] < 0x20) printf("\\u%04x", p[i]);
    else putchar(p[i]);
  }
  putchar('"');
}

static const char *err_name(int code)
{
  static const char *const names[] = { "ok", "E_NOT_AUTHORISED", "E_BUSY", "E_PROTOCOL", "E_BAD_FRAME",
    "E_BAD_STATE", "E_REV_CONFLICT", "E_TOO_LARGE", "E_LENGTH", "E_CRC", "E_DECODE", "E_PACK_VERSION",
    "E_PACK_INVALID", "E_CID_MISMATCH", "E_SEQ_CONFLICT", "E_STORAGE", "E_TIMEOUT", "E_NO_OBJECT",
    "E_UNSUPPORTED", "E_USER_DECLINED", "E_LOW_BATTERY", "E_PROMPT_TIMEOUT" };
  return names[code];
}

static void json_field(const uint8_t *b, const char *name, tk_str_t s)
{
  printf("\"%s\":", name);
  json_str(b + s.off, s.len);
}

/* Canonical pack JSON: only the fields that were present (pack 1.3). */
static void json_pack(const uint8_t *b, const tk_pack_t *p)
{
  printf("{\"v\":[2,%u],\"cid\":\"", p->v_minor);
  puthex(p->cid, 8);
  printf("\",\"rev\":%u,\"ident\":{", p->rev);
  json_field(b, "name", p->name);
  if (p->has & TK_HAS_ANCESTRY) { putchar(','); json_field(b, "ancestry", p->ancestry); }
  if (p->has & TK_HAS_CLS) { putchar(','); json_field(b, "cls", p->cls); }
  if (p->has & TK_HAS_LEVEL) printf(",\"level\":%u", p->level);
  putchar('}');
  if (p->has & TK_HAS_RULES) {
    static const char *const names[] = { "set", "flags", "lr_hp_pct", "lr_hd_pct", "lr_hd_min", "lr_exh",
                                         "exh_max" };
    unsigned v[7] = { p->set, p->flags, p->lr_hp_pct, p->lr_hd_pct, p->lr_hd_min, p->lr_exh, p->exh_max };
    const char *sep = "";
    printf(",\"rules\":{");
    for (int k = 0; k < 7; k++)
      if (p->has & TK_HAS_RULE(k)) { printf("%s\"%s\":%u", sep, names[k], v[k]); sep = ","; }
    putchar('}');
  }
  printf(",\"core\":{\"hp_max\":%u", p->hp_max);
  if (p->has & TK_HAS_AC) printf(",\"ac\":%u", p->ac);
  if (p->has & TK_HAS_SPEED) printf(",\"speed\":%u", p->speed);
  if (p->has & TK_HAS_INIT) printf(",\"init\":%d", p->init);
  if (p->has & TK_HAS_PROF) printf(",\"prof\":%u", p->prof);
  if (p->has & TK_HAS_PP) printf(",\"pp\":%u", p->pp);
  if (p->has & TK_HAS_HD_MOD) printf(",\"hd_mod\":%d", p->hd_mod);
  putchar('}');
  if (p->has & TK_HAS_ABIL)
    printf(",\"abil\":[%u,%u,%u,%u,%u,%u]", p->abil[0], p->abil[1], p->abil[2], p->abil[3], p->abil[4], p->abil[5]);
  if (p->has & TK_HAS_SAVES)
    printf(",\"saves\":[%d,%d,%d,%d,%d,%d]", p->saves[0], p->saves[1], p->saves[2], p->saves[3], p->saves[4],
           p->saves[5]);
  if (p->has & TK_HAS_SAVE_PROF) printf(",\"save_prof\":%u", p->save_prof);
  if (p->has & TK_HAS_CAST) {
    const char *sep = "";
    printf(",\"cast\":{");
    if (p->has & TK_HAS_DC) { printf("\"dc\":%u", p->dc); sep = ","; }
    if (p->has & TK_HAS_ATK) { printf("%s\"atk\":%d", sep, p->atk); sep = ","; }
    if (p->has & TK_HAS_SLOTS) {
      printf("%s\"slots\":[", sep);
      for (int i = 0; i < p->n_slots; i++) printf("%s%u", i ? "," : "", p->slots[i]);
      putchar(']');
      sep = ",";
    }
    if (p->pact_max) printf("%s\"pact\":[%u,%u]", sep, p->pact_level, p->pact_max);
    putchar('}');
  }
  if (p->has & TK_HAS_RES) {
    printf(",\"res\":[");
    for (int i = 0; i < p->n_res; i++) {
      const tk_res_t *r = &p->res[i];
      printf("%s[%u,", i ? "," : "", r->id);
      json_str(b + r->label.off, r->label.len);
      printf(",%u,%u,%u]", r->max, r->sr, r->lr);
    }
    putchar(']');
  }
  if (p->has & TK_HAS_HD) {
    printf(",\"hd\":[");
    for (int i = 0; i < p->n_hd; i++) printf("%s[%u,%u]", i ? "," : "", p->hd[i].die, p->hd[i].max);
    putchar(']');
  }
  if (p->has & TK_HAS_QUICK) {
    printf(",\"quick\":[");
    for (int i = 0; i < p->n_quick; i++) {
      const tk_quick_t *q = &p->quick[i];
      printf("%s[%u,%u,", i ? "," : "", q->id, q->kind);
      json_str(b + q->label.off, q->label.len);
      putchar(',');
      json_str(b + q->detail.off, q->detail.len);
      if (q->flags) printf(",%u", q->flags);
      putchar(']');
    }
    putchar(']');
  }
  putchar('}');
}

static void json_spent_map(const char *name, const uint8_t *ids, const uint8_t *v, int n)
{
  const char *sep = "";
  int any = 0;
  for (int i = 0; i < n; i++) any |= v[i];
  if (!any) return;
  printf(",\"%s\":{", name);
  for (int i = 0; i < n; i++)
    if (v[i]) { printf("%s\"%u\":%u", sep, ids[i], v[i]); sep = ","; }
  putchar('}');
}

/* Canonical play JSON: defaults omitted (pack 3.1). */
static void json_play(const tk_pack_t *p, const tk_play_t *s)
{
  uint8_t ids[12];
  int slots = 9;
  printf("{\"v\":[2,%u],\"cid\":\"", s->v_minor);
  puthex(p->cid, 8);
  printf("\",\"pack_rev\":%u,\"seq\":%u,\"hp\":%u", s->pack_rev, s->seq, s->hp);
  if (s->temp) printf(",\"temp\":%u", s->temp);
  while (slots && !s->slots[slots - 1]) slots--;
  if (slots) {
    printf(",\"slots_spent\":[");
    for (int i = 0; i < slots; i++) printf("%s%u", i ? "," : "", s->slots[i]);
    putchar(']');
  }
  if (s->pact) printf(",\"pact_spent\":%u", s->pact);
  for (int i = 0; i < p->n_res; i++) ids[i] = p->res[i].id;
  json_spent_map("res_spent", ids, s->res, p->n_res);
  for (int i = 0; i < p->n_hd; i++) ids[i] = p->hd[i].die;
  json_spent_map("hd_spent", ids, s->hd, p->n_hd);
  if (s->death[0] || s->death[1]) printf(",\"death\":[%u,%u]", s->death[0], s->death[1]);
  if (s->cond) printf(",\"cond\":%u", s->cond);
  if (s->exh) printf(",\"exh\":%u", s->exh);
  if (s->conc) printf(",\"conc\":%u", s->conc);
  if (s->ini) printf(",\"ini\":%d", s->ini - 100);
  putchar('}');
}
#endif
