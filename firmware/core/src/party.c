#include <string.h>
#include "tk_party.h"
#include "tk_wire.h"

#define STALE_MS 10000u
#define GONE_MS (30u * 60u * 1000u)
#define AWAY_MS (6u * 60u * 60u * 1000u)
#define REQ_MS 10000u

static void wr16(uint8_t *p, uint16_t v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); }
static void wr32(uint8_t *p, uint32_t v) { wr16(p, (uint16_t)v); wr16(p + 2, (uint16_t)(v >> 16)); }
static uint16_t rd16(const uint8_t *p) { return (uint16_t)(p[0] | (p[1] << 8)); }
static uint32_t rd32(const uint8_t *p) { return rd16(p) | ((uint32_t)rd16(p + 2) << 16); }

uint16_t tk_party_tag(const uint8_t key[16]) { return (uint16_t)tk_crc32(0, key, 16); }

void tk_party_body(uint8_t body[TK_BEACON_BODY], uint8_t flags, uint8_t ini, uint16_t hp, uint16_t hp_max,
                   uint16_t temp, const uint8_t *name, size_t n)
{
  memset(body, 0, TK_BEACON_BODY);
  body[0] = flags;
  body[1] = ini;
  wr16(body + 2, hp);
  wr16(body + 4, hp_max);
  wr16(body + 6, temp);
  memcpy(body + 8, name, n > 20 ? 20 : n);
}

size_t tk_party_next(tk_party_t *p, uint16_t epoch, const uint8_t body[TK_BEACON_BODY], bool force, uint32_t t,
                     uint8_t out[TK_BEACON_LEN])
{
  uint32_t gap = t - p->sent_at;
  bool change = !p->sent || memcmp(body, p->last, TK_BEACON_BODY);
  bool apart = !p->sent || gap >= 100;
  bool burst = p->burst_left && apart && t - p->burst_at >= (p->burst_left == 2 ? 150u : 400u);
  bool periodic = p->sent && gap >= 2000u + ((p->count * 37u + p->id[2]) & 255u);
  if (!force && !(change && apart) && !burst && !periodic) return 0;
  if (!force && change) { p->burst_at = t; p->burst_left = 2; }
  else if (burst) p->burst_left--;
  p->sent = true;
  p->sent_at = t;
  memcpy(p->last, body, TK_BEACON_BODY);
  p->count++;
  out[0] = 'T';
  out[1] = 'K';
  out[2] = 1;
  memcpy(out + 3, p->id, 3);
  wr16(out + 6, epoch);
  wr32(out + 8, p->boot);
  wr32(out + 12, p->count);
  /* a failed seal still counts as taken, so a broken radio never stops the box sleeping */
  if (!p->aead.seal(p->aead.ctx, p->key, out + 3, out, 16, body, TK_BEACON_BODY, out + 16, out + 44)) return 0;
  return TK_BEACON_LEN;
}

bool tk_member_away(const tk_member_t *m) { return (m->flags & TK_B_LEAVING) != 0; }
bool tk_member_stale(const tk_member_t *m, uint32_t t)
{
  return tk_member_away(m) || t - m->heard_at >= STALE_MS;
}
bool tk_member_flashing(const tk_member_t *m, uint32_t t)
{
  return m->fell && !m->hp && !tk_member_stale(m, t) && t - m->down_at < 10000u;
}

static void drop(tk_party_t *p, int i)
{
  memmove(p->m + i, p->m + i + 1, sizeof p->m[0] * (size_t)(p->n - i - 1));
  p->n--;
}

/* The longest-silent stale member that is not away, else the longest-away one; -1 none. */
static int victim(const tk_party_t *p, uint32_t t)
{
  int best = -1;
  for (int away = 0; away < 2 && best < 0; away++)
    for (int i = 0; i < p->n; i++) {
      const tk_member_t *m = &p->m[i];
      if (tk_member_away(m) != (away != 0) || !tk_member_stale(m, t)) continue;
      if (best < 0 || t - m->heard_at > t - p->m[best].heard_at) best = i;
    }
  return best;
}

