/* Vector runner: one request per stdin line, one JSON line per request. */
#include <stdlib.h>
#include "json.h"
#include "tk_rules.h"
#include "tk_wire.h"

static char line[40000];
static uint8_t a[8192], b[8192];
static tk_pack_t pack, pack2;
static tk_play_t play, play2;

static void refused(tk_err_t e)
{
  printf("{\"expect\":\"%s\",\"detail\":%u}\n", err_name(e.code), e.detail);
}

static const char *next(const char *s)
{
  s = strchr(s, ' ');
  return s ? s + 1 : "";
}

int main(void)
{
  while (fgets(line, sizeof line, stdin)) {
    line[strcspn(line, "\r\n")] = 0;
    const char *arg = next(line);
    tk_err_t e;
    if (!strncmp(line, "pack ", 5)) {
      long n = unhex(arg, a, sizeof a);
      e = tk_pack_decode(a, (size_t)n, &pack);
      if (e.code) { refused(e); continue; }
      printf("{\"expect\":\"ok\",\"detail\":null,\"json\":");
      json_pack(a, &pack);
      printf("}\n");
    } else if (!strncmp(line, "play ", 5)) {
      long pn = unhex(arg, b, sizeof b);
      long n = unhex(next(arg), a, sizeof a);
      tk_pack_decode(b, (size_t)pn, &pack);
      e = tk_play_decode(a, (size_t)n, &pack, &play);
      if (e.code) { refused(e); continue; }
      uint8_t out[TK_PLAY_CAP];
      size_t len = tk_play_encode(&pack, &play, out);
      printf("{\"expect\":\"ok\",\"detail\":null,\"encoded\":\"");
      puthex(out, len);
      printf("\",\"json\":");
      json_play(&pack, &play);
      printf("}\n");
    } else if (!strncmp(line, "bundle ", 7)) {
      long n = unhex(arg, a, sizeof a);
      size_t pl = 0;
      e = tk_bundle_split(a, (size_t)n, &pl);
      if (!e.code) e = tk_pack_decode(a + 1, pl, &pack);
      if (!e.code) e = tk_play_decode(a + 1 + pl, (size_t)n - 1 - pl, &pack, &play);
      if (e.code) refused(e);
      else printf("{\"expect\":\"ok\",\"detail\":null}\n");
    } else if (!strncmp(line, "rule ", 5)) {
      const char *p2 = next(arg), *verb = next(p2), *val = next(verb);
      long pn = unhex(arg, b, sizeof b);
      long sn = unhex(p2, a, sizeof a);
      tk_pack_decode(b, (size_t)pn, &pack);
      e = tk_play_decode(a, (size_t)sn, &pack, &play);
      if (e.code) { refused(e); continue; }
      play2 = play;
      int lossy = -1;
      const tk_pack_t *now = &pack;
      if (!strncmp(verb, "push ", 5)) {
        long n = unhex(val, a, sizeof a);
        e = tk_pack_decode(a, (size_t)n, &pack2);
        if (e.code) { refused(e); continue; }
        lossy = tk_reconcile(&pack, &play, &pack2, &play2);
        now = &pack2;
      } else if (!strncmp(verb, "rest ", 5)) tk_rest(&pack, &play2, !strcmp(val, "long"));
      else if (!strncmp(verb, "damage ", 7)) tk_damage(&play2, (uint16_t)atoi(val));
      else if (!strncmp(verb, "heal ", 5)) tk_heal(&pack, &play2, (uint16_t)atoi(val));
      else if (!strncmp(verb, "temp ", 5)) tk_temp(&play2, (uint16_t)atoi(val));
      else tk_death(&play2, !strncmp(verb, "pass ", 5), (uint8_t)atoi(val));
      uint8_t x[TK_PLAY_CAP], y[TK_PLAY_CAP];
      size_t xn = tk_play_encode(&pack, &play, x), yn = tk_play_encode(now, &play2, y);
      if (xn != yn || memcmp(x, y, xn)) play2.seq = play.seq + 1;
      printf("{\"expect\":");
      json_play(now, &play2);
      if (lossy >= 0) printf(",\"lossy\":%s", lossy ? "true" : "false");
      printf("}\n");
    } else if (!strncmp(line, "crc", 3)) {
      long n = unhex(arg, a, sizeof a);
      printf("{\"crc32\":\"%08x\"}\n", tk_crc32(0, a, (size_t)n));
    } else if (!strncmp(line, "wrap ", 5)) {
      long n = unhex(arg, a, sizeof a);
      uint8_t out[TK_WRAP_MAX];
      size_t len = tk_wrap(a, (size_t)n, out);
      printf("{\"wire\":\"");
      puthex(out, len);
      printf("\"}\n");
    } else if (!strncmp(line, "unwrap ", 7)) {
      long n = unhex(arg, a, sizeof a);
      static tk_unwrap_t u;
      uint8_t out[249];
      const char *sep = "";
      memset(&u, 0, sizeof u);
      printf("{\"frames\":[");
      for (long i = 0; i < n; i++) {
        size_t len = tk_unwrap_push(&u, a[i], out);
        if (!len) continue;
        printf("%s\"", sep);
        puthex(out, len);
        printf("\"");
        sep = ",";
      }
      printf("]}\n");
    } else {
      printf("{\"error\":\"unknown command\"}\n");
    }
    fflush(stdout);
  }
  return 0;
}
