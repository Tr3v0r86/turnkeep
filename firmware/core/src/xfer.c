/* Port of v2/contract/tools/device.mjs, plus the timers and cases it leaves out. */
#include <string.h>
#include "tk_rules.h"
#include "tk_wire.h"
#include "tk_xfer.h"

enum {
  HELLO = 0x01, HELLO_ACK = 0x81, BEGIN = 0x02, BEGIN_ACK = 0x82, DATA = 0x03, ACK = 0x83, COMMIT = 0x04,
  COMMIT_ACK = 0x84, ABORT = 0x05, ABORT_ACK = 0x85, STAT = 0x06, STAT_ACK = 0x86, GET = 0x07, ROLLBACK = 0x08,
  ROLLBACK_ACK = 0x88, BYE = 0x09, PROMPT = 0x8A, ERRF = 0x7F, PARTY = 0x0B, PARTY_ACK = 0x8B, SETUP = 0x0C,
  SETUP_ACK = 0x8C
};
enum { D_NONE, D_IN, D_OUT, D_ROLLBACK };
#define ACK_EVERY 8

/* What BEGIN accepts for an object, 0: not supported. */
static uint16_t cap_of(const tk_xfer_t *x, uint8_t object)
{
  switch (object) {
  case 1: return TK_PACK_CAP;
  case 2: return TK_PLAY_CAP;
  case 3: return TK_BUNDLE_CAP;
  case 4: return x->ops.art_buffer && x->ops.art_commit ? TK_ART_LEN : 0;
  default: return 0;
  }
}
static uint8_t flags_of(uint8_t object) { return object == 1 ? 1 : object == 4 ? 0 : 2; }

/* Shortest legal frame per type, 0 for an unknown type. */
static int min_len(uint8_t type)
{
  switch (type) {
  case HELLO: return 4;       case HELLO_ACK: return 16;  case BEGIN: return 18;
  case BEGIN_ACK: return 5;   case DATA: return 5;        case ACK: return 5;
  case COMMIT: return 2;      case COMMIT_ACK: return 11; case ABORT: return 4;
  case ABORT_ACK: return 2;   case STAT: return 2;        case STAT_ACK: return 19;
  case GET: return 3;         case ROLLBACK: return 2;    case ROLLBACK_ACK: return 10;
  case BYE: return 2;         case PROMPT: return 4;      case ERRF: return 4;
  case PARTY: return 19;      case PARTY_ACK: return 5;
  case SETUP: return 4;       case SETUP_ACK: return 12;
  default: return 0;
  }
}

static uint16_t rd16(const uint8_t *p) { return (uint16_t)(p[0] | (p[1] << 8)); }
static uint32_t rd32(const uint8_t *p) { return rd16(p) | ((uint32_t)rd16(p + 2) << 16); }
static void wr16(uint8_t *p, uint16_t v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); }
static void wr32(uint8_t *p, uint32_t v) { wr16(p, (uint16_t)v); wr16(p + 2, (uint16_t)(v >> 16)); }

/* ---- output ---- */
static void send(tk_xfer_t *x, uint8_t carrier, const uint8_t *f, uint8_t n)
{
  if (x->count >= 8) return; /* a host that floods loses replies */
  int at = (x->head + x->count++) % 8;
  x->ring[at].carrier = carrier;
  x->ring[at].len = n;
  memcpy(x->ring[at].b, f, n);
}

static uint8_t session(const tk_xfer_t *x) { return (uint8_t)(x->linked < 0 ? 0 : x->linked); }

static void send_error_on(tk_xfer_t *x, uint8_t carrier, uint8_t code, uint8_t txn, uint8_t detail)
{
  uint8_t f[4] = { ERRF, txn, code, detail };
  send(x, carrier, f, 4);
}

static void error(tk_xfer_t *x, uint8_t code, uint8_t txn, uint8_t detail)
{
  send_error_on(x, session(x), code, txn, detail);
}

/* The final reply of a transfer, remembered for a repeated COMMIT. */
static void finish(tk_xfer_t *x, uint8_t txn, const uint8_t *f, uint8_t n)
{
  send(x, session(x), f, n);
  if (txn) {
    x->final_txn = txn;
    x->final_len = n;
    memcpy(x->final, f, n);
  }
}

