/* 128 KiB that behaves like flash: a write only clears bits; power can be cut. */
#ifndef FLASH_MEM_H
#define FLASH_MEM_H
#include "tk_art.h"

#define FLASH_MEM_LEN (2 * TK_ART_SLOT)

typedef struct {
  uint8_t b[FLASH_MEM_LEN];
  int cut_in; /* >=0: after n more erases and writes the power is gone; -1 off */
  int ops;    /* erases and writes that happened */
} flash_mem_t;

void flash_mem_init(flash_mem_t *m);
tk_flash_t flash_mem_ops(flash_mem_t *m);
#endif
