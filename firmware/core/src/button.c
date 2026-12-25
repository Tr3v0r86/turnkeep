#include <string.h>
#include "tk_button.h"

enum { IDLE, GUARD, SINGLE, SQUEEZE, CHORD, LADDER };

void tk_filter_init(tk_filter_t *f, bool guard)
{
  memset(f, 0, sizeof *f);
  f->mode = guard ? GUARD : IDLE;
}

static void emit(tk_ev_t *out, int *n, tk_ev_type_t type, int btn, uint32_t at, uint32_t t, bool is_auto)
{
  tk_ev_t *e = &out[(*n)++];
  memset(e, 0, sizeof *e);
  e->type = type;
  e->btn = (uint8_t)btn;
  e->press_at = at;
  e->t = t;
  e->is_auto = is_auto;
}

static void single(tk_filter_t *f, int btn, uint32_t t)
{
  memset(f, 0, sizeof *f);
  f->mode = SINGLE;
  f->btn = (uint8_t)btn;
  f->has_at = true;
  f->at = t;
  f->next = 900;
}

static void guard(tk_filter_t *f, bool l, bool r, uint32_t t)
{
  f->mode = GUARD;
  f->has_up = !(l || r);
  f->up = t;
}

static void idle(tk_filter_t *f) { memset(f, 0, sizeof *f); }

int tk_filter_step(tk_filter_t *f, bool l, bool r, uint32_t t, tk_ev_t out[4])
{
  int n = 1;
  if (f->mode == GUARD) {
    if (l || r) f->has_up = false;
    else if (!f->has_up) { f->has_up = true; f->up = t; }
    else if (t - f->up >= TK_GUARD_MS) idle(f);
  } else if (f->mode == IDLE) {
    if (l && r) { f->mode = CHORD; f->has_at = true; f->at = t; f->has_up = false; }
    else if (l) single(f, 0, t);
    else if (r) single(f, 1, t);
  } else if (f->mode == SINGLE) {
    int p = f->btn, o = 1 - p;
    bool lv[2] = { l, r };
    if (!lv[p]) {
      emit(out, &n, f->held ? TK_RELEASE : TK_TAP, p, f->at, t, false);
      idle(f);
      if (lv[o]) single(f, o, t);
    } else if (lv[o]) {
      uint32_t dt = t - f->at;
      if (!f->held && dt <= TK_PAIR_MS) { f->mode = CHORD; f->has_up = false; }
      else if (!f->held && dt < TK_HOLD_MS) { emit(out, &n, TK_CANCEL, 2, f->at, t, false); guard(f, l, r, t); }
      else {
        if (!f->held) emit(out, &n, TK_HOLD, p, f->at, t, false);
        emit(out, &n, TK_SQUEEZE, p, f->at, t, false);
        f->mode = SQUEEZE;
        f->next = t + TK_SQUEEZE_MS;
        f->other = true;
      }
    } else {
      uint32_t age = t - f->at;
      if (!f->held && age >= TK_HOLD_MS) { f->held = true; emit(out, &n, TK_HOLD, p, f->at, t, false); }
      else if (f->held && age >= f->next) {
        emit(out, &n, TK_REPEAT, p, f->at, t, false);
        /* 900, 1300, 1700, 2100, then every 280 */
        f->next = f->next < 1700 ? f->next + 400 : (f->next == 1700 ? 2100 : f->next + 280);
      }
    }
  } else if (f->mode == SQUEEZE) {
    bool own = f->btn ? r : l, q = f->btn ? l : r;
    if (!own) { emit(out, &n, TK_RELEASE, f->btn, f->at, t, false); guard(f, l, r, t); }
    else {
      if (q && !f->other) { emit(out, &n, TK_SQUEEZE, f->btn, f->at, t, false); f->next = t + TK_SQUEEZE_MS; }
      else if (q && (int32_t)(t - f->next) >= 0) {
        emit(out, &n, TK_SQUEEZE, f->btn, f->at, t, true);
        f->next += TK_SQUEEZE_MS;
      }
      f->other = q;
    }
  } else if (f->mode == LADDER) {
    if (!(l && r)) guard(f, l, r, t);
    else if (t - f->at >= f->next) {
      if (f->next == TK_CHORD_LONG_MS) {
        emit(out, &n, TK_CHORD_LONG, 2, f->at, t, false);
        f->next = TK_CHORD_OFF_MS;
      } else {
        emit(out, &n, TK_CHORD_OFF, 2, f->at, t, false);
        guard(f, l, r, t);
      }
    }
  } else {
    bool both = l && r, none = !l && !r;
    if (!f->has_up && both) {
      if (t - f->at >= TK_CHORD_HOLD_MS) {
        emit(out, &n, TK_CHORD_HOLD, 2, f->at, t, false);
        f->mode = LADDER;
        f->next = TK_CHORD_LONG_MS;
      }
    } else {
      if (!f->has_up) { f->has_up = true; f->up = t; }
      if (f->up - f->at > TK_CHORD_TAP_MS) { emit(out, &n, TK_CANCEL, 2, f->at, t, false); guard(f, l, r, t); }
      else if (none) { emit(out, &n, TK_CHORD_TAP, 2, f->at, t, false); guard(f, l, r, t); }
    }
  }
  tk_ev_t *k = &out[0];
  memset(k, 0, sizeof *k);
  k->type = TK_TICK;
  k->btn = 2;
  k->down = l || r;
  k->t = t;
  k->press_at = f->has_at ? f->at : t;
  k->chord = f->mode == CHORD && !f->has_up;
  k->chord_since = k->chord ? f->at : 0;
  return n;
}

void tk_answer_init(tk_answer_t *a, uint32_t t)
{
  memset(a, 0, sizeof *a);
  a->shown = t;
}

int tk_answer_step(tk_answer_t *a, bool l, bool r, uint32_t t)
{
  if (!l && !r) {
    /* A released press that began 500 ms or more after the prompt, with minus in it, declines. */
    int result = (a->down && a->armed && a->l) ? -1 : 0;
    a->down = false;
    a->was_up = true;
    return result;
  }
  if (!a->down) {
    a->down = true;
    a->down_at = t;
    a->l = a->r = false;
    a->armed = a->was_up && t - a->shown >= 500;
  }
  a->l = a->l || l;
  a->r = a->r || r;
  if (a->armed && !a->l && t - a->down_at >= 1000) {
    a->armed = false;
    return 1;
  }
  return 0;
}