static void finish_error(tk_xfer_t *x, uint8_t txn, uint8_t code, uint8_t detail)
{
  uint8_t f[4] = { ERRF, txn, code, detail };
  finish(x, txn, f, 4);
}

static void send_ack(tk_xfer_t *x, uint8_t txn, uint16_t offset, uint8_t status)
{
  uint8_t f[5] = { ACK, txn, 0, 0, status };
  wr16(f + 2, offset);
  send(x, session(x), f, 5);
}

static void send_begin_ack(tk_xfer_t *x, uint8_t txn, uint16_t offset)
{
  uint8_t f[5] = { BEGIN_ACK, txn, 0, 0, ACK_EVERY };
  wr16(f + 2, offset);
  send(x, session(x), f, 5);
}

/* ---- state helpers ---- */
static const tk_char_t *active(tk_xfer_t *x) { return x->ops.active(x->ops.ctx); }
static uint32_t rev(tk_xfer_t *x) { const tk_char_t *a = active(x); return a ? a->pack.rev : 0; }
static uint32_t cur_seq(tk_xfer_t *x) { const tk_char_t *a = active(x); return a ? a->play.seq : 0; }
static void clear(tk_xfer_txn_t *x) { memset(x, 0, sizeof *x); }

static void end_transfer(tk_xfer_t *x)
{
  clear(&x->x);
  x->pump_left = 0;
}

/* Only a receiving transfer is kept; a read or a rollback prompt is dropped. */
static void suspend(tk_xfer_t *x)
{
  if (x->x.dir == D_IN) {
    x->suspended = x->x;
    x->suspended.prompt = false;
  }
  end_transfer(x);
}

static void failed(tk_xfer_t *x, uint8_t code, uint8_t detail)
{
  tk_err_t e = { code, detail };
  if (x->ops.ended) x->ops.ended(x->ops.ctx, e);
}

static void reset_session(tk_xfer_t *x)
{
  x->hello = false;
  x->last_txn = 0;
  x->final_txn = x->final_len = 0;
  end_transfer(x);
}

static void close_window(tk_xfer_t *x)
{
  x->open = false;
  x->left_ms = 0;
  x->succeeded = false;
  clear(&x->suspended);
}

/* The host is gone (disconnect, unplug, or our own timer). */
static void leave(tk_xfer_t *x)
{
  suspend(x);
  reset_session(x);
  x->linked = -1;
  if (x->succeeded) close_window(x);
  else if (x->open && x->left_ms < 20000) x->left_ms = 20000;
  x->succeeded = false;
}

static void drop_link(tk_xfer_t *x) { if (x->up[TK_BLE]) x->drop = true; }

/* Close everything: player, BYE, idle or hard limit. */
static void shut(tk_xfer_t *x)
{
  end_transfer(x);
  reset_session(x);
  close_window(x);
  x->linked = -1;
  drop_link(x);
}

void tk_xfer_init(tk_xfer_t *x, const tk_xfer_ops_t *ops, uint16_t epoch)
{
  memset(x, 0, sizeof *x);
  x->ops = *ops;
  x->epoch = epoch;
  x->linked = -1;
  x->max[TK_BLE] = 20;
  x->max[TK_USB] = TK_FRAME_MAX;
}

static uint16_t clamp_max(uint16_t m) { return m < 20 ? 20 : m > TK_FRAME_MAX ? TK_FRAME_MAX : m; }

void tk_xfer_info(const tk_xfer_t *x, uint8_t out[14])
{
  memset(out, 0, 14);
  out[0] = 2;
  wr16(out + 1, x->linked == TK_USB ? TK_FRAME_MAX : clamp_max(x->max[TK_BLE]));
  wr16(out + 3, TK_OBJ_MAX);
  out[5] = x->open ? 1 : 0;
  out[6] = x->open ? (uint8_t)((x->left_ms + 999) / 1000) : 0;
  out[7] = 2; /* firmware 2.0.0 */
  out[10] = 2;
  out[11] = 1;
  wr16(out + 12, x->epoch);
}

