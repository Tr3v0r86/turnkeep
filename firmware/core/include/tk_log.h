/* Session log, object 5 (round 3, M): the last 128 HP and rest events. */
#ifndef TK_LOG_H
#define TK_LOG_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define TK_LOG_MAX 128
#define TK_LOG_CAP (16 + 8 * TK_LOG_MAX)

enum { TK_LOG_DAMAGE = 1, TK_LOG_HEAL, TK_LOG_TEMP, TK_LOG_DEATH, TK_LOG_SHORT, TK_LOG_LONG, TK_LOG_UNDO,
       TK_LOG_SHEET };

typedef struct {
  uint8_t kind, arg;
  uint16_t amount, hp, temp;
} tk_log_ev_t;

typedef struct {
  uint32_t next; /* number the next event gets */
  uint8_t cid[8], count;
  tk_log_ev_t e[TK_LOG_MAX]; /* oldest first */
} tk_log_t;

void tk_log_add(tk_log_t *l, const tk_log_ev_t *ev);
/* A character was activated. A different cid empties the log; `next` keeps counting. */
void tk_log_cid(tk_log_t *l, const uint8_t cid[8]);
size_t tk_log_encode(const tk_log_t *l, uint8_t out[TK_LOG_CAP]);
bool tk_log_decode(tk_log_t *l, const uint8_t *p, size_t n); /* false: l is empty */
/* The reader's undo stack: indices into e of the kind 1 to 6 entries that still stand, oldest
   first. Returns how many. */
size_t tk_log_standing(const tk_log_t *l, uint8_t at[TK_LOG_MAX]);
#endif
