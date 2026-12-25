/* Device side of TRANSFER-PROTOCOL.md: sessions, link window, transfers. Fed frames and time. */
#ifndef TK_XFER_H
#define TK_XFER_H
#include "tk_art.h"
#include "tk_pack.h"

#define TK_OBJ_MAX 4608
enum { TK_BLE = 0, TK_USB = 1 };
enum { TK_ACT_NEW, TK_ACT_PLAY, TK_ACT_SWAP };
enum { TK_PHASE_IDLE, TK_PHASE_RECEIVING, TK_PHASE_PROMPT, TK_PHASE_SENDING };

typedef struct {
  void *ctx;
  const tk_char_t *(*active)(void *ctx);                    /* NULL: empty */
  void (*settle)(void *ctx);                                /* commit a pending number */
  void (*receiving)(void *ctx);                             /* before BEGIN_ACK or a rollback prompt */
  bool (*activate)(void *ctx, tk_char_t *c, int mode);      /* assigns seq, stores */
  bool (*peek_other)(void *ctx, tk_char_t *out);            /* out NULL: exists? */
  void (*ended)(void *ctx, tk_err_t e);                     /* a received transfer failed */
  /* round 3; NULL: that object or op is E_UNSUPPORTED */
  uint8_t *(*art_buffer)(void *ctx, size_t *cap);          /* at BEGIN of object 4; sets filling */
  tk_err_t (*art_commit)(void *ctx, size_t n, uint32_t crc, bool *unchanged);
  size_t (*log_read)(void *ctx, uint8_t *out, size_t cap); /* object 5 into the read buffer */
  void (*setup_get)(void *ctx, uint8_t *features, uint8_t *role, uint32_t *art_crc, uint32_t *log_next);
  bool (*set_role)(void *ctx, uint8_t role);               /* false: E_STORAGE */
  /* op 0 ask, 1 set, 2 clear; false: E_STORAGE */
  bool (*party)(void *ctx, uint8_t op, const uint8_t *key, uint8_t *state, uint16_t *tag);
} tk_xfer_ops_t;

typedef struct {
  uint8_t dir, txn; /* dir: 0 none, 1 in, 2 out, 3 rollback */
  uint8_t object, flags, body[16];
  uint16_t length, offset;
  uint32_t crc, expect_rev, base_seq;
  uint8_t count, every, retries;
  bool prompt, rejected, acked;
  uint8_t reasons, mode;
  uint32_t rejected_at, began, heard, sent_at, prompt_at;
  uint8_t *dest; /* staging for objects 1 to 3, art_buffer for 4 */
  uint16_t cap;  /* bytes that fit at dest */
} tk_xfer_txn_t;

typedef struct {
  tk_xfer_ops_t ops;
  uint16_t epoch;
  uint32_t now;
  /* link window */
  bool open, succeeded;
  uint32_t left_ms, gesture_at;
  /* links */
  bool up[2];        /* carrier physically connected */
  uint16_t max[2];   /* its frame_max */
  int8_t linked;     /* -1, or the carrier holding the session */
  bool drop;         /* ask the radio to disconnect */
  uint32_t linked_at, rx_at;
  /* session */
  bool hello;
  uint16_t frame_max;
  uint8_t last_txn;
  tk_xfer_txn_t x, suspended;
  uint8_t final_txn, final_len, final[12];
  /* tx */
  struct { uint8_t carrier, len, b[20]; } ring[8];
  uint8_t head, count;
  uint16_t pump_at;
  uint8_t pump_left;
  uint8_t staging[TK_OBJ_MAX]; /* receive, kept while suspended */
  uint8_t read[TK_OBJ_MAX];    /* read-back snapshot */
  uint16_t read_len;
  uint8_t begin_frame[18];
  tk_char_t cand;
} tk_xfer_t;

void tk_xfer_init(tk_xfer_t *x, const tk_xfer_ops_t *ops, uint16_t epoch);
void tk_xfer_connect(tk_xfer_t *x, uint8_t carrier, uint16_t frame_max, uint32_t t);
void tk_xfer_disconnect(tk_xfer_t *x, uint8_t carrier, uint32_t t);
void tk_xfer_rx(tk_xfer_t *x, uint8_t carrier, const uint8_t *f, size_t n, uint32_t t);
void tk_xfer_tick(tk_xfer_t *x, uint32_t t);
void tk_xfer_window(tk_xfer_t *x, uint32_t ms, uint32_t t); /* 0 closes */
void tk_xfer_answer(tk_xfer_t *x, bool accept, uint32_t t);
void tk_xfer_cancel(tk_xfer_t *x, uint32_t t);
size_t tk_xfer_tx(tk_xfer_t *x, uint8_t out[244], uint8_t *carrier); /* peek */
void tk_xfer_tx_pop(tk_xfer_t *x);
void tk_xfer_info(const tk_xfer_t *x, uint8_t out[14]);
int tk_xfer_phase(const tk_xfer_t *x);
bool tk_xfer_art_open(const tk_xfer_t *x); /* a portrait transfer is open or suspended */
#endif