/* ---- time ---- */
static void advance(tk_xfer_t *x, uint32_t t)
{
  uint32_t ms = t - x->now;
  if ((int32_t)ms <= 0) return;
  x->now = t;
  if (x->open && x->linked < 0) {
    if (ms >= x->left_ms) {
      close_window(x);
      drop_link(x);
    } else x->left_ms -= ms;
  }
}

void tk_xfer_window(tk_xfer_t *x, uint32_t ms, uint32_t t)
{
  advance(x, t);
  if (!ms) { shut(x); return; }
  x->open = true;
  x->left_ms = ms;
  x->gesture_at = t;
  x->succeeded = false;
  x->drop = false;
}

void tk_xfer_connect(tk_xfer_t *x, uint8_t carrier, uint16_t frame_max, uint32_t t)
{
  advance(x, t);
  if (carrier > TK_USB) return;
  x->up[carrier] = true;
  x->max[carrier] = carrier == TK_USB ? TK_FRAME_MAX : frame_max;
  if (carrier != TK_BLE) return; /* USB is linked by HELLO */
  x->drop = false;
  if (x->linked < 0) {
    if (!x->open) { x->drop = true; return; }
    reset_session(x);
    x->linked = TK_BLE;
    x->linked_at = x->rx_at = t;
  }
}

void tk_xfer_disconnect(tk_xfer_t *x, uint8_t carrier, uint32_t t)
{
  advance(x, t);
  if (carrier > TK_USB) return;
  x->up[carrier] = false;
  if (carrier == TK_BLE) x->drop = false;
  if (x->linked == carrier) leave(x);
}

/* ---- push ---- */
/* Checks 8 and 9 of 3.3. */
static uint8_t conflict(tk_xfer_t *x, const tk_xfer_txn_t *v)
{
  if (v->expect_rev != rev(x)) return TK_E_REV_CONFLICT;
  if ((v->object == 2 || v->object == 3) && !(v->flags & 2) && v->base_seq != cur_seq(x)) return TK_E_SEQ_CONFLICT;
  return 0;
}

static void done(tk_xfer_t *x, uint8_t result)
{
  uint8_t txn = x->x.txn, f[11] = { COMMIT_ACK };
  end_transfer(x);
  x->succeeded = true;
  f[1] = txn;
  wr32(f + 2, rev(x));
  wr32(f + 6, cur_seq(x));
  f[10] = result;
  finish(x, txn, f, 11);
}

static void refuse(tk_xfer_t *x, uint8_t code, uint8_t detail)
{
  uint8_t txn = x->x.txn;
  end_transfer(x);
  finish_error(x, txn, code, detail);
  if (code != TK_E_USER_DECLINED) failed(x, code, detail);
}

static void activate(tk_xfer_t *x)
{
  if (!x->ops.activate(x->ops.ctx, &x->cand, x->x.mode)) refuse(x, TK_E_STORAGE, 0);
  else done(x, 0);
}

static void ask(tk_xfer_t *x, uint8_t reasons)
{
  uint8_t f[4] = { PROMPT, x->x.txn, reasons, 20 };
  x->x.prompt = true;
  x->x.prompt_at = x->now;
  x->x.reasons = reasons;
  send(x, session(x), f, 4);
}

/* 3.11: no prompt, no seq, no play state. */
static void commit_art(tk_xfer_t *x)
{
  tk_xfer_txn_t *v = &x->x;
  const tk_char_t *a = active(x);
  bool unchanged = false;
  if (!a) { refuse(x, TK_E_REV_CONFLICT, 0); return; }
  tk_err_t e = tk_art_check(v->dest, v->length, a->pack.cid);
  if (!e.code && v->expect_rev != rev(x)) e.code = TK_E_REV_CONFLICT;
  if (!e.code) e = x->ops.art_commit(x->ops.ctx, v->length, v->crc, &unchanged);
  if (e.code) refuse(x, e.code, e.detail);
  else done(x, unchanged ? 1 : 0);
}

