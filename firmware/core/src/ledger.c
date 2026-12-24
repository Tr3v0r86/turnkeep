/* Port of the `ledger` reducer and `appReduce` in v2/ui/prototype/index.html. */
#include <string.h>
#include "tk_ledger.h"
#include "tk_rules.h"

#define T_DEATH 100
#define T_SHORT 101
#define T_LONG 102
#define T_ROW(kind, index) (200 + (kind) * 16 + (index))

static bool reached(uint32_t t, uint32_t at) { return (int32_t)(t - at) >= 0; }

char *tk_put_str(char *o, const char *end, const char *s)
{
  while (*s && o + 1 < end) *o++ = *s++;
  *o = 0;
  return o;
}

char *tk_put_num(char *o, const char *end, int32_t v, bool plus)
{
  char d[12];
  int n = 0;
  uint32_t u = v < 0 ? 0u - (uint32_t)v : (uint32_t)v;
  if (v < 0) o = tk_put_str(o, end, "-");
  else if (plus && v > 0) o = tk_put_str(o, end, "+");
  do { d[n++] = (char)('0' + u % 10); u /= 10; } while (u);
  while (n && o + 1 < end) *o++ = d[--n];
  *o = 0;
  return o;
}

void tk_ledger_toast(tk_ledger_t *s, const char *text, uint32_t t)
{
  tk_put_str(s->toast, s->toast + sizeof s->toast, text);
  s->has_toast = true;
  s->toast_until = t + 2500;
}

int tk_ledger_rows(const tk_pack_t *p, tk_row_t out[TK_ROWS_MAX])
{
  int n = 0;
  for (int i = 0; i < 9; i++)
    if (p->slots[i]) { out[n].kind = TK_ROW_SLOT; out[n++].index = (uint8_t)i; }
  if (p->pact_max) { out[n].kind = TK_ROW_PACT; out[n++].index = 0; }
  for (int i = 0; i < p->n_res; i++) { out[n].kind = TK_ROW_RES; out[n++].index = (uint8_t)i; }
  for (int i = 0; i < p->n_hd; i++) { out[n].kind = TK_ROW_HD; out[n++].index = (uint8_t)i; }
  out[n].kind = TK_ROW_UNDO;
  out[n++].index = 0;
  return n;
}

void tk_ledger_load(tk_ledger_t *s, tk_char_t *c, const tk_cfg_t *cfg, uint32_t t)
{
  memset(s, 0, sizeof *s);
  s->c = c;
  s->cfg = *cfg;
  s->dim = cfg->start_dim;
  s->last_at = t;
}

static int dir_of(int btn) { return btn == 0 ? -1 : 1; }
static int sign_of(int target) { return (target == TK_P_DAMAGE || target == TK_P_FAIL) ? -1 : 1; }
static bool is_mark(int target) { return target == TK_P_PASS || target == TK_P_FAIL; }

enum { ST_UP, ST_DEAD, ST_STABLE, ST_DYING };
static int status(const tk_play_t *p)
{
  if (p->hp > 0) return ST_UP;
  if (p->death[1] >= 3) return ST_DEAD;
  if (p->death[0] >= 3) return ST_STABLE;
  return ST_DYING;
}

static int start_target(const tk_ledger_t *s, int btn)
{
  const tk_play_t *p = &s->c->play;
  int st = status(p);
  if (st == ST_DEAD) return btn == 0 ? -1 : TK_P_HEAL;
  if (btn == 0) return st == ST_UP ? TK_P_DAMAGE : TK_P_FAIL;
  if (st == ST_DYING) return TK_P_PASS;
  if (st == ST_STABLE) return TK_P_HEAL;
  return p->hp >= s->c->pack.hp_max ? TK_P_TEMP : TK_P_HEAL;
}

