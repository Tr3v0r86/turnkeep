#ifndef TK_RASTER_H
#define TK_RASTER_H
#include <stdbool.h>
#include "tk_view.h"
bool raster_ppm(const tk_view_t *v, const uint8_t *image, const char *path);
#endif