/* Steps a to g of the COMMIT list. */
static void commit(tk_xfer_t *x)
{
  tk_xfer_txn_t *v = &x->x;
  const tk_char_t *a = active(x);
  tk_char_t *cand = &x->cand;
  const uint8_t *buf = v->dest;
  bool reset = v->object == 1 && (v->flags & 1);
  size_t pack_len = 0;
  uint8_t reasons = 0;
  tk_err_t e;
  if (v->offset != v->length) { refuse(x, TK_E_LENGTH, 0); return; }
  if (tk_crc32(0, buf, v->length) != v->crc) { refuse(x, TK_E_CRC, 0); return; }
  if (v->object == 4) { commit_art(x); return; }
  if (v->object == 1 && !reset && a && a->len == v->length && !memcmp(a->bytes, buf, v->length)) {
    done(x, 1);
    return;
  }
  if (v->object == 1) {
    memcpy(cand->bytes, buf, v->length);
    cand->len = v->length;
    e = tk_pack_decode(cand->bytes, cand->len, &cand->pack);
  } else if (v->object == 2) {
    if (!a) { refuse(x, TK_E_REV_CONFLICT, 0); return; }
    *cand = *a;
    e = tk_play_decode(buf, v->length, &cand->pack, &cand->play);
  } else {
    e = tk_bundle_split(buf, v->length, &pack_len);
    if (!e.code && pack_len > TK_PACK_CAP) { e.code = TK_E_DECODE; e.detail = 0; }
    if (!e.code) {
      memcpy(cand->bytes, buf + 1, pack_len);
      cand->len = (uint16_t)pack_len;
      e = tk_pack_decode(cand->bytes, cand->len, &cand->pack);
    }
    if (!e.code) e = tk_play_decode(buf + 1 + pack_len, v->length - 1 - pack_len, &cand->pack, &cand->play);
  }
  if (e.code) { refuse(x, e.code, e.detail); return; }
  uint8_t c = conflict(x, v);
  if (c) { refuse(x, c, 0); return; }
  bool same = a && !memcmp(cand->pack.cid, a->pack.cid, 8);
  if (v->object != 1) cand->play.pack_rev = cand->pack.rev;
  else if (same && !reset) {
    if (tk_reconcile(&a->pack, &a->play, &cand->pack, &cand->play)) reasons |= 4;
  } else tk_play_fresh(&cand->pack, 0, &cand->play);
  if (a) {
    if (!same) reasons |= 1;
    if (reset || v->object != 1) reasons |= 2;
    if (v->object != 2 && same && cand->pack.rev <= a->pack.rev &&
        (cand->len != a->len || memcmp(cand->bytes, a->bytes, a->len)))
      reasons |= 8;
  }
  v->mode = v->object == 2 ? TK_ACT_PLAY : TK_ACT_NEW;
  if (reasons) ask(x, reasons);
  else activate(x);
}

void tk_xfer_answer(tk_xfer_t *x, bool accept, uint32_t t)
{
  advance(x, t);
  if (!x->x.prompt) return;
  if (!accept) {
    refuse(x, TK_E_USER_DECLINED, 0);
    return;
  }
  x->x.prompt = false;
  if (x->x.dir != D_ROLLBACK) { activate(x); return; }
  end_transfer(x);
  if (!x->ops.peek_other(x->ops.ctx, &x->cand) || !x->ops.activate(x->ops.ctx, &x->cand, TK_ACT_SWAP)) {
    error(x, TK_E_STORAGE, 0, 0);
    failed(x, TK_E_STORAGE, 0);
    return;
  }
  x->succeeded = true;
  uint8_t f[10] = { ROLLBACK_ACK, 0 };
  wr32(f + 2, rev(x));
  wr32(f + 6, cur_seq(x));
  send(x, session(x), f, 10);
}

void tk_xfer_cancel(tk_xfer_t *x, uint32_t t)
{
  advance(x, t);
  if (x->x.dir == D_IN && !x->x.prompt) refuse(x, TK_E_USER_DECLINED, 1);
}

/* 2.4: true when the request is new and may be processed. */
static bool txn_rules(tk_xfer_t *x, const uint8_t *f)
{
  tk_xfer_txn_t *v = &x->x;
  uint8_t type = f[0], txn = f[1];
  if (v->dir != D_NONE && v->txn == txn) {
    if (type == BEGIN && v->dir == D_IN && !memcmp(v->body, f + 2, 16)) send_begin_ack(x, txn, v->offset);
    else if (type == GET && v->dir == D_OUT) {
      if (!v->acked) send(x, session(x), x->begin_frame, 18);
    } else error(x, TK_E_BUSY, txn, 0);
    return false;
  }
  if (v->dir != D_NONE) { error(x, TK_E_BUSY, txn, 0); return false; }
  if (txn <= x->last_txn) { error(x, TK_E_BAD_STATE, txn, type); return false; }
  return true;
}