static int wall(const tk_ledger_t *s, int target, bool held)
{
  const tk_play_t *p = &s->c->play;
  if (target == TK_P_DAMAGE) return held ? p->hp + p->temp : 999;
  if (target == TK_P_HEAL) return s->c->pack.hp_max - p->hp;
  if (target == TK_P_TEMP) return 999;
  if (target == TK_P_FAIL) return status(p) == ST_STABLE ? 1 : 3 - p->death[1];
  return 3 - p->death[0];
}

static void apply_pending(const tk_ledger_t *s, tk_play_t *p)
{
  if (!s->pend || s->n == 0) return;
  if (s->target == TK_P_DAMAGE) tk_damage(p, s->n);
  else if (s->target == TK_P_HEAL) tk_heal(&s->c->pack, p, s->n);
  else if (s->target == TK_P_TEMP) tk_temp(p, s->n);
  else if (s->target == TK_P_FAIL && status(p) == ST_STABLE) tk_death(p, false, 1);
  else tk_death(p, s->target == TK_P_PASS, (uint8_t)(s->n > 3 ? 3 : s->n));
}

void tk_ledger_shown(const tk_ledger_t *s, tk_play_t *out)
{
  *out = s->c->play;
  apply_pending(s, out);
}

static void restore(tk_play_t *to, const tk_play_t *from)
{
  uint32_t seq = to->seq, rev = to->pack_rev;
  uint8_t v = to->v_minor;
  *to = *from;
  to->seq = seq;
  to->pack_rev = rev;
  to->v_minor = v;
}

static void delta(char *out, size_t cap, const char *name, int32_t d)
{
  char *o = tk_put_str(out, out + cap, name);
  if (*name) o = tk_put_str(o, out + cap, " ");
  tk_put_num(o, out + cap, d, true);
}

/* Deltas are in what remains, as on screen: before spent minus after spent. */
static void label_for(const tk_char_t *c, int target, const tk_play_t *a, const tk_play_t *b,
                      char out[16])
{
  const tk_pack_t *pk = &c->pack;
  char name[24];
  if (target == TK_P_DAMAGE || target == TK_P_HEAL) delta(out, 16, "", (b->hp + b->temp) - (a->hp + a->temp));
  else if (target == TK_P_TEMP) tk_put_str(out, out + 16, "TMP");
  else if (target == T_SHORT) tk_put_str(out, out + 16, "SHORT");
  else if (target == T_LONG) tk_put_str(out, out + 16, "LONG");
  else if (target == T_DEATH) tk_put_str(out, out + 16, "save");
  else {
    int kind = (target - 200) / 16, i = (target - 200) % 16;
    if (kind == TK_ROW_SLOT) {
      char *o = tk_put_str(name, name + sizeof name, "SL");
      tk_put_num(o, name + sizeof name, i + 1, false);
      delta(out, 16, name, a->slots[i] - b->slots[i]);
    } else if (kind == TK_ROW_PACT) delta(out, 16, "Pact", a->pact - b->pact);
    else if (kind == TK_ROW_RES) {
      tk_text(c->bytes, pk->res[i].label, name, 11);
      delta(out, 16, name, a->res[i] - b->res[i]);
    } else delta(out, 16, "HD", a->hd[i] - b->hd[i]);
  }
}

static void commit(tk_ledger_t *s, const tk_play_t *next, int target, uint32_t t)
{
  tk_play_t o = *next, before;
  tk_hist_t *h = &s->hist;
  if (o.hp > 0) o.death[0] = o.death[1] = 0;
  if (tk_play_same(&s->c->play, &o)) return;
  bool join = h->n && h->e[h->n - 1].target == target && target != T_SHORT && target != T_LONG &&
              t - h->e[h->n - 1].at <= 3000;
  if (join) before = h->e[--h->n].before;
  else before = s->c->play;
  if (!tk_play_same(&before, &o)) {
    if (h->n == TK_HIST_MAX) {
      memmove(h->e, h->e + 1, sizeof h->e[0] * (TK_HIST_MAX - 1));
      h->n--;
    }
    tk_hist_entry_t *e = &h->e[h->n++];
    e->before = before;
    e->at = t;
    e->target = (uint16_t)target;
    label_for(s->c, target, &before, &o, e->label);
  }
  s->c->play = o;
}

