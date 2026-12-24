/* Reconciliation (pack 3.3), rest and fixed arithmetic (pack 4). seq is the caller's job. */
#ifndef TK_RULES_H
#define TK_RULES_H
#include "tk_pack.h"

/* true: the push is lossy. out must not alias state. */
bool tk_reconcile(const tk_pack_t *old, const tk_play_t *state, const tk_pack_t *new_pack,
                  tk_play_t *out);
void tk_rest(const tk_pack_t *pack, tk_play_t *s, bool is_long);
void tk_damage(tk_play_t *s, uint16_t n);
void tk_heal(const tk_pack_t *pack, tk_play_t *s, uint16_t n);
void tk_temp(tk_play_t *s, uint16_t n);
void tk_death(tk_play_t *s, bool pass, uint8_t n);
#endif
