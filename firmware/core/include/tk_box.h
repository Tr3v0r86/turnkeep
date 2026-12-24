/* The whole box: the one API of the device glue and the simulator. All calls take milliseconds. */
#ifndef TK_BOX_H
#define TK_BOX_H
#include "tk_button.h"
#include "tk_ledger.h"
#include "tk_store.h"
#include "tk_view.h"
#include "tk_xfer.h"

enum { TK_W_ADVERTISE = 1, TK_W_DISCONNECT = 2, TK_W_DIM = 4, TK_W_SLEEP = 8 };
#define TK_SLEEP_MS (30u * 60u * 1000u)

typedef struct tk_box {
  tk_cfg_t cfg;
  tk_store_t store;
  tk_xfer_t xfer;
  tk_filter_t filter;
  tk_answer_t answer;
  tk_ledger_t ledger;
  tk_char_t ch; /* the active character */
  bool have, answering, was_down;
  bool received;     /* a transfer was on screen since the filter last started */
  bool storage_bad;  /* the store could not be opened */
  bool relink;       /* a transfer began: LINK again if it ends without success (4.1) */
  uint32_t answer_at; /* the prompt being answered */
  uint8_t answer_txn;
  uint32_t t, active_at;
  char name[5]; /* last four hex digits of the Bluetooth name */
  /* copies for NOT SAVED */
  tk_play_t back_play;
  tk_hist_t back_hist;
} tk_box_t;

void tk_box_init(tk_box_t *b, const tk_kv_t *kv, uint16_t (*rnd)(void), const tk_cfg_t *cfg, uint32_t t);
void tk_box_set_name(tk_box_t *b, const char *four);
void tk_box_storage_fault(tk_box_t *b); /* after init: the empty screen says so */
void tk_box_poll(tk_box_t *b, bool l, bool r, uint32_t t); /* every 20 ms */
unsigned tk_box_want(const tk_box_t *b);
void tk_box_connect(tk_box_t *b, uint8_t carrier, uint16_t frame_max, uint32_t t);
void tk_box_disconnect(tk_box_t *b, uint8_t carrier, uint32_t t);
void tk_box_rx(tk_box_t *b, uint8_t carrier, const uint8_t *f, size_t n, uint32_t t);
void tk_box_window(tk_box_t *b, uint32_t ms, uint32_t t);
void tk_box_answer(tk_box_t *b, bool accept, uint32_t t);
size_t tk_box_tx(tk_box_t *b, uint8_t out[244], uint8_t *carrier);
void tk_box_tx_pop(tk_box_t *b);
/* batt_pct -1: unknown */
void tk_view_build(const tk_box_t *b, uint32_t t, int batt_pct, tk_view_t *out);
#endif