static void commit_pending(tk_ledger_t *s, uint32_t t)
{
  if (!s->pend) return;
  tk_play_t next = s->c->play;
  apply_pending(s, &next);
  int target = s->target;
  s->pend = false;
  s->hold = false;
  if (tk_play_same(&s->c->play, &next)) return;
  bool was_up = s->c->play.hp > 0;
  commit(s, &next, is_mark(target) ? T_DEATH : target, t);
  s->fresh = true;
  s->fresh_at = t;
  if (was_up && s->c->play.hp == 0) {
    s->locked = true;
    s->lock_until = t + 1500;
  }
  if (target == TK_P_TEMP) {
    char text[24];
    char *o = tk_put_str(text, text + sizeof text, "TEMP ");
    tk_put_num(o, text + sizeof text, s->c->play.temp, false);
    tk_ledger_toast(s, text, t);
  }
}

bool tk_ledger_fresh_undo(const tk_ledger_t *s, uint32_t t)
{
  return s->view == TK_VIEW_HP && s->fresh && t - s->fresh_at <= s->cfg.undo_ms && s->cfg.undo_ms > 0 &&
         s->hist.n > 0;
}

static void undo(tk_ledger_t *s, uint32_t t)
{
  char text[24];
  if (!s->hist.n) return;
  const tk_hist_entry_t *e = &s->hist.e[--s->hist.n];
  restore(&s->c->play, &e->before);
  if (s->c->play.hp > 0) s->locked = false;
  s->fresh = true;
  s->fresh_at = t;
  char *o = tk_put_str(text, text + sizeof text, "UNDID ");
  tk_put_str(o, text + sizeof text, e->label);
  tk_ledger_toast(s, text, t);
}

static void set_n(tk_ledger_t *s, int n, bool held)
{
  if (n > s->n) {
    int w = wall(s, s->target, held);
    int m = n < w ? n : w;
    n = m > s->n ? m : s->n;
  }
  s->n = (uint16_t)(n < 0 ? 0 : n);
}

static void count(tk_ledger_t *s, const tk_ev_t *g)
{
  int dir = dir_of(g->btn);
  if (g->type == TK_TAP || g->type == TK_HOLD) {
    bool held = g->type == TK_HOLD;
    bool back = s->pend && sign_of(s->target) != dir;
    if (back && s->n == 0 && !held) { s->pend = false; back = false; }
    if (!s->pend) {
      int target = start_target(s, g->btn);
      if (target < 0) return;
      s->pend = true;
      s->target = (uint8_t)target;
      s->n = 0;
      s->idle_since = g->t;
    }
    if (held) { s->hold = true; s->back = back; }
    set_n(s, s->n + (back ? -1 : 1), held);
  } else if (g->type == TK_REPEAT) {
    if (!s->pend || !s->hold || is_mark(s->target)) return;
    set_n(s, s->back ? (s->n + 4) / 5 * 5 - 5 : s->n / 5 * 5 + 5, true);
  } else if (g->type == TK_SQUEEZE) {
    if (!s->pend || !s->hold || is_mark(s->target)) return;
    int next = s->n + (s->back ? -1 : 1);
    if (g->is_auto && next % 5 == 0) return;
    set_n(s, next, true);
  } else return;
  s->idle_since = g->t;
}

/* spent changes by -dir: plus gives back, minus spends */
static uint8_t step(uint8_t spent, uint8_t max, int dir)
{
  int v = (int)spent - dir;
  return (uint8_t)(v < 0 ? 0 : v > max ? max : v);
}

