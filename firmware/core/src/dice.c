#include "tk_dice.h"

const uint8_t TK_DIE[TK_DICE_N] = { 20, 12, 10, 8, 6, 4, 100 };

uint8_t tk_die_roll(uint16_t (*rnd)(void), uint8_t sides)
{
  uint32_t limit = 65536u / sides * sides, v;
  do v = rnd();
  while (v >= limit);
  return (uint8_t)(v % sides + 1);
}