static void on_begin(tk_xfer_t *x, const uint8_t *f)
{
  uint8_t txn = f[1], object = f[2], flags = f[3];
  uint16_t length = rd16(f + 4);
  if (!x->open) { error(x, TK_E_NOT_AUTHORISED, txn, 0); return; }
  if (!txn_rules(x, f)) return;
  x->last_txn = txn;
  uint16_t limit = cap_of(x, object);
  if (!limit) { error(x, TK_E_UNSUPPORTED, txn, object); return; }
  if (flags & ~flags_of(object)) { error(x, TK_E_UNSUPPORTED, txn, flags); return; }
  if (!length) { error(x, TK_E_LENGTH, txn, 0); return; }
  if (length > limit) { error(x, TK_E_TOO_LARGE, txn, object); return; }
  if ((object == 2 || object == 4) && !active(x)) { error(x, TK_E_NO_OBJECT, txn, object); return; }
  tk_xfer_txn_t v;
  memset(&v, 0, sizeof v);
  v.dir = D_IN;
  v.txn = txn;
  v.object = object;
  v.flags = flags;
  v.length = length;
  v.crc = rd32(f + 6);
  v.expect_rev = rd32(f + 10);
  v.base_seq = rd32(f + 14);
  memcpy(v.body, f + 2, 16);
  if ((object == 2 || object == 3) && !(flags & 2) && x->ops.settle) x->ops.settle(x->ops.ctx);
  uint8_t c = conflict(x, &v);
  if (c) { error(x, c, txn, 0); return; }
  if (x->suspended.dir == D_IN && !memcmp(x->suspended.body, v.body, 16)) v.offset = x->suspended.offset;
  clear(&x->suspended);
  v.dest = x->staging;
  v.cap = TK_OBJ_MAX;
  if (object == 4) {
    size_t cap = 0;
    v.dest = x->ops.art_buffer(x->ops.ctx, &cap);
    v.cap = (uint16_t)(cap > TK_ART_LEN ? TK_ART_LEN : cap);
    if (!v.dest || length > v.cap) { error(x, TK_E_TOO_LARGE, txn, object); return; }
  }
  v.began = v.heard = x->now;
  x->x = v;
  if (x->ops.receiving) x->ops.receiving(x->ops.ctx);
  send_begin_ack(x, txn, v.offset);
}

static void on_data(tk_xfer_t *x, const uint8_t *f, size_t n)
{
  tk_xfer_txn_t *v = &x->x;
  uint8_t txn = f[1];
  if (v->dir != D_IN || v->txn != txn) {
    if (txn > x->last_txn) error(x, TK_E_BAD_STATE, txn, DATA);
    return;
  }
  if (v->prompt) return;
  v->heard = x->now;
  uint16_t offset = rd16(f + 2);
  size_t len = n - 4;
  if (offset != v->offset) {
    if (!v->rejected || x->now - v->rejected_at >= 500) {
      v->rejected = true;
      v->rejected_at = x->now;
      v->count = 0;
      send_ack(x, txn, v->offset, 1);
    }
    return;
  }
  if (offset + len > v->length || offset + len > v->cap) {
    end_transfer(x);
    finish_error(x, txn, TK_E_LENGTH, 0);
    failed(x, TK_E_LENGTH, 0);
    return;
  }
  memcpy(v->dest + v->offset, f + 4, len);
  v->offset = (uint16_t)(v->offset + len);
  v->rejected = false;
  if (++v->count >= ACK_EVERY || v->offset == v->length) {
    v->count = 0;
    send_ack(x, txn, v->offset, 0);
  }
}

