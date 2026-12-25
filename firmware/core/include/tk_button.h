/* Button filter: prototype filterStep with the Ledger constants. */
#ifndef TK_BUTTON_H
#define TK_BUTTON_H
#include <stdbool.h>
#include <stdint.h>

enum { TK_POLL_MS = 20, TK_PAIR_MS = 100, TK_GUARD_MS = 100, TK_HOLD_MS = 400, TK_CHORD_TAP_MS = 500,
       TK_CHORD_HOLD_MS = 1200, TK_CHORD_LONG_MS = 2400, TK_CHORD_OFF_MS = 3000, TK_SQUEEZE_MS = 360 };

typedef enum {
  TK_TICK, TK_TAP, TK_HOLD, TK_REPEAT, TK_SQUEEZE, TK_RELEASE, TK_CANCEL, TK_CHORD_TAP, TK_CHORD_HOLD,
  TK_CHORD_LONG, TK_CHORD_OFF /* the same unbroken both-hold, continued */
} tk_ev_type_t;

typedef struct {
  tk_ev_type_t type;
  uint8_t btn; /* 0 left, 1 right, 2 both */
  uint32_t press_at, t, chord_since;
  bool down, chord, is_auto;
} tk_ev_t;

typedef struct {
  uint8_t mode, btn;
  bool held, other, has_at, has_up;
  uint32_t at, next, up;
} tk_filter_t;

void tk_filter_init(tk_filter_t *f, bool guard); /* guard: wait for both up for 100 ms */
/* out[0] is always the tick. Returns the number of events. */
int tk_filter_step(tk_filter_t *f, bool l, bool r, uint32_t t, tk_ev_t out[4]);

/* Prompt answering (protocol 3.4). */
typedef struct {
  uint32_t shown, down_at;
  bool was_up, down, l, r, armed;
} tk_answer_t;
void tk_answer_init(tk_answer_t *a, uint32_t t);
int tk_answer_step(tk_answer_t *a, bool l, bool r, uint32_t t); /* +1 accept, -1 decline */
#endif
