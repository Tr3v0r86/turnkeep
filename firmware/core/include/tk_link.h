/* A radio link as state rather than queued events, so a connect or disconnect is never lost.
 * The radio side owns tk_link_t; each queued frame carries the gen it arrived on. */
#ifndef TK_LINK_H
#define TK_LINK_H
#include "tk_box.h"

typedef struct {
  uint32_t gen;       /* rises on every connect */
  uint16_t frame_max;
  bool up;
} tk_link_t;

typedef struct {      /* what the box has been told */
  uint32_t gen;
  bool up;
} tk_link_seen_t;

/* One queued frame. `now` is the link as it stands. Frames of a replaced connection are dropped. */
void tk_link_frame(tk_box_t *b, tk_link_seen_t *seen, const tk_link_t *now, uint32_t gen, const uint8_t *f,
                   size_t n, uint32_t t);
/* After the queue is empty, with `then` copied before it was emptied. */
void tk_link_sync(tk_box_t *b, tk_link_seen_t *seen, const tk_link_t *then, uint32_t t);
#endif
