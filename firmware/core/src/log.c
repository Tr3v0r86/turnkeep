#include <string.h>
#include "tk_log.h"

static void wr16(uint8_t *p, uint16_t v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); }
static uint16_t rd16(const uint8_t *p) { return (uint16_t)(p[0] | (p[1] << 8)); }

void tk_log_add(tk_log_t *l, const tk_log_ev_t *ev)
{
  if (l->count == TK_LOG_MAX) {
    memmove(l->e, l->e + 1, sizeof l->e[0] * (TK_LOG_MAX - 1));
    l->count--;
  }
  l->e[l->count++] = *ev;
  l->next++;
}

void tk_log_cid(tk_log_t *l, const uint8_t cid[8])
{
  if (!memcmp(l->cid, cid, 8)) return;
  memcpy(l->cid, cid, 8);
  l->count = 0;
}

size_t tk_log_encode(const tk_log_t *l, uint8_t out[TK_LOG_CAP])
{
  uint8_t *o = out + 16;
  out[0] = 1;
  out[1] = l->count;
  out[2] = 8;
  out[3] = 0;
  wr16(out + 4, (uint16_t)l->next);
  wr16(out + 6, (uint16_t)(l->next >> 16));
  memcpy(out + 8, l->cid, 8);
  for (int i = 0; i < l->count; i++, o += 8) {
    o[0] = l->e[i].kind;
    o[1] = l->e[i].arg;
    wr16(o + 2, l->e[i].amount);
    wr16(o + 4, l->e[i].hp);
    wr16(o + 6, l->e[i].temp);
  }
  return (size_t)(o - out);
}

bool tk_log_decode(tk_log_t *l, const uint8_t *p, size_t n)
{
  memset(l, 0, sizeof *l);
  if (n < 16 || p[0] != 1 || p[1] > TK_LOG_MAX || p[2] < 8 || n < 16u + (size_t)p[1] * p[2]) return false;
  l->count = p[1];
  l->next = rd16(p + 4) | ((uint32_t)rd16(p + 6) << 16);
  memcpy(l->cid, p + 8, 8);
  for (int i = 0; i < l->count; i++) {
    const uint8_t *e = p + 16 + (size_t)i * p[2];
    l->e[i].kind = e[0];
    l->e[i].arg = e[1];
    l->e[i].amount = rd16(e + 2);
    l->e[i].hp = rd16(e + 4);
    l->e[i].temp = rd16(e + 6);
  }
  return true;
}

size_t tk_log_standing(const tk_log_t *l, uint8_t at[TK_LOG_MAX])
{
  size_t n = 0, floor = 0; /* a new sheet raises the floor: nothing below it can be undone */
  for (int i = 0; i < l->count; i++) {
    uint8_t kind = l->e[i].kind;
    if (kind >= TK_LOG_DAMAGE && kind <= TK_LOG_LONG) at[n++] = (uint8_t)i;
    else if (kind == TK_LOG_UNDO)
      for (int k = l->e[i].arg; k > 0 && n > floor; k--) n--;
    else if (kind == TK_LOG_SHEET) floor = n;
  }
  return n;
}
