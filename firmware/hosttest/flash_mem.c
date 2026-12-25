#include <string.h>
#include "flash_mem.h"

static bool in_range(uint32_t at, size_t n) { return at <= FLASH_MEM_LEN && n <= FLASH_MEM_LEN - at; }

/* The operation on which the power goes is only half done. */
static size_t powered(flash_mem_t *m, size_t n)
{
  if (m->cut_in < 0) { m->ops++; return n; }
  if (!m->cut_in) return 0;
  m->ops++;
  return --m->cut_in ? n : n / 2;
}

static bool fm_read(void *ctx, uint32_t at, uint8_t *out, size_t n)
{
  flash_mem_t *m = ctx;
  if (!in_range(at, n)) return false;
  memcpy(out, m->b + at, n);
  return true;
}

static bool fm_erase(void *ctx, uint32_t at, size_t n)
{
  flash_mem_t *m = ctx;
  if (!in_range(at, n) || at % 4096 || n % 4096) return false;
  size_t k = powered(m, n);
  memset(m->b + at, 0xff, k);
  return k == n;
}

static bool fm_write(void *ctx, uint32_t at, const uint8_t *p, size_t n)
{
  flash_mem_t *m = ctx;
  if (!in_range(at, n)) return false;
  size_t k = powered(m, n);
  for (size_t i = 0; i < k; i++) {
    if ((m->b[at + i] & p[i]) != p[i]) return false; /* not erased */
    m->b[at + i] = p[i];
  }
  return k == n;
}

void flash_mem_init(flash_mem_t *m)
{
  memset(m->b, 0xff, sizeof m->b);
  m->cut_in = -1;
  m->ops = 0;
}

tk_flash_t flash_mem_ops(flash_mem_t *m)
{
  tk_flash_t io = { m, fm_read, fm_erase, fm_write };
  return io;
}
