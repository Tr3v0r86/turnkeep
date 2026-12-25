#include <string.h>
#include "tk_rules.h"

static uint8_t cap(uint8_t n, uint8_t max, bool *lossy)
{
  if (n <= max) return n;
  *lossy = true;
  return max;
}

bool tk_reconcile(const tk_pack_t *old, const tk_play_t *state, const tk_pack_t *np, tk_play_t *out)
{
  bool lossy = false;
  *out = *state;
  if (state->hp != 0) {
    int32_t hp = (int32_t)np->hp_max - ((int32_t)old->hp_max - (int32_t)state->hp);
    if (hp < 1) { hp = 1; lossy = true; }
    out->hp = (uint16_t)hp;
  }
  for (int i = 0; i < 9; i++) out->slots[i] = cap(state->slots[i], np->slots[i], &lossy);
  out->pact = cap(state->pact, np->pact_max, &lossy);
  memset(out->res, 0, sizeof out->res);
  for (int i = 0; i < old->n_res; i++) {
    int at = -1;
    if (!state->res[i]) continue;
    for (int j = 0; j < np->n_res; j++)
      if (np->res[j].id == old->res[i].id) at = j;
    if (at < 0) lossy = true;
    else out->res[at] = cap(state->res[i], np->res[at].max, &lossy);
  }
  memset(out->hd, 0, sizeof out->hd);
  for (int i = 0; i < old->n_hd; i++) {
    int at = -1;
    if (!state->hd[i]) continue;
    for (int j = 0; j < np->n_hd; j++)
      if (np->hd[j].die == old->hd[i].die) at = j;
    if (at < 0) lossy = true;
    else out->hd[at] = cap(state->hd[i], np->hd[at].max, &lossy);
  }
  out->exh = cap(state->exh, np->exh_max, &lossy);
  if (out->conc >= 1 && out->conc <= 250) {
    bool found = false;
    for (int j = 0; j < np->n_quick; j++)
      if (np->quick[j].id == out->conc) found = true;
    if (!found) out->conc = 0;
  }
  if (!out->hp) out->conc = 0;
  out->pack_rev = np->rev;
  return lossy;
}

void tk_rest(const tk_pack_t *pk, tk_play_t *s, bool is_long)
{
  for (int i = 0; i < pk->n_res; i++) {
    uint8_t amount = is_long ? pk->res[i].lr : pk->res[i].sr;
    if (amount == 255 || amount >= s->res[i]) s->res[i] = 0;
    else s->res[i] = (uint8_t)(s->res[i] - amount);
  }
  s->ini = 0; /* both rests clear tonight's initiative */
  if (!s->hp && !is_long) s->conc = 0;
  if (!is_long) {
    if (pk->flags & 4) s->pact = 0;
    if (pk->flags & 8) memset(s->slots, 0, sizeof s->slots);
    return;
  }
  uint16_t floor_hp = (uint16_t)((uint32_t)pk->hp_max * pk->lr_hp_pct / 100);
  if (s->hp < floor_hp) s->hp = floor_hp;
  if (pk->flags & 16) s->temp = 0;
  if (pk->flags & 1) memset(s->slots, 0, sizeof s->slots);
  if (pk->flags & 2) s->pact = 0;
  uint32_t total = 0, done = 0;
  for (int i = 0; i < pk->n_hd; i++) total += pk->hd[i].max;
  uint32_t back = total * pk->lr_hd_pct / 100;
  if (back < pk->lr_hd_min) back = pk->lr_hd_min;
  for (int k = 0; k < pk->n_hd; k++) { /* largest die first */
    int best = -1;
    for (int i = 0; i < pk->n_hd; i++)
      if (!(done & (1u << i)) && (best < 0 || pk->hd[i].die > pk->hd[best].die)) best = i;
    done |= 1u << best;
    uint32_t n = s->hd[best] < back ? s->hd[best] : back;
    s->hd[best] = (uint8_t)(s->hd[best] - n);
    back -= n;
  }
  s->exh = s->exh > pk->lr_exh ? (uint8_t)(s->exh - pk->lr_exh) : 0;
  s->death[0] = s->death[1] = 0;
  s->conc = 0;
}

static void alive(tk_play_t *s)
{
  if (s->hp > 0) s->death[0] = s->death[1] = 0;
  else s->conc = 0; /* any change that leaves hp at 0 ends concentration */
}

void tk_damage(tk_play_t *s, uint16_t n)
{
  uint16_t t = s->temp < n ? s->temp : n;
  s->temp = (uint16_t)(s->temp - t);
  n = (uint16_t)(n - t);
  s->hp = s->hp > n ? (uint16_t)(s->hp - n) : 0;
  alive(s);
}

void tk_heal(const tk_pack_t *pack, tk_play_t *s, uint16_t n)
{
  uint32_t hp = (uint32_t)s->hp + n;
  s->hp = (uint16_t)(hp > pack->hp_max ? pack->hp_max : hp);
  alive(s);
}

void tk_temp(tk_play_t *s, uint16_t n)
{
  if (n > s->temp) s->temp = n;
  if (s->temp > 999) s->temp = 999;
  alive(s);
}

void tk_death(tk_play_t *s, bool pass, uint8_t n)
{
  if (!pass && s->death[0] >= 3) {
    s->death[0] = 0;
    s->death[1] = 1;
  } else {
    uint32_t v = (uint32_t)s->death[pass ? 0 : 1] + n;
    s->death[pass ? 0 : 1] = (uint8_t)(v > 3 ? 3 : v);
  }
  alive(s);
}