static void pool_step(tk_ledger_t *s, const tk_ev_t *g)
{
  tk_row_t rows[TK_ROWS_MAX];
  if (g->type != TK_TAP && g->type != TK_HOLD) return;
  tk_ledger_rows(&s->c->pack, rows);
  tk_row_t row = rows[s->row];
  s->pools_at = g->t;
  if (row.kind == TK_ROW_UNDO) {
    if (g->btn == 0) undo(s, g->t);
    return;
  }
  const tk_pack_t *pk = &s->c->pack;
  tk_play_t next = s->c->play;
  int dir = dir_of(g->btn), i = row.index;
  if (row.kind == TK_ROW_SLOT) next.slots[i] = step(next.slots[i], pk->slots[i], dir);
  else if (row.kind == TK_ROW_PACT) next.pact = step(next.pact, pk->pact_max, dir);
  else if (row.kind == TK_ROW_RES) next.res[i] = step(next.res[i], pk->res[i].max, dir);
  else next.hd[i] = step(next.hd[i], pk->hd[i].max, dir);
  if (tk_play_same(&s->c->play, &next)) return;
  commit(s, &next, T_ROW(row.kind, i), g->t);
  s->fresh = true;
  s->fresh_at = g->t;
}

static unsigned chord_tap(tk_ledger_t *s, uint32_t t)
{
  if (s->view == TK_VIEW_REST) { s->view = TK_VIEW_HP; s->fresh = false; return 0; }
  if (s->view == TK_VIEW_LINK) { s->view = TK_VIEW_HP; s->fresh = false; return TK_FX_LINK_CLOSE; }
  if (s->pend) {
    if (s->target == TK_P_HEAL) { s->target = TK_P_TEMP; s->idle_since = t; }
    else if (s->target == TK_P_PASS) {
      int w = wall(s, TK_P_HEAL, false);
      s->target = TK_P_HEAL;
      if (s->n > w) s->n = (uint16_t)w;
      s->idle_since = t;
    } else { s->pend = false; s->hold = false; }
    return 0;
  }
  if (s->view == TK_VIEW_POOLS) {
    tk_row_t rows[TK_ROWS_MAX];
    s->row++;
    s->pools_at = t;
    if (s->row >= tk_ledger_rows(&s->c->pack, rows)) { s->view = TK_VIEW_HP; s->row = 0; s->fresh = false; }
    return 0;
  }
  if (tk_ledger_fresh_undo(s, t)) { undo(s, t); return 0; }
  s->view = TK_VIEW_POOLS;
  s->row = 0;
  s->pools_at = t;
  s->fresh = false;
  return 0;
}

static void tick(tk_ledger_t *s, const tk_ev_t *g)
{
  uint32_t t = g->t;
  s->ring = false;
  if (g->chord && s->view != TK_VIEW_REST && s->view != TK_VIEW_LINK &&
      (!s->has_no_rest || reached(g->chord_since, s->no_rest_before)) && t - g->chord_since >= 500) {
    uint32_t pct = (t - g->chord_since - 500) * 100 / 700;
    s->ring = true;
    s->ring_pct = (uint8_t)(pct > 100 ? 100 : pct);
  }
  if (g->down) {
    if (s->pend) s->idle_since = t;
    s->pools_at = t;
  }
  if (s->view == TK_VIEW_REST) {
    if (g->down) s->has_up = false;
    else if (!s->has_up) { s->has_up = true; s->up_since = t; }
    else if (!s->armed && t - s->up_since >= 300) { s->armed = true; s->armed_at = t; }
    if (!g->down && t - s->opened_at >= 6000) s->view = TK_VIEW_HP;
  }
  if (s->pend && !g->down && t - s->idle_since >= (s->target == TK_P_TEMP ? 2500u : 1200u))
    commit_pending(s, t);
  if (s->view == TK_VIEW_POOLS && !g->down && t - s->pools_at >= 10000) {
    s->view = TK_VIEW_HP;
    s->row = 0;
    s->fresh = false;
  }
  if (s->has_toast && reached(t, s->toast_until)) s->has_toast = false;
}