static void on_commit(tk_xfer_t *x, uint8_t txn)
{
  tk_xfer_txn_t *v = &x->x;
  if (v->dir != D_IN || v->txn != txn) {
    if (x->final_len && x->final_txn == txn) send(x, session(x), x->final, x->final_len);
    else if (txn > x->last_txn) error(x, TK_E_BAD_STATE, txn, COMMIT);
    return;
  }
  if (!v->prompt) commit(x);
}

/* ---- read-back ---- */
static void pump(tk_xfer_t *x)
{
  x->pump_at = x->x.offset;
  x->pump_left = x->x.every;
  x->x.sent_at = x->now;
}

static void on_get(tk_xfer_t *x, const uint8_t *f)
{
  uint8_t txn = f[1], object = f[2];
  if (!x->open) { error(x, TK_E_NOT_AUTHORISED, txn, 0); return; }
  if (!txn_rules(x, f)) return;
  x->last_txn = txn;
  if (object < 1 || object == 4 || object > 5 || (object == 5 && !x->ops.log_read)) {
    error(x, TK_E_UNSUPPORTED, txn, object);
    return;
  }
  const tk_char_t *a = active(x);
  if (!a) { error(x, TK_E_NO_OBJECT, txn, object); return; }
  size_t n = 0;
  if (object == 3) x->read[n++] = 0x82;
  if (object == 5) n = x->ops.log_read(x->ops.ctx, x->read, sizeof x->read);
  if (object == 1 || object == 3) {
    memcpy(x->read + n, a->bytes, a->len);
    n += a->len;
  }
  if (object == 2 || object == 3) n += tk_play_encode(&a->pack, &a->play, x->read + n);
  x->read_len = (uint16_t)n;
  uint8_t *b = x->begin_frame;
  memset(b, 0, 18);
  b[0] = BEGIN;
  b[1] = txn;
  b[2] = object;
  wr16(b + 4, (uint16_t)n);
  wr32(b + 6, tk_crc32(0, x->read, n));
  wr32(b + 10, a->pack.rev);
  wr32(b + 14, a->play.seq);
  clear(&x->x);
  x->x.dir = D_OUT;
  x->x.txn = txn;
  x->x.began = x->x.heard = x->now;
  x->pump_left = 0;
  send(x, session(x), b, 18);
}

/* BEGIN_ACK or ACK from the host while it reads. */
static void on_read_reply(tk_xfer_t *x, const uint8_t *f)
{
  tk_xfer_txn_t *v = &x->x;
  uint8_t type = f[0], txn = f[1];
  if (v->dir != D_OUT || v->txn != txn) {
    if (txn > x->last_txn) error(x, TK_E_BAD_STATE, txn, type);
    return;
  }
  v->heard = x->now;
  uint16_t offset = rd16(f + 2);
  if (offset > x->read_len) return;
  v->offset = offset;
  v->retries = 0;
  if (type == BEGIN_ACK) {
    v->acked = true;
    v->every = f[4] ? f[4] : 1;
    pump(x);
    return;
  }
  if (!v->acked) return;
  if (f[4] == 0 && offset == x->read_len) {
    uint8_t c[2] = { COMMIT, txn };
    x->pump_left = 0;
    v->sent_at = x->now;
    send(x, session(x), c, 2);
  } else pump(x);
}

/* ---- session frames ---- */
static void on_hello(tk_xfer_t *x, uint8_t carrier, const uint8_t *f)
{
  if (x->linked >= 0 && x->linked != carrier) { send_error_on(x, carrier, TK_E_BUSY, 0, 0); return; }
  if (f[2] != 2) { send_error_on(x, carrier, TK_E_PROTOCOL, 0, 2); return; }
  suspend(x);
  reset_session(x);
  if (x->linked < 0) x->linked_at = x->now;
  x->linked = (int8_t)carrier;
  x->rx_at = x->now;
  x->hello = true;
  x->frame_max = carrier == TK_USB ? TK_FRAME_MAX : clamp_max(x->max[TK_BLE]);
  uint8_t out[16] = { HELLO_ACK, 0 };
  tk_xfer_info(x, out + 2);
  send(x, carrier, out, 16);
}

