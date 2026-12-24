#ifndef KV_NVS_H
#define KV_NVS_H
#include "tk_store.h"

/* The character store on the `tkdata` partition. It is never erased automatically. */
tk_kv_t kv_nvs_open(void);
bool kv_nvs_ready(void); /* false: the screen says so; the README has the erase step */
#endif
