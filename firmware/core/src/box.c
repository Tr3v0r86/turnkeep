#include <string.h>
#include "tk_box.h"

/* Role, die and the random source outlive a reload of the ledger. */
static void ledger_extras(tk_box_t *b, uint8_t die)
{
  b->ledger.dm = b->role == 1;
  b->ledger.usb = b->on_usb;
  b->ledger.rnd = b->rnd;
  b->ledger.die = die;
  if (b->ledger.dm) b->ledger.view = TK_VIEW_DM;
}

static void load_ledger(tk_box_t *b)
{
  tk_cfg_t cfg = b->cfg;
  uint8_t die = b->ledger.die;
  cfg.start_dim = false;
  tk_ledger_load(&b->ledger, &b->ch, &cfg, b->t);
  ledger_extras(b, die);
}

static bool is_dm(const tk_box_t *b) { return b->role == 1; }

/* A player box with a character and a code tells the party. A DM box never says it is leaving. */
static bool announces(const tk_box_t *b)
{
  const tk_party_t *p = &b->party;
  return p->on && p->have_key && p->counted && !p->failed && b->have && !is_dm(b);
}

/* ---- session log ---- */
static void log_flush(tk_box_t *b)
{
  if (!b->log_dirty) return;
  b->log_dirty = false; /* a failed write is ignored */
  size_t n = tk_log_encode(&b->log, b->store.buf);
  tk_store_put(&b->store, "log", b->store.buf, n);
}