static unsigned reduce(tk_ledger_t *s, const tk_ev_t *g)
{
  uint32_t t = g->t;
  if (g->type == TK_TICK) { tick(s, g); return 0; }
  if (g->type == TK_CANCEL) { s->hold = false; s->ring = false; return 0; }
  if (g->type == TK_CHORD_TAP) return chord_tap(s, t);
  if (g->type == TK_CHORD_HOLD) {
    s->ring = false;
    if (s->view == TK_VIEW_LINK) return 0;
    if (s->view == TK_VIEW_REST) {
      /* protocol 4.1: the sheet must be armed when the second hold begins */
      if (!s->armed || !reached(g->press_at, s->armed_at)) return 0;
      s->view = TK_VIEW_LINK;
      return TK_FX_LINK_OPEN;
    }
    if (s->has_no_rest && !reached(g->press_at, s->no_rest_before)) return 0;
    commit_pending(s, t);
    s->view = TK_VIEW_REST;
    s->fresh = false;
    s->row = 0;
    s->opened_at = t;
    s->has_up = false;
    s->armed = false;
    return 0;
  }
  if (s->locked && !reached(g->press_at, s->lock_until)) return 0;
  if (g->type == TK_RELEASE) {
    s->hold = false;
    if (s->pend) s->idle_since = t;
    return 0;
  }
  if (s->view == TK_VIEW_LINK) return 0;
  if (s->view == TK_VIEW_REST) {
    if ((g->type == TK_TAP || g->type == TK_HOLD) && s->armed && reached(g->press_at, s->armed_at)) {
      bool is_long = g->btn != 0;
      tk_play_t next = s->c->play;
      tk_rest(&s->c->pack, &next, is_long);
      commit(s, &next, is_long ? T_LONG : T_SHORT, t);
      s->view = TK_VIEW_HP;
      s->fresh = true;
      s->fresh_at = t;
      tk_ledger_toast(s, is_long ? "LONG REST" : "SHORT REST", t);
    }
    return 0;
  }
  if (s->view == TK_VIEW_POOLS) { pool_step(s, g); return 0; }
  count(s, g);
  return 0;
}

unsigned tk_ledger_event(tk_ledger_t *s, const tk_ev_t *ev)
{
  tk_play_t before = s->c->play;
  unsigned fx = 0;
  uint32_t t = ev->t;
  if (ev->type == TK_TICK) {
    tk_ev_t g = *ev;
    if (g.down) {
      s->last_at = t;
      if (s->dim) {
        s->dim = false;
        s->has_no_rest = true;
        s->no_rest_before = t + 1000;
        if (s->cfg.wake_consumes) {
          s->swallow = true;
          s->swallow_at = t;
          s->awake = true;
          s->awake_until = t + 1000;
        }
      }
    }
    if (s->swallow && g.chord && reached(s->swallow_at, g.chord_since)) g.chord = false;
    if (s->awake && reached(t, s->awake_until)) s->awake = false;
    fx = reduce(s, &g);
    if (!g.down && !s->dim && !s->pend && s->view == TK_VIEW_HP && t - s->last_at >= 20000) s->dim = true;
  } else if (!(s->swallow && reached(s->swallow_at, ev->press_at))) {
    fx = reduce(s, ev);
  }
  if (!tk_play_same(&before, &s->c->play)) fx |= TK_FX_CHANGED;
  return fx;
}

unsigned tk_ledger_settle(tk_ledger_t *s, uint32_t t)
{
  tk_play_t before = s->c->play;
  commit_pending(s, t);
  s->view = TK_VIEW_HP;
  s->row = 0;
  s->fresh = false;
  s->ring = false;
  return tk_play_same(&before, &s->c->play) ? 0 : TK_FX_CHANGED;
}
