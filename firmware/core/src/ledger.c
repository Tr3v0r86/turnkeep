/* Port of the `ledger` reducer and `appReduce` in v2/ui/prototype/index.html. */
#include <string.h>
#include "tk_ledger.h"
#include "tk_rules.h"

#define T_DEATH 100
#define T_SHORT 101
#define T_LONG 102
#define T_CONC 103
#define T_INI 104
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
  else if (target == T_CONC) tk_put_str(out, out + 16, "CONC");
  else if (target == T_INI) tk_put_str(out, out + 16, "INIT");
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

/* The session log entry of one committed change, kind 0 if this kind of change is not logged. */
static tk_log_ev_t log_of(int target, const tk_play_t *a, const tk_play_t *b)
{
  tk_log_ev_t e = { 0, 0, 0, b->hp, b->temp };
  if (target == TK_P_DAMAGE) {
    e.kind = TK_LOG_DAMAGE;
    e.amount = (uint16_t)(a->hp + a->temp - b->hp - b->temp);
  } else if (target == TK_P_HEAL) {
    e.kind = TK_LOG_HEAL;
    e.amount = (uint16_t)(b->hp - a->hp);
  } else if (target == TK_P_TEMP) {
    e.kind = TK_LOG_TEMP;
    e.amount = b->temp;
  } else if (target == T_DEATH) {
    e.kind = TK_LOG_DEATH;
    e.arg = (uint8_t)(b->death[0] * 16 + b->death[1]);
  } else if (target == T_SHORT) e.kind = TK_LOG_SHORT;
  else if (target == T_LONG) e.kind = TK_LOG_LONG;
  return e;
}

static void note_undo(tk_ledger_t *s, int entries, const tk_play_t *p)
{
  tk_log_ev_t e = { TK_LOG_UNDO, (uint8_t)entries, 0, p->hp, p->temp };
  if (entries) s->note = e;
}

