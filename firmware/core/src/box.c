#include <string.h>
#include "tk_box.h"

static void load_ledger(tk_box_t *b)
{
  tk_cfg_t cfg = b->cfg;
  cfg.start_dim = false;
  tk_ledger_load(&b->ledger, &b->ch, &cfg, b->t);
}

/* ---- transfer callbacks ---- */
static const tk_char_t *op_active(void *ctx)
{
  tk_box_t *b = ctx;
  return b->have ? &b->ch : NULL;
}

static bool save(tk_box_t *b)
{
  uint32_t seq = b->ch.play.seq;
  b->ch.play.seq = b->store.seq_high + 1;
  if (tk_store_save_play(&b->store, &b->ch)) return true;
  b->ch.play.seq = seq;
  return false;
}

static void settle(tk_box_t *b)
{
  b->back_play = b->ch.play;
  b->back_hist = b->ledger.hist;
  if (tk_ledger_settle(&b->ledger, b->t) && !save(b)) {
    b->ch.play = b->back_play;
    b->ledger.hist = b->back_hist;
    tk_ledger_toast(&b->ledger, "NOT SAVED", b->t);
  }
}

/* A pending number raises seq, so it is committed before a push is checked against seq. */
static void op_settle(void *ctx)
{
  tk_box_t *b = ctx;
  if (b->have && b->ledger.pend) settle(b);
}

static void op_receiving(void *ctx)
{
  tk_box_t *b = ctx;
  b->received = true; /* it may also end before the next poll */
  b->relink = true;
  b->active_at = b->t;
  b->ledger.dim = false;
  b->ledger.last_at = b->t;
  if (b->have) settle(b);
}

static bool op_activate(void *ctx, tk_char_t *c, int mode)
{
  tk_box_t *b = ctx;
  c->play.seq = b->store.seq_high + 1;
  bool ok = mode == TK_ACT_PLAY  ? tk_store_save_play(&b->store, c)
            : mode == TK_ACT_SWAP ? tk_store_swap(&b->store, c)
                                  : tk_store_activate(&b->store, c);
  if (!ok) return false;
  b->ch = *c;
  b->have = true;
  load_ledger(b);
  return true;
}

static bool op_peek(void *ctx, tk_char_t *out)
{
  tk_box_t *b = ctx;
  return tk_store_peek_other(&b->store, out);
}

static void op_ended(void *ctx, tk_err_t e)
{
  tk_box_t *b = ctx;
  (void)e;
  tk_ledger_toast(&b->ledger, "PUSH FAILED", b->t);
}

void tk_box_init(tk_box_t *b, const tk_kv_t *kv, uint16_t (*rnd)(void), const tk_cfg_t *cfg, uint32_t t)
{
  memset(b, 0, sizeof *b);
  b->cfg = *cfg;
  b->t = b->active_at = t;
  memcpy(b->name, "0000", 5);
  unsigned flags = tk_store_boot(&b->store, kv, rnd, &b->ch);
  b->have = (flags & TK_BOOT_HAVE) != 0;
  tk_ledger_load(&b->ledger, &b->ch, cfg, t);
  tk_filter_init(&b->filter, cfg->guard_boot);
  tk_xfer_ops_t ops = { b, op_active, op_settle, op_receiving, op_activate, op_peek, op_ended };
  tk_xfer_init(&b->xfer, &ops, b->store.epoch);
  b->xfer.now = t;
  if (flags & TK_BOOT_PLAY_RESET) tk_ledger_toast(&b->ledger, "PLAY RESET", t);
  if (!b->have) tk_xfer_window(&b->xfer, 60000, t);
}

void tk_box_set_name(tk_box_t *b, const char *four)
{
  tk_put_str(b->name, b->name + sizeof b->name, four);
}

void tk_box_storage_fault(tk_box_t *b) { b->storage_bad = true; }

/* The LINK screen lives only while the window does, and returns after a push that did not succeed (4.1). */
static void sync_link(tk_box_t *b)
{
  int phase = tk_xfer_phase(&b->xfer);
  if (b->relink && phase != TK_PHASE_RECEIVING && phase != TK_PHASE_PROMPT) {
    b->relink = false;
    if (b->have && b->xfer.open && !b->xfer.succeeded) b->ledger.view = TK_VIEW_LINK;
  }
  if (b->have && b->ledger.view == TK_VIEW_LINK && !b->xfer.open) b->ledger.view = TK_VIEW_HP;
}

static void ledger_event(tk_box_t *b, const tk_ev_t *ev)
{
  b->back_play = b->ch.play;
  b->back_hist = b->ledger.hist;
  unsigned fx = tk_ledger_event(&b->ledger, ev);
  if ((fx & TK_FX_CHANGED) && !save(b)) {
    b->ch.play = b->back_play;
    b->ledger.hist = b->back_hist;
    b->ledger.fresh = false;
    tk_ledger_toast(&b->ledger, "NOT SAVED", ev->t);
  }
  if (fx & TK_FX_LINK_OPEN) tk_xfer_window(&b->xfer, 60000, ev->t);
  if (fx & TK_FX_LINK_CLOSE) tk_xfer_window(&b->xfer, 0, ev->t);
}