static void log_note(tk_box_t *b)
{
  if (!b->ledger.note.kind) return;
  tk_log_add(&b->log, &b->ledger.note);
  b->ledger.note.kind = 0;
  b->log_dirty = true;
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

/* The play state changed: save it, then log it; or put everything back. */
static void keep(tk_box_t *b, unsigned fx, uint32_t t)
{
  if ((fx & TK_FX_CHANGED) && !save(b)) {
    b->ch.play = b->back_play;
    b->ledger.hist = b->back_hist;
    b->ledger.fresh = false;
    b->ledger.note.kind = 0;
    b->ledger.dc = 0;
    tk_ledger_toast(&b->ledger, "NOT SAVED", t);
  }
  log_note(b);
}

static void remember(tk_box_t *b)
{
  b->back_play = b->ch.play;
  b->back_hist = b->ledger.hist;
}

static void settle(tk_box_t *b)
{
  remember(b);
  keep(b, tk_ledger_settle(&b->ledger, b->t), b->t);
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
  bool same = b->have && !memcmp(b->ch.pack.cid, c->pack.cid, 8);
  b->ch = *c;
  b->have = true;
  load_ledger(b);
  if (!same) { /* a different character empties the log; a first one just names it */
    tk_log_cid(&b->log, b->ch.pack.cid);
    b->log_dirty = true;
  } else if (mode == TK_ACT_NEW) {
    tk_log_ev_t e = { TK_LOG_SHEET, 0, 0, b->ch.play.hp, b->ch.play.temp };
    tk_log_add(&b->log, &e);
    b->log_dirty = true;
  }
  if (!tk_xfer_art_open(&b->xfer)) tk_art_load(&b->art, b->ch.pack.cid);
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

static uint8_t *op_art_buffer(void *ctx, size_t *cap)
{
  tk_box_t *b = ctx;
  b->art.filling = true;
  *cap = TK_ART_LEN;
  return b->art.buf;
}

static tk_err_t op_art_commit(void *ctx, size_t n, uint32_t crc, bool *unchanged)
{
  tk_box_t *b = ctx;
  return tk_art_commit(&b->art, b->ch.pack.cid, n, crc, unchanged);
}

static size_t op_log_read(void *ctx, uint8_t *out, size_t cap)
{
  tk_box_t *b = ctx;
  log_flush(b);
  return cap >= TK_LOG_CAP ? tk_log_encode(&b->log, out) : 0;
}

static void op_setup_get(void *ctx, uint8_t *features, uint8_t *role, uint32_t *art_crc, uint32_t *log_next)
{
  tk_box_t *b = ctx;
  /* a buffer holding a half sent picture says nothing about the stored one */
  if (b->art.filling && !tk_xfer_art_open(&b->xfer) && b->have) tk_art_load(&b->art, b->ch.pack.cid);
  *features = (uint8_t)((b->art.buf ? 1 : 0) | 2 | 4);
  *role = b->role;
  *art_crc = b->have ? b->art.crc : 0;
  *log_next = b->log.next;
}

static bool op_set_role(void *ctx, uint8_t role)
{
  tk_box_t *b = ctx;
  if (role != b->role) {
    uint8_t v[5] = { role };
    if (!tk_store_put(&b->store, "rol", v, 1)) return false;
    b->role = role;
    b->ledger.dm = role == 1;
    b->ledger.scroll = 0;
    if (b->ledger.view != TK_VIEW_LINK) tk_ledger_home(&b->ledger);
    b->party.asking = false;
    b->party.close_left = 0;
  }
  tk_ledger_toast(&b->ledger, role ? "DM BOX" : "PLAYER BOX", b->t);
  return true;
}

/* Raise the stored boot counter before the first beacon (PARTY-LINK 5.2). */
static void count_boot(tk_box_t *b, bool fresh_code)
{
  tk_party_t *p = &b->party;
  uint8_t v[8];
  if (!p->on || !p->have_key || p->counted) return;
  int n = tk_store_get(&b->store, "pbc", v, sizeof v);
  uint32_t boot = 0;
  if (n == 4) boot = v[0] | ((uint32_t)v[1] << 8) | ((uint32_t)v[2] << 16) | ((uint32_t)v[3] << 24);
  else if (n != -1 || !fresh_code) { /* a lost counter: a new epoch keeps the nonces apart */
    bool stored = tk_store_new_epoch(&b->store, b->rnd);
    b->xfer.epoch = b->store.epoch;
    if (!stored) { /* leave the counter lost, so the next boot tries again */
      p->failed = true;
      return;
    }
  }
  boot++;
  for (int i = 0; i < 4; i++) v[i] = (uint8_t)(boot >> (8 * i));
  if (tk_store_put(&b->store, "pbc", v, 4)) {
    p->boot = boot;
    p->counted = true;
    p->failed = false;
  } else p->failed = true;
}

static bool op_party(void *ctx, uint8_t op, const uint8_t *key, uint8_t *state, uint16_t *tag)
{
  tk_box_t *b = ctx;
  tk_party_t *p = &b->party;
  if (op == 1 && !(p->have_key && !memcmp(p->key, key, 16))) {
    uint8_t v[20];
    memcpy(v, key, 16);
    if (!tk_store_put(&b->store, "pty", v, 16)) return false;
    memcpy(p->key, key, 16);
    p->have_key = true;
  } else if (op == 2 && p->have_key) {
    if (!b->store.kv.erase(b->store.kv.ctx, "pty")) return false;
    p->have_key = false;
    memset(p->key, 0, 16);
  }
  if (op) {
    if (!p->failed) count_boot(b, true);
    tk_party_forget(p);
    tk_ledger_toast(&b->ledger, p->have_key ? "PARTY SET" : "PARTY OFF", b->t);
  }
  *state = p->have_key;
  *tag = p->have_key ? tk_party_tag(p->key) : 0;
  return true;
}

/* ---- start ---- */
void tk_box_init(tk_box_t *b, const tk_kv_t *kv, uint16_t (*rnd)(void), const tk_cfg_t *cfg, uint32_t t)
{
  uint8_t v[24];
  memset(b, 0, sizeof *b);
  b->cfg = *cfg;
  b->rnd = rnd;
  b->batt = -1;
  b->t = b->active_at = t;
  memcpy(b->name, "0000", 5);
  unsigned flags = tk_store_boot(&b->store, kv, rnd, &b->ch);
  b->have = (flags & TK_BOOT_HAVE) != 0;
  if (tk_store_get(&b->store, "rol", v, sizeof v) == 1 && v[0] == 1) b->role = 1;
  if (tk_store_get(&b->store, "pty", v, sizeof v) == 16) {
    memcpy(b->party.key, v, 16);
    b->party.have_key = true;
  }
  int n = tk_store_get(&b->store, "log", b->store.buf, sizeof b->store.buf);
  if (n > 0) tk_log_decode(&b->log, b->store.buf, (size_t)n);
  if (b->have) tk_log_cid(&b->log, b->ch.pack.cid);
  tk_ledger_load(&b->ledger, &b->ch, cfg, t);
  ledger_extras(b, 0);
  tk_ledger_wake_lock(&b->ledger, t); /* a wake from sleep starts a box */
  tk_filter_init(&b->filter, cfg->guard_boot);
  tk_xfer_ops_t ops = { b, op_active, op_settle, op_receiving, op_activate, op_peek, op_ended,
                        NULL, NULL, op_log_read, op_setup_get, op_set_role, op_party };
  tk_xfer_init(&b->xfer, &ops, b->store.epoch);
  b->xfer.now = t;
  if (flags & TK_BOOT_PLAY_RESET) tk_ledger_toast(&b->ledger, "PLAY RESET", t);
  if (!b->have && !is_dm(b)) tk_xfer_window(&b->xfer, 60000, t);
  b->was_open = b->xfer.open;
}

void tk_box_set_name(tk_box_t *b, const char *four)
{
  tk_put_str(b->name, b->name + sizeof b->name, four);
}

void tk_box_storage_fault(tk_box_t *b) { b->storage_bad = true; }

void tk_box_party_init(tk_box_t *b, const uint8_t id[3], const tk_aead_t *aead)
{
  memcpy(b->party.id, id, 3);
  b->party.aead = *aead;
  b->party.on = true;
  count_boot(b, false);
}

void tk_box_art_init(tk_box_t *b, const tk_flash_t *io, uint8_t *buf, size_t cap)
{
  if (!tk_art_init(&b->art, io, buf, cap)) return;
  b->xfer.ops.art_buffer = op_art_buffer;
  b->xfer.ops.art_commit = op_art_commit;
  if (b->have) tk_art_load(&b->art, b->ch.pack.cid);
}

void tk_box_set_power(tk_box_t *b, int percent, bool on_usb)
{
  b->batt = percent > 100 ? 100 : percent;
  /* A DM box counts its idle time from the end of external power, not from the last press. */
  if (is_dm(b) && (on_usb || b->on_usb)) b->active_at = b->ledger.last_at = b->t;
  b->on_usb = on_usb;
  b->ledger.usb = on_usb;
}

/* ---- party ---- */
static void beacon_body(const tk_box_t *b, uint8_t flags, uint8_t body[TK_BEACON_BODY])
{
  if (is_dm(b)) {
    tk_party_body(body, (uint8_t)(flags | TK_B_DM | (b->party.asking ? TK_B_ASK : 0)), 0, 1, 1, 0,
                  (const uint8_t *)"DM", 2);
    return;
  }
  const tk_play_t *s = &b->ch.play; /* committed values only, never a pending number */
  char text[48];
  uint8_t name[20];
  size_t n = 0;
  if (!s->hp) flags |= TK_B_DOWN;
  if (!s->hp && s->death[1] >= 3) flags |= TK_B_DEAD;
  if (!s->hp && s->death[0] >= 3) flags |= TK_B_STABLE;
  tk_text(b->ch.bytes, b->ch.pack.name, text, sizeof text);
  for (const uint8_t *p = (const uint8_t *)text; *p && n < sizeof name; p++)
    if (*p != 0xC2) name[n++] = *p;
  tk_party_body(body, flags, s->ini, s->hp, b->ch.pack.hp_max, s->temp, name, n);
}

size_t tk_box_party_tx(tk_box_t *b, uint8_t out[TK_BEACON_LEN])
{
  tk_party_t *p = &b->party;
  uint8_t body[TK_BEACON_BODY];
  uint32_t t = b->t;
  if (p->leave_due) { /* goes out even as the window opens or the box stops */
    p->leave_due = false;
    beacon_body(b, TK_B_LEAVING, body);
    return tk_party_next(p, b->store.epoch, body, true, t, out);
  }
  if (!p->on || !p->have_key || !p->counted || p->failed || b->off || b->slept || b->xfer.open ||
      b->xfer.up[TK_BLE])
    return 0;
  bool force = false;
  if (is_dm(b)) {
    if (!p->asking) { /* three closing beacons, then silence */
      if (!p->close_left) return 0;
      static const uint16_t at[3] = { 400, 150, 0 };
      if (t - p->close_at < at[p->close_left - 1]) return 0;
      p->close_left--;
      force = true;
    }
  } else if (!b->have) return 0;
  beacon_body(b, 0, body);
  return tk_party_next(p, b->store.epoch, body, force, t, out);
}

/* The radio listens on the party screen, its question, and all the time on a DM box. */
static bool listens(const tk_box_t *b)
{
  const tk_party_t *p = &b->party;
  if (!p->on || !p->have_key || p->failed || b->off || b->xfer.open || b->xfer.up[TK_BLE]) return false;
  if (is_dm(b)) return true;
  return b->have && (b->ledger.view == TK_VIEW_PARTY || b->ledger.view == TK_VIEW_ASK);
}

static void count_listed(tk_box_t *b)
{
  uint8_t order[TK_ROSTER_MAX];
  b->ledger.listed = (uint8_t)tk_party_list(&b->party, order);
}

void tk_box_party_rx(tk_box_t *b, const uint8_t *f, size_t n, uint32_t t)
{
  if (!listens(b)) return;
  if (tk_party_rx(&b->party, f, n, t)) count_listed(b);
}

void tk_box_ask(tk_box_t *b, uint32_t t)
{
  b->t = t;
  b->ledger.view = TK_VIEW_ASK;
  b->ledger.dim = false;
  b->ledger.ring = false;
  b->ledger.last_at = t;
  b->party.req_shown = true;
  b->ask_at = t;
  tk_answer_init(&b->answer, t);
}

/* ---- what follows from any change ---- */
static uint32_t sleep_after(const tk_box_t *b)
{
  if (is_dm(b)) return TK_DM_SLEEP_MS;
  return b->party.have_key ? TK_SLEEP_PARTY_MS : TK_SLEEP_MS;
}

static bool idle_out(const tk_box_t *b)
{
  const tk_xfer_t *x = &b->xfer;
  return x->linked < 0 && !x->open && tk_xfer_phase(x) == TK_PHASE_IDLE && !(b->have && b->ledger.pend) &&
         !(is_dm(b) && b->on_usb) && b->t - b->active_at >= sleep_after(b);
}

/* The LINK screen lives only while the window does, and returns after a push that did not succeed (4.1). */
static void sync_link(tk_box_t *b)
{
  int phase = tk_xfer_phase(&b->xfer);
  bool home = b->have || is_dm(b);
  if (b->relink && phase != TK_PHASE_RECEIVING && phase != TK_PHASE_PROMPT) {
    b->relink = false;
    if (home && b->xfer.open && !b->xfer.succeeded) b->ledger.view = TK_VIEW_LINK;
  }
  if (home && b->ledger.view == TK_VIEW_LINK && !b->xfer.open) tk_ledger_home(&b->ledger);
  if (b->xfer.open && !b->was_open) {
    if (announces(b)) b->party.leave_due = true;
    log_flush(b);
  }
  b->was_open = b->xfer.open;
  if (b->art.filling && !tk_xfer_art_open(&b->xfer) && b->have) tk_art_load(&b->art, b->ch.pack.cid);
}

static void upkeep(tk_box_t *b)
{
  bool dim = b->ledger.dim;
  if (dim && !b->was_dim) log_flush(b);
  b->was_dim = dim;
  if (!idle_out(b)) b->slept = false;
  else if (!b->slept) {
    b->slept = true;
    if (announces(b)) b->party.leave_due = true;
    log_flush(b);
  }
}

/* ---- off ---- */
static void power_off(tk_box_t *b)
{
  b->off = true;
  b->off_released = b->off_up = false;
  b->hold = TK_HOLD_NONE;
  b->ledger.view = TK_VIEW_OFF;
  b->ledger.row = 0;
  b->ledger.ring = b->ledger.awake = b->ledger.dim = false;
  log_flush(b);
  if (b->xfer.open) tk_xfer_window(&b->xfer, 0, b->t); /* the leaving beacon went out when it opened */
  else if (announces(b)) b->party.leave_due = true;
  b->was_open = false;
  b->party.asking = false;
  b->party.close_left = 0;
}

/* The box sleeps only once both buttons have been up for 100 ms. */
static void off_poll(tk_box_t *b, bool l, bool r, uint32_t t)
{
  if (l || r) b->off_up = false;
  else if (!b->off_up) { b->off_up = true; b->off_up_at = t; }
  else if (t - b->off_up_at >= 100) b->off_released = true;
}

/* ---- poll ---- */
static void ledger_event(tk_box_t *b, const tk_ev_t *ev)
{
  if (ev->type == TK_CHORD_OFF) {
    if (b->hold == TK_HOLD_SHEET || b->hold == TK_HOLD_SPARE) power_off(b);
    return;
  }
  if (ev->type == TK_CHORD_LONG && b->hold != TK_HOLD_SHEET) return;
  remember(b);
  unsigned fx = tk_ledger_event(&b->ledger, ev);
  keep(b, fx, ev->t);
  if (ev->type == TK_CHORD_HOLD) {
    b->hold = fx & TK_FX_SHEET ? TK_HOLD_SHEET : fx & TK_FX_LINK_OPEN ? TK_HOLD_USED : TK_HOLD_SPARE;
    b->hold_at = ev->press_at;
  }
  if (fx & TK_FX_LINK_OPEN) tk_xfer_window(&b->xfer, 60000, ev->t);
  if (fx & TK_FX_LINK_CLOSE) tk_xfer_window(&b->xfer, 0, ev->t);
}

/* The DM's question reads the buttons itself, like the prompt. */
static void ask_poll(tk_box_t *b, bool l, bool r, uint32_t t)
{
  int a = tk_answer_step(&b->answer, l, r, t);
  if (!a && t - b->ask_at >= TK_REST_ASK_MS) a = -1;
  b->ledger.last_at = t;
  if (b->ledger.has_toast && (int32_t)(t - b->ledger.toast_until) >= 0) b->ledger.has_toast = false;
  if (!a) return;
  if (a > 0) {
    remember(b);
    keep(b, tk_ledger_rest(&b->ledger, true, t), t);
  } else {
    b->ledger.view = TK_VIEW_PARTY;
    b->ledger.pools_at = t;
  }
  tk_filter_init(&b->filter, true);
}

/* A request running on a DM box, and the DM's rest question on a player box. */
static void party_time(tk_box_t *b, uint32_t t)
{
  tk_party_t *p = &b->party;
  tk_party_prune(p, t);
  count_listed(b);
  if (p->asking && t - p->ask_at >= TK_DM_ASK_MS) {
    p->asking = false;
    p->close_left = 3;
    p->close_at = t;
  }
}

static void poll(tk_box_t *b, bool l, bool r, uint32_t t)
{
  bool pressed = (l || r) && !b->was_down;
  b->was_down = l || r;
  if (l || r) b->active_at = t;
  if (!(l && r)) b->hold = TK_HOLD_NONE;
  int phase = tk_xfer_phase(&b->xfer);
  /* a transfer, prompt or question that appears during a hold ends its path to off */
  if (phase != TK_PHASE_IDLE && b->hold != TK_HOLD_NONE) b->hold = TK_HOLD_USED;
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
  if (b->ledger.view == TK_VIEW_ASK && phase != TK_PHASE_RECEIVING) {
    ask_poll(b, l, r, t);
    return;
  }
  tk_ev_t ev[4];
  int n = tk_filter_step(&b->filter, l, r, t, ev);
  if (phase == TK_PHASE_RECEIVING) {
    b->ledger.dim = false;
    b->ledger.last_at = b->active_at = t;
    for (int i = 1; i < n; i++)
      if (ev[i].type == TK_CHORD_HOLD) {
        b->hold = TK_HOLD_USED;
        tk_xfer_cancel(&b->xfer, t);
      }
    return;
  }
  if (!b->have && !is_dm(b)) {
    if (b->ledger.has_toast && (int32_t)(t - b->ledger.toast_until) >= 0) b->ledger.has_toast = false;
    if (pressed && !b->xfer.open) {
      tk_xfer_window(&b->xfer, 60000, t);
      tk_filter_init(&b->filter, true); /* that press only opens */
      return;
    }
    for (int i = 1; i < n; i++) {
      if (ev[i].type == TK_CHORD_TAP) tk_xfer_window(&b->xfer, 0, t);
      else if (ev[i].type == TK_CHORD_HOLD) { b->hold = TK_HOLD_SPARE; b->hold_at = ev[i].press_at; }
      else if (ev[i].type == TK_CHORD_OFF && b->hold == TK_HOLD_SPARE) power_off(b);
    }
    return;
  }
  for (int i = 0; i < n && !b->off; i++) ledger_event(b, &ev[i]);
  if (b->ledger.want_ask) {
    b->ledger.want_ask = false;
    if (!b->party.asking && b->party.have_key) {
      b->party.asking = true;
      b->party.ask_at = t;
      b->party.close_left = 0;
    }
  }
  if (!is_dm(b) && b->party.req && !b->party.req_shown && b->ledger.view == TK_VIEW_PARTY && b->hold == TK_HOLD_NONE)
    tk_box_ask(b, t);
}

void tk_box_poll(tk_box_t *b, bool l, bool r, uint32_t t)
{
  b->t = t;
  tk_xfer_tick(&b->xfer, t);
  if (b->off) {
    off_poll(b, l, r, t);
    return;
  }
  sync_link(b);
  party_time(b, t);
  poll(b, l, r, t);
  if (b->off) return;
  sync_link(b);
  upkeep(b);
}

unsigned tk_box_want(const tk_box_t *b)
{
  unsigned w = 0;
  const tk_xfer_t *x = &b->xfer;
  if (x->drop && x->up[TK_BLE]) w |= TK_W_DISCONNECT;
  if (b->party.leave_due) w |= TK_W_PARTY;
  if (b->off) return w | (b->off_released && !b->party.leave_due ? TK_W_SLEEP : 0u);
  if (x->open && !x->up[TK_BLE] && x->linked < 0) w |= TK_W_ADVERTISE;
  if (b->have || is_dm(b) ? b->ledger.dim : (!x->open && b->t - b->active_at >= 20000)) w |= TK_W_DIM;
  if (idle_out(b) && !b->party.leave_due) w |= TK_W_SLEEP;
  const tk_party_t *p = &b->party;
  if (p->on && p->have_key && !p->failed && !x->open && !x->up[TK_BLE] && !b->slept && (b->have || is_dm(b)))
    w |= TK_W_PARTY;
  if (listens(b)) w |= TK_W_PARTY_RX;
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
