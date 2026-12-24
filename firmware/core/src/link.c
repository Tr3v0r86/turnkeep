#include "tk_link.h"

static void enter(tk_box_t *b, tk_link_seen_t *seen, uint32_t gen, uint16_t frame_max, uint32_t t)
{
  if (seen->up) tk_box_disconnect(b, TK_BLE, t);
  tk_box_connect(b, TK_BLE, frame_max, t);
  seen->gen = gen;
  seen->up = true;
}

void tk_link_frame(tk_box_t *b, tk_link_seen_t *seen, const tk_link_t *now, uint32_t gen, const uint8_t *f,
                   size_t n, uint32_t t)
{
  if ((int32_t)(gen - seen->gen) < 0) return;
  if (gen != seen->gen) enter(b, seen, gen, now->gen == gen ? now->frame_max : 20, t);
  if (!seen->up) return;
  if (now->gen == gen) b->xfer.max[TK_BLE] = now->frame_max; /* used by the next HELLO */
  tk_box_rx(b, TK_BLE, f, n, t);
}

void tk_link_sync(tk_box_t *b, tk_link_seen_t *seen, const tk_link_t *then, uint32_t t)
{
  if ((int32_t)(then->gen - seen->gen) < 0) return;
  if (then->gen != seen->gen) enter(b, seen, then->gen, then->frame_max, t);
  if (!then->up && seen->up) {
    tk_box_disconnect(b, TK_BLE, t);
    seen->up = false;
  } else if (then->up) b->xfer.max[TK_BLE] = then->frame_max;
}