static void on_stat(tk_xfer_t *x)
{
  const tk_char_t *a = active(x);
  uint8_t f[19] = { STAT_ACK, 0 };
  if (a) {
    f[2] = x->ops.peek_other(x->ops.ctx, NULL) ? 3 : 1;
    memcpy(f + 3, a->pack.cid, 8);
  }
  wr32(f + 11, rev(x));
  wr32(f + 15, cur_seq(x));
  send(x, session(x), f, 19);
}

static void on_abort(tk_xfer_t *x, const uint8_t *f)
{
  uint8_t txn = f[1], mode = f[2];
  if (x->x.dir != D_NONE && x->x.txn == txn) {
    if (mode == 1) suspend(x); else end_transfer(x);
  }
  if (mode == 0) clear(&x->suspended);
  uint8_t r[2] = { ABORT_ACK, txn };
  send(x, session(x), r, 2);
}

static void on_rollback(tk_xfer_t *x)
{
  if (!x->open) { error(x, TK_E_NOT_AUTHORISED, 0, 0); return; }
  if (x->x.dir != D_NONE) { error(x, TK_E_BUSY, 0, 0); return; }
  if (!active(x) || !x->ops.peek_other(x->ops.ctx, &x->cand)) { error(x, TK_E_NO_OBJECT, 0, 0); return; }
  clear(&x->suspended);
  x->x.dir = D_ROLLBACK;
  x->x.began = x->x.heard = x->now;
  if (x->ops.receiving) x->ops.receiving(x->ops.ctx); /* settle the outgoing sheet */
  ask(x, 16);
}

/* 3.10: PARTY and SETUP are answered at once. */
static bool setting_allowed(tk_xfer_t *x, uint8_t txn)
{
  if (!x->open) error(x, TK_E_NOT_AUTHORISED, txn, 0);
  else if (x->x.dir != D_NONE) error(x, TK_E_BUSY, txn, 0);
  else return true;
  return false;
}

static void on_party(tk_xfer_t *x, const uint8_t *f)
{
  uint8_t txn = f[1], op = f[2], state = 0, any = 0;
  uint16_t tag = 0;
  if (!setting_allowed(x, txn)) return;
  for (int i = 0; i < 16; i++) any |= f[3 + i];
  if (op > 2 || (op == 1 && !any) || !x->ops.party) { error(x, TK_E_UNSUPPORTED, txn, op); return; }
  if (!x->ops.party(x->ops.ctx, op, f + 3, &state, &tag)) { error(x, TK_E_STORAGE, txn, 0); return; }
  if (op) x->succeeded = true;
  uint8_t r[5] = { PARTY_ACK, 0, state };
  wr16(r + 3, tag);
  send(x, session(x), r, 5);
}

static void on_setup(tk_xfer_t *x, const uint8_t *f)
{
  uint8_t txn = f[1], op = f[2], role = f[3], r[12] = { SETUP_ACK };
  uint32_t art = 0, next = 0;
  if (!setting_allowed(x, txn)) return;
  if (op > 1 || !x->ops.setup_get || !x->ops.set_role) { error(x, TK_E_UNSUPPORTED, txn, op); return; }
  if (role > 1) { error(x, TK_E_UNSUPPORTED, txn, role); return; }
  if (op && !x->ops.set_role(x->ops.ctx, role)) { error(x, TK_E_STORAGE, txn, 0); return; }
  if (op) x->succeeded = true;
  x->ops.setup_get(x->ops.ctx, &r[2], &r[3], &art, &next);
  wr32(r + 4, art);
  wr32(r + 8, next);
  send(x, session(x), r, 12);
}

