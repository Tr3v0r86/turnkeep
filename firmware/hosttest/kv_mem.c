#include <string.h>
#include "kv_mem.h"

void kv_mem_restore(kv_mem_t *m)
{
  m->fail_in = 0;
  m->cut_in = -1;
}

void kv_mem_init(kv_mem_t *m)
{
  memset(m, 0, sizeof *m);
  kv_mem_restore(m);
}

static int find(kv_mem_t *m, const char *key)
{
  for (int i = 0; i < 10; i++)
    if (m->e[i].used && !strcmp(m->e[i].key, key)) return i;
  return -1;
}

static int mem_get(void *ctx, const char *key, uint8_t *buf, size_t cap)
{
  kv_mem_t *m = ctx;
  int i = find(m, key);
  if (i < 0 || m->e[i].len > cap) return -1;
  memcpy(buf, m->e[i].b, m->e[i].len);
  return m->e[i].len;
}

static bool may_write(kv_mem_t *m)
{
  m->writes++;
  if (m->cut_in == 0) return false;
  if (m->cut_in > 0) m->cut_in--;
  if (m->fail_in > 0 && --m->fail_in == 0) return false;
  return true;
}

static bool mem_set(void *ctx, const char *key, const uint8_t *p, size_t n)
{
  kv_mem_t *m = ctx;
  int i = find(m, key);
  if (!may_write(m) || n > sizeof m->e[0].b) return false;
  for (int j = 0; i < 0 && j < 10; j++)
    if (!m->e[j].used) i = j;
  if (i < 0 || strlen(key) > 3) return false;
  m->e[i].used = true;
  strcpy(m->e[i].key, key);
  m->e[i].len = (uint16_t)n;
  memcpy(m->e[i].b, p, n);
  return true;
}

static bool mem_erase(void *ctx, const char *key)
{
  kv_mem_t *m = ctx;
  int i = find(m, key);
  if (!may_write(m)) return false;
  if (i >= 0) m->e[i].used = false;
  return true;
}

tk_kv_t kv_mem_ops(kv_mem_t *m)
{
  tk_kv_t kv = { m, mem_get, mem_set, mem_erase };
  return kv;
}
