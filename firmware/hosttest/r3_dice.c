/* Round 3, D: the dice draw, checked on every 16 bit value. Stands alone: r3_dice.c + dice.c. */
#include <stdio.h>
#include "tk_dice.h"

static int checks, fails;
#define CHECK(c, ...) do { checks++; if (!(c)) { if (fails++ < 20) { printf("FAIL %s:%d ", __FILE__, __LINE__); \
  printf(__VA_ARGS__); printf("\n"); } } } while (0)

static uint16_t first;
static unsigned draws;
/* `first`, then 0, which every die accepts */
static uint16_t scripted(void) { return draws++ ? 0 : first; }

int main(void)
{
  static const uint8_t order[TK_DICE_N] = { 20, 12, 10, 8, 6, 4, 100 };
  static const uint32_t each[TK_DICE_N] = { 3276, 5461, 6553, 8192, 10922, 16384, 655 };
  static const uint32_t refused[TK_DICE_N] = { 16, 4, 6, 0, 4, 0, 36 };

  for (int d = 0; d < TK_DICE_N; d++) {
    uint8_t sides = TK_DIE[d];
    uint32_t hit[101] = { 0 }, rejected = 0, outside = 0, low = 65536, high = 0;
    CHECK(sides == order[d], "die %d has %u sides", d, sides);
    for (uint32_t v = 0; v < 65536; v++) {
      first = (uint16_t)v;
      draws = 0;
      uint8_t got = tk_die_roll(scripted, sides);
      if (got < 1 || got > sides) outside++;
      else if (draws == 1) hit[got]++;
      else {
        rejected++;
        if (v < low) low = v;
        if (v > high) high = v;
        if (draws != 2 || got != 1) outside++;
      }
    }
    CHECK(!outside, "d%u: %u bad results", sides, (unsigned)outside);
    CHECK(rejected == refused[d], "d%u rejected %u", sides, (unsigned)rejected);
    /* the refused values are the top ones, from the largest multiple of the die size */
    CHECK(!rejected || (low == 65536 - refused[d] && high == 65535), "d%u rejects %u to %u", sides,
          (unsigned)low, (unsigned)high);
    for (int f = 1; f <= sides; f++)
      CHECK(hit[f] == each[d], "d%u face %d came up %u times", sides, f, (unsigned)hit[f]);
  }

  /* the pair (hold plus) is two rolls: two draws, each kept */
  draws = 0;
  first = 19;
  uint8_t a = tk_die_roll(scripted, 20), b = tk_die_roll(scripted, 20);
  CHECK(a == 20 && b == 1 && draws == 2, "pair %u %u from %u draws", a, b, draws);

  printf("r3_dice: %d checks, %d failed\n", checks, fails);
  return fails != 0;
}