void tk_xfer_rx(tk_xfer_t *x, uint8_t carrier, const uint8_t *f, size_t n, uint32_t t)
{
  advance(x, t);
  if (carrier > TK_USB) return;
  uint8_t type = n ? f[0] : 0, txn = n > 1 ? f[1] : 0;
  int need = min_len(type);
  if (!need || n < (size_t)need || n > TK_FRAME_MAX) {
    send_error_on(x, carrier, TK_E_BAD_FRAME, txn, type);
    return;
  }
  if (type == HELLO) { on_hello(x, carrier, f); return; }
  if (x->linked >= 0 && x->linked != carrier) {
    send_error_on(x, carrier, x->hello ? TK_E_BUSY : TK_E_BAD_STATE, txn, x->hello ? 0 : type);
    return;
  }
  if (!x->hello) { send_error_on(x, carrier, TK_E_BAD_STATE, txn, type); return; }
  x->rx_at = t;
  switch (type) {
  case STAT: on_stat(x); break;
  case BYE: shut(x); break;
  case ABORT: on_abort(x, f); break;
  case BEGIN: on_begin(x, f); break;
  case GET: on_get(x, f); break;
  case DATA: on_data(x, f, n); break;
  case ACK:
  case BEGIN_ACK: on_read_reply(x, f); break;
  case COMMIT: on_commit(x, txn); break;
  case COMMIT_ACK: if (x->x.dir == D_OUT && x->x.txn == txn) end_transfer(x); break;
  case ROLLBACK: on_rollback(x); break;
  case PARTY: on_party(x, f); break;
  case SETUP: on_setup(x, f); break;
  default: error(x, TK_E_BAD_FRAME, txn, type); break;
  }
}

void tk_xfer_tick(tk_xfer_t *x, uint32_t t)
{
  advance(x, t);
  tk_xfer_txn_t *v = &x->x;
  if (v->prompt) {
    if (t - v->prompt_at >= 20000) refuse(x, TK_E_PROMPT_TIMEOUT, 0);
  } else if (v->dir == D_IN || v->dir == D_OUT) {
    bool total = t - v->began >= (v->object == 4 ? 300000u : 120000u);
    if (total || t - v->heard >= 5000) {
      if (v->dir == D_IN) {
        finish_error(x, v->txn, TK_E_TIMEOUT, total ? 1 : 0);
        suspend(x);
        failed(x, TK_E_TIMEOUT, total ? 1 : 0);
      } else end_transfer(x);
    } else if (v->dir == D_OUT && v->acked && v->offset < x->read_len && !v->retries &&
               t - v->sent_at >= 3000) {
      v->retries = 1; /* D10: one resend */
      pump(x);
    }
  }
  if (x->linked >= 0) {
    if (!x->hello && t - x->linked_at >= 30000) {
      leave(x);
      drop_link(x);
    } else if (x->hello && t - x->rx_at >= 120000) shut(x);
  }
  /* ten minutes from the gesture; a prompt finishes first */
  if (x->open && !x->x.prompt && t - x->gesture_at >= 600000) shut(x);
}

bool tk_xfer_art_open(const tk_xfer_t *x)
{
  return (x->x.dir == D_IN && x->x.object == 4) || (x->suspended.dir == D_IN && x->suspended.object == 4);
}

int tk_xfer_phase(const tk_xfer_t *x)
{
  if (x->x.prompt) return TK_PHASE_PROMPT;
  if (x->x.dir == D_IN) return TK_PHASE_RECEIVING;
  if (x->x.dir == D_OUT) return TK_PHASE_SENDING;
  return TK_PHASE_IDLE;
}

size_t tk_xfer_tx(tk_xfer_t *x, uint8_t out[244], uint8_t *carrier)
{
  if (x->count) {
    *carrier = x->ring[x->head].carrier;
    memcpy(out, x->ring[x->head].b, x->ring[x->head].len);
    return x->ring[x->head].len;
  }
  if (x->x.dir != D_OUT || !x->pump_left || x->pump_at >= x->read_len) return 0;
  size_t n = (size_t)(x->read_len - x->pump_at), chunk = (size_t)x->frame_max - 4;
  if (n > chunk) n = chunk;
  out[0] = DATA;
  out[1] = x->x.txn;
  wr16(out + 2, x->pump_at);
  memcpy(out + 4, x->read + x->pump_at, n);
  *carrier = session(x);
  return n + 4;
}

void tk_xfer_tx_pop(tk_xfer_t *x)
{
  if (x->count) {
    x->head = (uint8_t)((x->head + 1) % 8);
    x->count--;
    return;
  }
  if (x->x.dir != D_OUT || !x->pump_left || x->pump_at >= x->read_len) return;
  size_t n = (size_t)(x->read_len - x->pump_at), chunk = (size_t)x->frame_max - 4;
  x->pump_at = (uint16_t)(x->pump_at + (n > chunk ? chunk : n));
  x->pump_left--;
}
