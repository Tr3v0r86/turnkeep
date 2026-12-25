/* In-memory key-value store with injectable faults. */
#ifndef KV_MEM_H
#define KV_MEM_H
#include "tk_store.h"

typedef struct {
  struct { char key[4]; uint16_t len; bool used; uint8_t b[TK_PACK_CAP + 4]; } e[10];
  int fail_in; /* >0: the n-th next write fails, once */
  int cut_in;  /* >=0: after n more writes the power is gone; -1 off */
  int writes;
} kv_mem_t;

void kv_mem_init(kv_mem_t *m);
void kv_mem_restore(kv_mem_t *m); /* power back, no faults */
tk_kv_t kv_mem_ops(kv_mem_t *m);
#endif