void tk_box_poll(tk_box_t *b, bool l, bool r, uint32_t t)
{
  b->t = t;
  tk_xfer_tick(&b->xfer, t);
  sync_link(b);
  bool pressed = (l || r) && !b->was_down;
  b->was_down = l || r;
  if (l || r) b->active_at = t;
  int phase = tk_xfer_phase(&b->xfer);
  if (phase == TK_PHASE_PROMPT) {
    b->received = false; /* the filter restarts when the prompt ends */
    /* a prompt may be replaced between two polls: the new one starts its own timer */
    if (!b->answering || b->answer_at != b->xfer.x.prompt_at || b->answer_txn != b->xfer.x.txn) {
      b->answering = true;
      b->answer_at = b->xfer.x.prompt_at;
      b->answer_txn = b->xfer.x.txn;
      tk_answer_init(&b->answer, b->answer_at);
    }
    b->ledger.dim = false;
    b->ledger.last_at = b->active_at = t;
    int a = tk_answer_step(&b->answer, l, r, t);
    if (a) tk_xfer_answer(&b->xfer, a > 0, t);
    if (tk_xfer_phase(&b->xfer) != TK_PHASE_PROMPT) {
      b->answering = false;
      tk_filter_init(&b->filter, true);
    }
    return;
  }
  if (b->answering) { /* the prompt went away on its own */
    b->answering = false;
    tk_filter_init(&b->filter, true);
  }
  /* a press made during a transfer must not act on the sheet afterwards */
  if (phase == TK_PHASE_RECEIVING) b->received = true;
  else if (b->received) {
    b->received = false;
    tk_filter_init(&b->filter, true);
  }
  tk_ev_t ev[4];
  int n = tk_filter_step(&b->filter, l, r, t, ev);
  if (phase == TK_PHASE_RECEIVING) {
    b->ledger.dim = false;
    b->ledger.last_at = b->active_at = t;
    for (int i = 1; i < n; i++)
      if (ev[i].type == TK_CHORD_HOLD) tk_xfer_cancel(&b->xfer, t);
    sync_link(b);
    return;
  }
  if (!b->have) {
    if (b->ledger.has_toast && (int32_t)(t - b->ledger.toast_until) >= 0) b->ledger.has_toast = false;
    if (pressed && !b->xfer.open) {
      tk_xfer_window(&b->xfer, 60000, t);
      tk_filter_init(&b->filter, true); /* that press only opens */
      return;
    }
    for (int i = 1; i < n; i++)
      if (ev[i].type == TK_CHORD_TAP) tk_xfer_window(&b->xfer, 0, t);
    return;
  }
  for (int i = 0; i < n; i++) ledger_event(b, &ev[i]);
  sync_link(b);
}

unsigned tk_box_want(const tk_box_t *b)
{
  unsigned w = 0;
  const tk_xfer_t *x = &b->xfer;
  if (x->open && !x->up[TK_BLE] && x->linked < 0) w |= TK_W_ADVERTISE;
  if (x->drop && x->up[TK_BLE]) w |= TK_W_DISCONNECT;
  if (b->have ? b->ledger.dim : (!x->open && b->t - b->active_at >= 20000)) w |= TK_W_DIM;
  if (x->linked < 0 && !x->open && tk_xfer_phase(x) == TK_PHASE_IDLE && !(b->have && b->ledger.pend) &&
      b->t - b->active_at >= TK_SLEEP_MS)
    w |= TK_W_SLEEP;
  return w;
}

void tk_box_connect(tk_box_t *b, uint8_t carrier, uint16_t frame_max, uint32_t t)
{
  b->t = b->active_at = t;
  tk_xfer_connect(&b->xfer, carrier, frame_max, t);
}

void tk_box_disconnect(tk_box_t *b, uint8_t carrier, uint32_t t)
{
  b->t = b->active_at = t;
  tk_xfer_disconnect(&b->xfer, carrier, t);
  sync_link(b);
}

void tk_box_rx(tk_box_t *b, uint8_t carrier, const uint8_t *f, size_t n, uint32_t t)
{
  b->t = b->active_at = t;
  tk_xfer_rx(&b->xfer, carrier, f, n, t);
  sync_link(b);
}

void tk_box_window(tk_box_t *b, uint32_t ms, uint32_t t)
{
  b->t = t;
  tk_xfer_window(&b->xfer, ms, t);
  sync_link(b);
}

void tk_box_answer(tk_box_t *b, bool accept, uint32_t t)
{
  b->t = b->active_at = t;
  tk_xfer_answer(&b->xfer, accept, t);
  sync_link(b);
}

size_t tk_box_tx(tk_box_t *b, uint8_t out[244], uint8_t *carrier) { return tk_xfer_tx(&b->xfer, out, carrier); }
void tk_box_tx_pop(tk_box_t *b) { tk_xfer_tx_pop(&b->xfer); }
