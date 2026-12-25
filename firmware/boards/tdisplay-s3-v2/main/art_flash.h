#ifndef ART_FLASH_H
#define ART_FLASH_H
#include "tk_art.h"

/* The portrait slots at the start of the unused `assets` partition, used raw.
 * Both false or NULL turn the feature off: do not call tk_box_art_init then. */
bool bsp_art_flash_open(tk_flash_t *io); /* false: no partition, or too small */
uint8_t *bsp_art_buffer(void);           /* TK_ART_LEN bytes of PSRAM, NULL: none */
#endif
