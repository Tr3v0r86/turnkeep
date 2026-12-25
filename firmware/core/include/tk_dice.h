/* Dice (round 3, D). Every face equally likely: high draws are rejected. */
#ifndef TK_DICE_H
#define TK_DICE_H
#include <stdint.h>

#define TK_DICE_N 7
extern const uint8_t TK_DIE[TK_DICE_N]; /* sides, in the order the box steps through */

uint8_t tk_die_roll(uint16_t (*rnd)(void), uint8_t sides); /* 1 to sides */
#endif