static void read_name(const uint8_t *b, char out[41])
{
  int o = 0;
  for (int i = 0; i < 20 && b[i]; i++) {
    if (b[i] == 0xB7) { out[o++] = (char)0xC2; out[o++] = (char)0xB7; }
    else out[o++] = (b[i] >= 0x20 && b[i] <= 0x7E) ? (char)b[i] : '?';
  }
  out[o] = 0;
}

bool tk_party_rx(tk_party_t *p, const uint8_t *f, size_t n, uint32_t t)
{
  uint8_t b[TK_BEACON_BODY];
  if (!p->on || !p->have_key || n != TK_BEACON_LEN || f[0] != 'T' || f[1] != 'K' || f[2] != 1) return false;
  if (!memcmp(f + 3, p->id, 3)) return false;
  if (!p->aead.open(p->aead.ctx, p->key, f + 3, f, 16, f + 16, TK_BEACON_BODY, b, f + 44)) return false;
  uint16_t epoch = rd16(f + 6), hp = rd16(b + 2), max = rd16(b + 4), temp = rd16(b + 6);
  uint32_t boot = rd32(f + 8), count = rd32(f + 12);
  if (max < 1 || max > 999 || hp > max || temp > 999 || !b[8]) return false;
  int at = -1;
  for (int i = 0; i < p->n; i++)
    if (!memcmp(p->m[i].id, f + 3, 3)) at = i;
  if (at >= 0) {
    const tk_member_t *m = &p->m[at];
    if (m->epoch == epoch ? !(boot > m->boot || (boot == m->boot && count > m->count)) : !tk_member_stale(m, t))
      return false;
  }
  bool known = at >= 0;
  if (!known) {
    if (p->n == TK_ROSTER_MAX) {
      int v = victim(p, t);
      if (v < 0) return false; /* full, nobody stale: ignored, its rest request too */
      drop(p, v);
    }
    at = p->n++;
    memset(&p->m[at], 0, sizeof p->m[at]);
    memcpy(p->m[at].id, f + 3, 3);
  }
  tk_member_t *m = &p->m[at];
  if (known && m->hp > 0 && !hp) { m->fell = true; m->down_at = t; }
  if (hp) m->fell = false;
  m->flags = b[0];
  m->ini = (b[1] >= 80 && b[1] <= 160) ? b[1] : 0;
  m->epoch = epoch;
  m->boot = boot;
  m->count = count;
  m->hp = hp;
  m->hp_max = max;
  m->temp = temp;
  m->heard_at = t;
  read_name(b + 8, m->name);
  if (tk_member_away(m)) m->fell = false; /* stale ends the flash for good */
  if (b[0] & TK_B_DM) { /* the rest flag counts only together with the DM flag */
    if (!(b[0] & TK_B_ASK)) p->req = false;
    else {
      if (!p->req) { p->req = true; p->req_shown = false; }
      p->req_heard = t;
    }
  }
  return true;
}

void tk_party_prune(tk_party_t *p, uint32_t t)
{
  for (int i = p->n - 1; i >= 0; i--)
    if (t - p->m[i].heard_at >= (tk_member_away(&p->m[i]) ? AWAY_MS : GONE_MS)) drop(p, i);
  if (p->req && t - p->req_heard >= REQ_MS) p->req = false;
}

void tk_party_forget(tk_party_t *p)
{
  p->n = 0;
  p->req = false;
}

int tk_party_list(const tk_party_t *p, uint8_t order[TK_ROSTER_MAX])
{
  int n = 0;
  for (int i = 0; i < p->n; i++) {
    if (p->m[i].flags & TK_B_DM) continue;
    int k = n++;
    /* insertion sort, stable: higher initiative first, none is 0 and goes last */
    while (k && p->m[order[k - 1]].ini < p->m[i].ini) { order[k] = order[k - 1]; k--; }
    order[k] = (uint8_t)i;
  }
  return n;
}

int tk_party_near(const tk_party_t *p, uint32_t t)
{
  int n = 0;
  for (int i = 0; i < p->n; i++)
    if (!(p->m[i].flags & TK_B_DM) && !tk_member_stale(&p->m[i], t)) n++;
  return n;
}