static void commit(tk_ledger_t *s, const tk_play_t *next, int target, uint32_t t)
{
  tk_play_t o = *next, before;
  tk_hist_t *h = &s->hist;
  if (o.hp > 0) o.death[0] = o.death[1] = 0;
  else o.conc = 0;
  if (tk_play_same(&s->c->play, &o)) return;
  bool join = h->n && h->e[h->n - 1].target == target && target != T_SHORT && target != T_LONG &&
              t - h->e[h->n - 1].at <= 3000;
  int logs = 0;
  if (join) {
    logs = h->e[h->n - 1].logs;
    before = h->e[--h->n].before;
  } else before = s->c->play;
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
    tk_log_ev_t ev = log_of(target, &s->c->play, &o);
    if (ev.kind) { s->note = ev; logs++; }
    e->logs = (uint8_t)(logs > 255 ? 255 : logs);
  } else note_undo(s, logs, &o); /* the merge undid the whole step */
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
  uint8_t passes = s->c->play.death[0], fails = s->c->play.death[1];
  uint8_t conc = s->c->play.conc;
  uint16_t n = s->n;
  commit(s, &next, is_mark(target) ? T_DEATH : target, t);
  s->fresh = true;
  s->fresh_at = t;
  if (was_up && s->c->play.hp == 0) {
    s->locked = true;
    s->mark_locked = false;
    s->lock_until = t + 1500;
  }
  if (s->cfg.mark_lock_ms && ((passes < 3 && s->c->play.death[0] >= 3) || (fails < 3 && s->c->play.death[1] >= 3))) {
    s->locked = s->mark_locked = true;
    s->lock_until = t + s->cfg.mark_lock_ms;
  }
  if (target == TK_P_DAMAGE && conc && s->c->play.hp > 0) {
    s->dc = (uint16_t)(n / 2 > 10 ? n / 2 : 10);
    s->dc_at = t;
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
  note_undo(s, e->logs, &s->c->play);
  s->dc = 0;
  if (s->c->play.hp > 0 || s->mark_locked) s->locked = false;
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
      s->dc = 0;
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

static void open_dice(tk_ledger_t *s, uint32_t t)
{
  s->view = TK_VIEW_DICE;
  s->row = 0;
  s->n_roll = 0;
  s->fresh = false;
  s->dice_at = s->pools_at = t;
}

static void open_party(tk_ledger_t *s, uint32_t t)
{
  s->view = TK_VIEW_PARTY;
  s->row = 0;
  s->scroll = 0;
  s->fresh = false;
  s->party_at = s->pools_at = t;
}

void tk_ledger_home(tk_ledger_t *s)
{
  s->view = s->dm ? TK_VIEW_DM : TK_VIEW_HP;
  s->row = 0;
  s->fresh = false;
  s->dm_hold = false;
}

void tk_ledger_wake_lock(tk_ledger_t *s, uint32_t t)
{
  s->has_wake_lock = s->cfg.wake_lock_ms > 0;
  s->wake_lock_until = t + s->cfg.wake_lock_ms;
}

static void do_rest(tk_ledger_t *s, bool is_long, uint32_t t)
{
  tk_play_t next = s->c->play;
  tk_rest(&s->c->pack, &next, is_long);
  commit(s, &next, is_long ? T_LONG : T_SHORT, t);
  s->view = TK_VIEW_HP;
  s->row = 0;
  s->fresh = true;
  s->fresh_at = t;
  tk_ledger_toast(s, is_long ? "LONG REST" : "SHORT REST", t);
}

unsigned tk_ledger_rest(tk_ledger_t *s, bool is_long, uint32_t t)
{
  tk_play_t before = s->c->play;
  do_rest(s, is_long, t);
  return tk_play_same(&before, &s->c->play) ? 0 : TK_FX_CHANGED;
}

static void pool_step(tk_ledger_t *s, const tk_ev_t *g)
{
  tk_row_t rows[TK_ROWS_MAX];
  if (g->type != TK_TAP && g->type != TK_HOLD) return;
  s->pools_at = g->t;
  if (g->type == TK_HOLD && g->btn == 1) { /* hold plus: Tools */
    s->view = TK_VIEW_TOOLS;
    s->row = 0;
    s->fresh = false;
    s->tool_press = g->press_at;
    return;
  }
  tk_ledger_rows(&s->c->pack, rows);
  tk_row_t row = rows[s->row];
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

/* Initiative runs from -20 to 60; stored as value + 100, so fives snap on a positive number. */
static uint8_t ini_step(uint8_t ini, int dir, bool fives)
{
  int v = ini + dir;
  if (!ini) v = 110;
  else if (fives) v = dir > 0 ? ini / 5 * 5 + 5 : (ini + 4) / 5 * 5 - 5;
  return (uint8_t)(v < 80 ? 80 : v > 160 ? 160 : v);
}

static void tool_step(tk_ledger_t *s, const tk_ev_t *g)
{
  bool press = g->type == TK_TAP || g->type == TK_HOLD;
  if (g->press_at == s->tool_press || (!press && g->type != TK_REPEAT)) return;
  s->pools_at = g->t;
  if (s->row == TK_T_DICE) {
    if (press) open_dice(s, g->t);
  } else if (s->row == TK_T_PARTY) {
    if (press) open_party(s, g->t);
  } else if (s->row == TK_T_CONC) {
    if (!press) return;
    tk_play_t next = s->c->play;
    next.conc = g->btn ? (next.conc ? next.conc : 255) : 0;
    commit(s, &next, T_CONC, g->t);
  } else {
    if (g->type == TK_HOLD) s->hold = true;
    if (!press && !s->hold) return;
    tk_play_t next = s->c->play;
    next.ini = ini_step(next.ini, dir_of(g->btn), g->type == TK_REPEAT);
    commit(s, &next, T_INI, g->t);
  }
}

static void dice_step(tk_ledger_t *s, const tk_ev_t *g)
{
  if (g->type != TK_TAP && g->type != TK_HOLD) return;
  s->pools_at = g->t;
  if (g->btn == 0) {
    if (g->type != TK_TAP) return;
    s->die = (uint8_t)((s->die + 1) % TK_DICE_N);
    s->n_roll = 0;
  } else if (s->rnd) {
    s->n_roll = g->type == TK_HOLD ? 2 : 1;
    for (int i = 0; i < s->n_roll; i++) s->roll[i] = tk_die_roll(s->rnd, TK_DIE[s->die]);
  }
}

/* Party screen (5 rows) and DM board (4 rows) */
static void scroll_step(tk_ledger_t *s, const tk_ev_t *g, int shown)
{
  int last = s->listed > shown ? s->listed - shown : 0;
  int at = s->scroll > last ? last : s->scroll;
  s->pools_at = g->t;
  at += dir_of(g->btn);
  s->scroll = (uint8_t)(at < 0 ? 0 : at > last ? last : at);
}

static unsigned chord_tap(tk_ledger_t *s, uint32_t t)
{
  if (s->view == TK_VIEW_REST || s->view == TK_VIEW_PARTY || s->view == TK_VIEW_DICE) {
    tk_ledger_home(s);
    return 0;
  }
  if (s->view == TK_VIEW_LINK) { tk_ledger_home(s); return TK_FX_LINK_CLOSE; }
  if (s->view == TK_VIEW_DM) { open_dice(s, t); return 0; }
  if (s->view == TK_VIEW_ASK || s->view == TK_VIEW_OFF) return 0;
  if (s->view == TK_VIEW_TOOLS) {
    s->pools_at = t;
    if (++s->row >= TK_T_ROWS) tk_ledger_home(s);
    return 0;
  }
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
    if (s->row >= tk_ledger_rows(&s->c->pack, rows)) tk_ledger_home(s);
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
  if (g->chord && s->view != TK_VIEW_REST && s->view != TK_VIEW_LINK && s->view != TK_VIEW_DM &&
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
    if (!g->down && t - s->opened_at >= 6000) tk_ledger_home(s);
  }
  if (s->pend && !g->down && t - s->idle_since >= (s->target == TK_P_TEMP ? 2500u : 1200u))
    commit_pending(s, t);
  if (!g->down) {
    uint32_t idle = t - s->pools_at;
    if (((s->view == TK_VIEW_POOLS || s->view == TK_VIEW_TOOLS) && idle >= 10000) ||
        (s->view == TK_VIEW_DICE && idle >= 30000) || (s->view == TK_VIEW_PARTY && idle >= 120000))
      tk_ledger_home(s);
    s->dm_hold = false;
  } else if (s->dm_hold && s->view == TK_VIEW_DM && t - s->dm_hold_at >= 1000) {
    s->dm_hold = false;
    s->want_ask = true;
  }
  if (s->has_toast && reached(t, s->toast_until)) s->has_toast = false;
  if (s->dc && t - s->dc_at >= 5000) s->dc = 0;
}

static unsigned reduce(tk_ledger_t *s, const tk_ev_t *g)
{
  uint32_t t = g->t;
  if (g->type == TK_TICK) { tick(s, g); return 0; }
  if (g->type == TK_CANCEL) { s->hold = false; s->ring = false; s->dm_hold = false; return 0; }
  if (g->type == TK_CHORD_TAP) return chord_tap(s, t);
  if (g->type == TK_CHORD_HOLD) {
    s->ring = false;
    s->dm_hold = false;
    if (s->view == TK_VIEW_LINK || s->view == TK_VIEW_ASK || s->view == TK_VIEW_OFF) return 0;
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
    s->has_sheet = true;
    s->sheet_press = g->press_at;
    return TK_FX_SHEET;
  }
  if (g->type == TK_CHORD_LONG) { /* only on the sheet this same press opened */
    if (s->view == TK_VIEW_REST && s->has_sheet && g->press_at == s->sheet_press) {
      if (s->dm) tk_ledger_home(s);
      else open_party(s, t);
    }
    return 0;
  }
  if (g->type == TK_CHORD_OFF) return 0; /* the box's business */
  if (g->type == TK_RELEASE || g->type == TK_SQUEEZE) s->dm_hold = false;
  if (s->locked && !reached(g->press_at, s->lock_until)) return 0;
  if (g->type == TK_RELEASE) {
    s->hold = false;
    if (s->pend) s->idle_since = t;
    return 0;
  }
  bool press = g->type == TK_TAP || g->type == TK_HOLD;
  switch (s->view) {
  case TK_VIEW_REST:
    if (!s->dm && press && s->armed && reached(g->press_at, s->armed_at)) do_rest(s, g->btn != 0, t);
    break;
  case TK_VIEW_POOLS: pool_step(s, g); break;
  case TK_VIEW_TOOLS: tool_step(s, g); break;
  case TK_VIEW_DICE: dice_step(s, g); break;
  case TK_VIEW_PARTY:
    if (press) scroll_step(s, g, 5);
    break;
  case TK_VIEW_DM:
    if (g->type == TK_TAP) scroll_step(s, g, 4);
    else if (g->type == TK_HOLD && g->btn == 1) { s->dm_hold = true; s->dm_hold_at = g->press_at; }
    break;
  case TK_VIEW_HP: count(s, g); break;
  default: break;
  }
  return 0;
}

/* The waking press, and any press begun inside the wake lock, is ignored whole. */
static bool ignored(const tk_ledger_t *s, uint32_t press_at)
{
  return (s->swallow && reached(s->swallow_at, press_at)) ||
         (s->has_wake_lock && !reached(press_at, s->wake_lock_until));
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
        s->no_rest_before = t + (s->cfg.wake_lock_ms ? s->cfg.wake_lock_ms : 1000);
        tk_ledger_wake_lock(s, t);
        if (s->cfg.wake_consumes) {
          s->swallow = true;
          s->swallow_at = t;
          s->awake = true;
          s->awake_until = t + 1000;
        }
      }
    }
    if (g.chord && ignored(s, g.chord_since)) g.chord = false;
    if (s->awake && reached(t, s->awake_until)) s->awake = false;
    fx = reduce(s, &g);
    if (!g.down && !s->dim && !s->pend) {
      /* a DM box dims late, and never on USB power */
      if (s->dm) s->dim = s->view == TK_VIEW_DM && !s->usb && t - s->last_at >= 300000;
      else s->dim = (s->view == TK_VIEW_HP || s->view == TK_VIEW_PARTY) && t - s->last_at >= 20000;
    }
    if (s->dm && s->usb) s->dim = false;
  } else if (!ignored(s, ev->press_at)) {
    fx = reduce(s, ev);
  }
  if (!tk_play_same(&before, &s->c->play)) fx |= TK_FX_CHANGED;
  return fx;
}

unsigned tk_ledger_settle(tk_ledger_t *s, uint32_t t)
{
  tk_play_t before = s->c->play;
  commit_pending(s, t);
  tk_ledger_home(s);
  s->ring = false;
  return tk_play_same(&before, &s->c->play) ? 0 : TK_FX_CHANGED;
}
