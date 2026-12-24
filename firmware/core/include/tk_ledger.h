/* The Ledger grammar: the prototype's ledger reducer plus appReduce (dim and wake). */
#ifndef TK_LEDGER_H
#define TK_LEDGER_H
#include "tk_button.h"
#include "tk_pack.h"

typedef enum { TK_VIEW_HP, TK_VIEW_POOLS, TK_VIEW_REST, TK_VIEW_LINK } tk_view_id_t;
typedef enum { TK_P_DAMAGE, TK_P_HEAL, TK_P_TEMP, TK_P_PASS, TK_P_FAIL } tk_target_t;
typedef enum { TK_ROW_SLOT, TK_ROW_PACT, TK_ROW_RES, TK_ROW_HD, TK_ROW_UNDO } tk_row_kind_t;
typedef struct { uint8_t kind, index; } tk_row_t;
#define TK_ROWS_MAX 27
#define TK_HIST_MAX 8

typedef struct {
  uint32_t undo_ms;
  bool wake_consumes, start_dim;
  bool guard_boot; /* ignore buttons held at boot (the wake press) */
} tk_cfg_t;

enum { TK_FX_CHANGED = 1, TK_FX_LINK_OPEN = 2, TK_FX_LINK_CLOSE = 4 };

typedef struct {
  tk_play_t before;
  uint32_t at;
  uint16_t target; /* commit target, used to coalesce */
  char label[16];
} tk_hist_entry_t;

typedef struct {
  uint8_t n;
  tk_hist_entry_t e[TK_HIST_MAX];
} tk_hist_t;

typedef struct {
  tk_char_t *c;
  tk_cfg_t cfg;
  tk_hist_t hist;
  uint8_t view, row;
  bool pend, hold, back;
  uint8_t target; /* tk_target_t */
  uint16_t n;
  uint32_t idle_since, pools_at;
  uint32_t opened_at, up_since, armed_at; /* rest sheet */
  bool has_up, armed;
  bool fresh, locked, has_no_rest;
  uint32_t fresh_at, lock_until, no_rest_before;
  uint8_t ring_pct;
  bool ring;
  bool has_toast;
  char toast[24];
  uint32_t toast_until;
  bool dim, swallow, awake;
  uint32_t last_at, swallow_at, awake_until;
} tk_ledger_t;

void tk_ledger_load(tk_ledger_t *s, tk_char_t *c, const tk_cfg_t *cfg, uint32_t t);
unsigned tk_ledger_event(tk_ledger_t *s, const tk_ev_t *ev); /* fx bits */
unsigned tk_ledger_settle(tk_ledger_t *s, uint32_t t);       /* commit pending, HP view */
int tk_ledger_rows(const tk_pack_t *p, tk_row_t out[TK_ROWS_MAX]);
void tk_ledger_toast(tk_ledger_t *s, const char *text, uint32_t t);
/* The play state with the pending number applied, for drawing. */
void tk_ledger_shown(const tk_ledger_t *s, tk_play_t *out);
bool tk_ledger_fresh_undo(const tk_ledger_t *s, uint32_t t);
/* Small formatters shared with the view. */
char *tk_put_str(char *o, const char *end, const char *s);
char *tk_put_num(char *o, const char *end, int32_t v, bool plus);
#endif
