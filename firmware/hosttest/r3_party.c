/* Party link: beacon bytes, replay, roster, timing, rest question, want bits.
 * Links core, ccm_host.c and kv_mem.c. Exit 0 when every check passes. */
#include <stdio.h>
#include <string.h>
#include "ccm_host.h"
#include "kv_mem.h"
#include "tk_box.h"

static int checks, failed;
#define CHECK(x, ...) do { checks++; if (!(x)) { failed++; printf("FAIL %d: ", __LINE__); printf(__VA_ARGS__); \
    printf("\n"); } } while (0)

#define MARA_KEY "03175cad55d9495954d13d143274eacc"
#define BRAM_KEY "b7ff0a0a2eebc700de5261d651e79dd8"

typedef struct { const char *key, *id; uint16_t epoch; uint32_t boot, count; const char *body, *frame; } vec_t;

/* P1 to P9 of PARTY-LINK.md 3.4 */
static const vec_t V[9] = {
  { MARA_KEY, "c31a2b", 0x5EED, 1, 1, "00001b00280005004d6172612056616c650000000000000000000000",
    "544b01c31a2bed5e0100000001000000095ecd431dd5d75e29197624284e1e17e78d6a0095c8ca27f4d60208c9cd8a4d2960d22d" },
  { MARA_KEY, "c33c4d", 0x1234, 7, 300, "01000000180000004272616d2054686f726e00000000000000000000",
    "544b01c33c4d3412070000002c0100007edb2c52739b75ec778f3e8451f8439413fb150b51bbcb4996e024c6746a9ca578db5e53" },
  { MARA_KEY, "c31a2b", 0x5EED, 1, 2, "08001b00280005004d6172612056616c650000000000000000000000",
    "544b01c31a2bed5e01000000020000005084d755ede6ad6880303aa5653aeaccdcba77dde69797e094af2b8b0ba72fdc74885305" },
  { MARA_KEY, "c35e6f", 0xFFFF, 0xFFFFFFFFu, 0xFFFFFFFFu, "0000e703e703e70357b7575757575757575757575757575757575757",
    "544b01c35e6ffffffffffffffffffffffe95f1621d1ffc728e1b582c1f02fab222b4706d0ed1e2573b55f32d17db5026da4e41b3" },
  { BRAM_KEY, "c31a2b", 0x5EED, 1, 1, "00001b00280005004d6172612056616c650000000000000000000000",
    "544b01c31a2bed5e0100000001000000bf68b513ed5b828b7c9647954c9fcafd5795c931fed8dde00ad489bb112281536ce63d36" },
  { MARA_KEY, "c31a2b", 0x5EED, 1, 3, "01750000280000004d6172612056616c650000000000000000000000",
    "544b01c31a2bed5e0100000003000000f3586060f03a2ed72d207ddc89e7b60b974c62decc09e041bdd59fbaa50441d6e4e4b5d1" },
  { MARA_KEY, "c31a2b", 0x5EED, 1, 4, "20751b00280005004d6172612056616c650000000000000000000000",
    "544b01c31a2bed5e01000000040000009a55a21cbfe4e36961621b215bdb262677756ff5012cda3bc05c9f494bb4280f12b84e0e" },
  { MARA_KEY, "c37a8b", 0x7777, 2, 1, "6000010001000000444d000000000000000000000000000000000000",
    "544b01c37a8b777702000000010000009cd99d41f4d54dc7e9738ab76b465c9bf33347d04036473d9125a86c2963d74e1f76642c" },
  { MARA_KEY, "c37a8b", 0x7777, 2, 2, "4000010001000000444d000000000000000000000000000000000000",
    "544b01c37a8b77770200000002000000c8d161f97469bf56f6aa9a0ccce6aef43ef51b74163cb07ab98c9a022b4f1f869912c783" },
};

static void unhex(const char *s, uint8_t *out, size_t n)
{
  for (size_t i = 0; i < n; i++) {
    unsigned v = 0;
    sscanf(s + 2 * i, "%2x", &v);
    out[i] = (uint8_t)v;
  }
}

static void frame(int p, uint8_t f[TK_BEACON_LEN]) { unhex(V[p - 1].frame, f, TK_BEACON_LEN); }

/* A party member with the MARA42 key; id ends in `id`. */
static void setup(tk_party_t *p, uint8_t id)
{
  memset(p, 0, sizeof *p);
  p->aead = ccm_host_ops();
  p->on = p->have_key = true;
  unhex(MARA_KEY, p->key, 16);
  p->id[0] = 0xC3;
  p->id[2] = id;
}

static bool rx(tk_party_t *p, int v, uint32_t t)
{
  uint8_t f[TK_BEACON_LEN];
  frame(v, f);
  return tk_party_rx(p, f, sizeof f, t);
}

/* One beacon from `from` with the given content, delivered to `to`. */
static bool tell(tk_party_t *to, tk_party_t *from, uint16_t epoch, uint8_t flags, uint8_t ini, uint16_t hp,
                 uint16_t max, uint16_t temp, const char *name, uint32_t t)
{
  uint8_t body[TK_BEACON_BODY], f[TK_BEACON_LEN];
  tk_party_body(body, flags, ini, hp, max, temp, (const uint8_t *)name, strlen(name));
  if (tk_party_next(from, epoch, body, true, t, f) != TK_BEACON_LEN) return false;
  return tk_party_rx(to, f, sizeof f, t);
}
#define SAY(from, flags, hp, t) tell(&me, from, 7, flags, 0, hp, 40, 0, "A", t)

static void vectors(void)
{
  static tk_party_t p;
  uint8_t body[TK_BEACON_BODY], out[TK_BEACON_LEN], want[TK_BEACON_LEN], key[16];
  for (int i = 0; i < 9; i++) {
    memset(&p, 0, sizeof p);
    p.aead = ccm_host_ops();
    unhex(V[i].key, p.key, 16);
    unhex(V[i].id, p.id, 3);
    p.boot = V[i].boot;
    p.count = V[i].count - 1u;
    unhex(V[i].body, body, sizeof body);
    unhex(V[i].frame, want, sizeof want);
    size_t n = tk_party_next(&p, V[i].epoch, body, true, 0, out);
    CHECK(n == TK_BEACON_LEN && !memcmp(out, want, n), "P%d encodes to other bytes", i + 1);
    /* the body builder gives the same bytes from the fields */
    uint8_t built[TK_BEACON_BODY];
    tk_party_body(built, body[0], body[1], (uint16_t)(body[2] | body[3] << 8), (uint16_t)(body[4] | body[5] << 8),
                  (uint16_t)(body[6] | body[7] << 8), body + 8, strnlen((const char *)body + 8, 20));
    CHECK(!memcmp(built, body, sizeof body), "P%d body", i + 1);
  }
  unhex(MARA_KEY, key, 16);
  CHECK(tk_party_tag(key) == 0xAE1C, "tag MARA42");
  unhex(BRAM_KEY, key, 16);
  CHECK(tk_party_tag(key) == 0xBD38, "tag BRAM42");

  setup(&p, 0);
  CHECK(rx(&p, 1, 10) && p.n == 1, "P1 read");
  const tk_member_t *m = &p.m[0];
  CHECK(!strcmp(m->name, "Mara Vale") && m->hp == 27 && m->hp_max == 40 && m->temp == 5 && !m->ini &&
        m->epoch == 0x5EED && m->boot == 1 && m->count == 1, "P1 fields");
  CHECK(rx(&p, 2, 10) && p.m[1].flags == TK_B_DOWN && !p.m[1].hp && !strcmp(p.m[1].name, "Bram Thorn"), "P2");
  CHECK(rx(&p, 4, 10) && p.m[2].hp == 999 && p.m[2].temp == 999 &&
        !strcmp(p.m[2].name, "W\xC2\xB7WWWWWWWWWWWWWWWWWW"), "P4");
  CHECK(rx(&p, 6, 20) && p.m[0].ini == 117 && !p.m[0].hp && p.m[0].fell, "P6");
  CHECK(rx(&p, 7, 30) && p.m[0].hp == 27 && !p.req, "P7 read, rest flag without DM ignored");
}

static void refusals(void)
{
  static tk_party_t p, q;
  uint8_t f[TK_BEACON_LEN + 1] = { 0 };
  int bad = 0;
  setup(&p, 0);
  for (int bit = 0; bit < TK_BEACON_LEN * 8; bit++) {
    frame(1, f);
    f[bit / 8] ^= (uint8_t)(1u << (bit % 8));
    if (tk_party_rx(&p, f, TK_BEACON_LEN, 10)) bad++;
  }
  CHECK(!bad && !p.n, "%d single bit flips accepted", bad);
  frame(1, f);
  CHECK(!tk_party_rx(&p, f, 51, 10) && !tk_party_rx(&p, f, 53, 10), "length");
  f[2] = 2;
  CHECK(!tk_party_rx(&p, f, TK_BEACON_LEN, 10), "version 2");
  CHECK(!rx(&p, 5, 10), "BRAM42 frame under MARA42");
  CHECK(rx(&p, 3, 10) && !rx(&p, 1, 20) && !rx(&p, 3, 20), "replay of P1 and P3");
  setup(&p, 0);
  unhex("c31a2b", p.id, 3);
  CHECK(!rx(&p, 1, 10), "own id");
  setup(&p, 0);
  p.have_key = false;
  CHECK(!rx(&p, 1, 10), "no code");
  setup(&p, 0);
  p.on = false;
  CHECK(!rx(&p, 1, 10), "not switched on");

  setup(&p, 0);
  setup(&q, 1);
  CHECK(!tell(&p, &q, 7, 0, 0, 41, 40, 0, "A", 1), "hp over maximum");
  CHECK(!tell(&p, &q, 7, 0, 0, 0, 0, 0, "A", 2), "maximum 0");
  CHECK(!tell(&p, &q, 7, 0, 0, 1, 1000, 0, "A", 3), "maximum 1000");
  CHECK(!tell(&p, &q, 7, 0, 0, 1, 40, 1000, "A", 4), "temp 1000");
  CHECK(!tell(&p, &q, 7, 0, 0, 1, 40, 0, "", 5), "empty name");
  CHECK(!p.n, "nothing was listed");
  CHECK(tell(&p, &q, 7, 0, 0, 1, 40, 0, "a\x01\xC3z", 6) && !strcmp(p.m[0].name, "a??z"), "odd bytes: %s", p.m[0].name);
  CHECK(tell(&p, &q, 7, 0, 79, 1, 40, 0, "A", 7) && !p.m[0].ini, "initiative byte 79 is none");
  CHECK(tell(&p, &q, 7, 0, 161, 1, 40, 0, "A", 8) && !p.m[0].ini, "initiative byte 161 is none");
  CHECK(tell(&p, &q, 7, 0, 80, 1, 40, 0, "A", 9) && p.m[0].ini == 80, "initiative -20");
  CHECK(tell(&p, &q, 7, 0, 160, 1, 40, 0, "A", 10) && p.m[0].ini == 160, "initiative 60");
}

static void roster(void)
{
  static tk_party_t me, o[11];
  uint8_t order[TK_ROSTER_MAX];
  setup(&me, 0);
  for (int i = 0; i < 11; i++) setup(&o[i], (uint8_t)(i + 1));
  for (int i = 0; i < 8; i++) CHECK(SAY(&o[i], 0, 20, 100u * (uint32_t)i), "member %d", i);
  CHECK(me.n == 8 && tk_party_near(&me, 800) == 8, "eight members");
  CHECK(!SAY(&o[8], 0, 20, 900) && me.n == 8, "nobody stale: the ninth is ignored");
  CHECK(!tell(&me, &o[9], 7, TK_B_DM | TK_B_ASK, 0, 1, 1, 0, "DM", 950) && !me.req,
        "a DM box with no place cannot ask");

  /* 3 leaves; 1 is silent longest: silent goes first, then the away one */
  CHECK(SAY(&o[2], TK_B_LEAVING, 20, 9000) && tk_member_away(&me.m[2]) && tk_member_stale(&me.m[2], 9000), "away");
  CHECK(SAY(&o[8], 0, 20, 10500) && me.n == 8 && me.m[0].id[2] == 2 && me.m[7].id[2] == 9, "silent one replaced");
  for (int i = 1; i < 9; i++) if (i != 2) SAY(&o[i], 0, 20, 20000);
  CHECK(SAY(&o[10], 0, 20, 20100) && me.n == 8 && me.m[7].id[2] == 11, "then the away one");

  /* stale, gone, away */
  setup(&me, 0);
  setup(&o[0], 1);
  setup(&o[1], 2);
  SAY(&o[0], 0, 20, 1000);
  SAY(&o[1], TK_B_LEAVING, 20, 1000);
  CHECK(!tk_member_stale(&me.m[0], 10999) && tk_member_stale(&me.m[0], 11000), "stale at 10 s");
  CHECK(!tk_member_away(&me.m[0]) && tk_party_near(&me, 1000) == 1, "silent has no away word");
  tk_party_prune(&me, 1000 + 30u * 60u * 1000u - 1);
  CHECK(me.n == 2, "both kept just before 30 min");
  tk_party_prune(&me, 1000 + 30u * 60u * 1000u);
  CHECK(me.n == 1 && me.m[0].id[2] == 2, "silent gone at 30 min");
  tk_party_prune(&me, 1000 + 6u * 3600u * 1000u - 1);
  CHECK(me.n == 1, "away kept just before 6 h");
  tk_party_prune(&me, 1000 + 6u * 3600u * 1000u);
  CHECK(!me.n, "away gone at 6 h");

  /* replay and epoch */
  setup(&me, 0);
  setup(&o[0], 1);
  SAY(&o[0], 0, 20, 0);
  CHECK(!tell(&me, &o[0], 8, 0, 0, 5, 40, 0, "A", 5000), "new epoch from a fresh member");
  CHECK(tell(&me, &o[0], 8, 0, 0, 5, 40, 0, "A", 10000), "new epoch from a stale member");
  o[0].boot = 1;
  o[0].count = 0;
  CHECK(tell(&me, &o[0], 8, 0, 0, 5, 40, 0, "A", 10100), "a new boot starts count again");
  o[0].boot = 0;
  o[0].count = 100;
  CHECK(!tell(&me, &o[0], 8, 0, 0, 5, 40, 0, "A", 10200), "an older boot");

  /* time wraps */
  setup(&me, 0);
  SAY(&o[1], 0, 20, 0xFFFFFF00u);
  CHECK(!tk_member_stale(&me.m[0], 0x100) && tk_member_stale(&me.m[0], 0x100 + 10000), "stale over the wrap");

  /* order: initiative first, highest first, ties as first heard; the DM box is not listed */
  setup(&me, 0);
  for (int i = 0; i < 6; i++) setup(&o[i], (uint8_t)(i + 1));
  static const uint8_t ini[5] = { 0, 110, 120, 110, 0 };
  for (int i = 0; i < 5; i++) tell(&me, &o[i], 7, 0, ini[i], 20, 40, 0, "A", 100);
  tell(&me, &o[5], 7, TK_B_DM, 0, 1, 1, 0, "DM", 100);
  int n = tk_party_list(&me, order);
  CHECK(n == 5 && me.n == 6 && tk_party_near(&me, 100) == 5, "DM keeps a place, is not listed or counted");
  CHECK(me.m[order[0]].id[2] == 3 && me.m[order[1]].id[2] == 2 && me.m[order[2]].id[2] == 4 &&
        me.m[order[3]].id[2] == 1 && me.m[order[4]].id[2] == 5, "initiative order");
  tk_party_forget(&me);
  CHECK(!me.n && !me.req && !tk_party_list(&me, order), "forget");
}

static void flash(void)
{
  static tk_party_t me, a, b;
  setup(&me, 0);
  setup(&a, 1);
  setup(&b, 2);
  SAY(&a, 0, 20, 0);
  SAY(&a, TK_B_DOWN, 0, 1000);
  CHECK(tk_member_flashing(&me.m[0], 1000) && tk_member_flashing(&me.m[0], 10999), "flashes for 10 s");
  SAY(&a, TK_B_DOWN, 0, 9000);
  CHECK(!tk_member_flashing(&me.m[0], 11000), "and no longer, however fresh");
  SAY(&b, TK_B_DOWN, 0, 1000);
  CHECK(!tk_member_flashing(&me.m[1], 1000), "first heard down does not flash");
  SAY(&a, 0, 5, 12000);
  SAY(&a, TK_B_DOWN, 0, 13000);
  SAY(&a, 0, 1, 13500);
  CHECK(!tk_member_flashing(&me.m[0], 13500), "a heal stops it");
  SAY(&a, TK_B_DOWN, 0, 14000);
  SAY(&a, TK_B_DOWN | TK_B_LEAVING, 0, 14500);
  SAY(&a, TK_B_DOWN, 0, 15000);
  CHECK(!tk_member_flashing(&me.m[0], 15000), "going stale stops it for good");
}

static void rest_request(void)
{
  static tk_party_t me;
  setup(&me, 0);
  CHECK(rx(&me, 7, 10) && !me.req, "P7: no DM flag, no request");
  CHECK(rx(&me, 8, 100) && me.req && !me.req_shown, "P8 asks");
  me.req_shown = true;
  tk_party_prune(&me, 10099);
  CHECK(me.req && me.req_shown, "kept for 10 s");
  tk_party_prune(&me, 10100);
  CHECK(!me.req, "forgotten after 10 s of silence");
  setup(&me, 0);
  rx(&me, 8, 100);
  CHECK(!rx(&me, 8, 200), "a replayed request is refused");
  CHECK(rx(&me, 9, 300) && !me.req, "P9 ends it");
  CHECK(!rx(&me, 8, 400) && !me.req, "P8 after P9 is a replay");
}

/* ---- sending ---- */

static size_t due(tk_party_t *p, const uint8_t *body, uint32_t t)
{
  uint8_t f[TK_BEACON_LEN];
  return tk_party_next(p, 1, body, false, t, f);
}

/* The first time from `from` at which a beacon is due, in 1 ms steps. */
static uint32_t next_at(tk_party_t *p, const uint8_t *body, uint32_t from)
{
  for (uint32_t t = from; t - from < 5000; t++)
    if (due(p, body, t)) return t;
  return 0;
}

static void schedule(uint32_t start, uint8_t id)
{
  static tk_party_t p;
  uint8_t a[TK_BEACON_BODY], b[TK_BEACON_BODY];
  setup(&p, id);
  tk_party_body(a, 0, 0, 27, 40, 5, (const uint8_t *)"Mara Vale", 9);
  tk_party_body(b, 0, 0, 20, 40, 0, (const uint8_t *)"Mara Vale", 9);
  CHECK(due(&p, a, start) == TK_BEACON_LEN && p.count == 1, "the first goes at once");
  CHECK(next_at(&p, a, start + 1) == start + 150, "repeat at 150");
  CHECK(next_at(&p, a, start + 151) == start + 400, "repeat at 400");
  uint32_t last = start + 400;
  for (int i = 0; i < 40; i++) {
    uint32_t gap = 2000u + ((p.count * 37u + id) & 255u);
    uint32_t at = next_at(&p, a, last + 1);
    CHECK(at - last == gap, "gap %u, expected %u", (unsigned)(at - last), (unsigned)gap);
    last = at;
  }
  CHECK(due(&p, b, last + 40) == 0 && next_at(&p, b, last + 41) == last + 100, "never closer than 100 ms");
  CHECK(next_at(&p, b, last + 101) == last + 250 && next_at(&p, b, last + 251) == last + 500, "change repeats");
  CHECK(due(&p, a, last + 700) && next_at(&p, a, last + 701) == last + 850, "a second change restarts them");
}

/* A stand-in for the two sealing functions: records what it is given, can be told to fail. */
typedef struct { bool fail; uint8_t nonce[13], aad[16]; size_t aad_n, n; int calls; } double_t_;
static bool d_seal(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
                   const uint8_t *in, size_t n, uint8_t *out, uint8_t tag[8])
{
  double_t_ *d = ctx;
  (void)key;
  d->calls++;
  d->aad_n = aad_n;
  d->n = n;
  memcpy(d->nonce, nonce, 13);
  memcpy(d->aad, aad, aad_n < 16 ? aad_n : 16);
  memcpy(out, in, n);
  memset(tag, 0xAB, 8);
  return !d->fail;
}
static bool d_open(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
                   const uint8_t *in, size_t n, uint8_t *out, const uint8_t tag[8])
{
  (void)ctx; (void)key; (void)nonce; (void)aad; (void)aad_n;
  memcpy(out, in, n);
  return tag[0] == 0xAB;
}

static void sealing_interface(void)
{
  static tk_party_t p;
  static double_t_ d;
  uint8_t body[TK_BEACON_BODY], f[TK_BEACON_LEN];
  setup(&p, 1);
  p.aead.ctx = &d;
  p.aead.seal = d_seal;
  p.aead.open = d_open;
  p.boot = 9;
  tk_party_body(body, 0, 0, 1, 2, 0, (const uint8_t *)"A", 1);
  CHECK(tk_party_next(&p, 0x1234, body, true, 0, f) == TK_BEACON_LEN, "sealed");
  CHECK(!memcmp(d.nonce, f + 3, 13) && !memcmp(d.aad, f, 16) && d.aad_n == 16 && d.n == 28, "nonce and aad");
  CHECK(!memcmp(f + 16, body, 28) && f[44] == 0xAB && f[51] == 0xAB, "body and tag placed");
  d.fail = true;
  CHECK(!tk_party_next(&p, 0x1234, body, true, 10, f) && p.count == 2 && p.sent_at == 10,
        "a failed seal still counts as taken");
}

/* ---- want bits and pauses, through the box ---- */

static uint16_t rnd(void) { return 4; }

static void wants(void)
{
  static kv_mem_t mem;
  static tk_box_t box;
  static const tk_cfg_t cfg = { 5000, true, false, false, 0, 0 };
  static const uint8_t id[3] = { 0xC3, 0x00, 0x01 };
  tk_aead_t aead = ccm_host_ops();
  uint8_t v[24], out[TK_BEACON_LEN];
  unsigned both = TK_W_PARTY | TK_W_PARTY_RX;
  uint32_t t = 0;
  kv_mem_init(&mem);
  tk_kv_t kv = kv_mem_ops(&mem);

  tk_box_init(&box, &kv, rnd, &cfg, t); /* no code, no character */
  tk_box_party_init(&box, id, &aead);
  tk_box_window(&box, 0, t);
  tk_box_poll(&box, false, false, t += 20);
  CHECK(!(tk_box_want(&box) & both) && !tk_box_party_tx(&box, out), "no code: radio never wanted");

  /* a DM box with a code needs no character */
  v[0] = 1;
  CHECK(tk_store_put(&box.store, "rol", v, 1), "role stored");
  unhex(MARA_KEY, v, 16);
  CHECK(tk_store_put(&box.store, "pty", v, 16), "key stored");
  tk_box_init(&box, &kv, rnd, &cfg, t);
  tk_box_party_init(&box, id, &aead);
  tk_box_poll(&box, false, false, t += 20);
  CHECK((tk_box_want(&box) & both) == both, "DM box sends and listens");
  CHECK(!tk_box_party_tx(&box, out), "and says nothing until it asks");

  tk_box_window(&box, 60000, t);
  tk_box_poll(&box, false, false, t += 20);
  CHECK(!(tk_box_want(&box) & TK_W_PARTY_RX) && !(tk_box_want(&box) & TK_W_PARTY), "paused while the window is open");
  tk_box_party_rx(&box, out, 0, t);
  uint8_t f[TK_BEACON_LEN];
  frame(1, f);
  tk_box_party_rx(&box, f, sizeof f, t);
  CHECK(!box.party.n, "nothing is read while paused");
  tk_box_window(&box, 0, t);
  tk_box_poll(&box, false, false, t += 20);
  CHECK((tk_box_want(&box) & both) == both, "back when it closes");
  tk_box_party_rx(&box, f, sizeof f, t);
  CHECK(box.party.n == 1, "and reads again");

  tk_box_connect(&box, TK_BLE, 244, t);
  tk_box_poll(&box, false, false, t += 20);
  CHECK(!(tk_box_want(&box) & both) && !tk_box_party_tx(&box, out), "paused while Bluetooth is connected");
  tk_box_disconnect(&box, TK_BLE, t);
  tk_box_poll(&box, false, false, t += 20);
  CHECK((tk_box_want(&box) & both) == both, "back after the disconnect");
  tk_box_connect(&box, TK_USB, 244, t);
  tk_box_poll(&box, false, false, t += 20);
  CHECK((tk_box_want(&box) & both) == both, "a USB session does not pause it");
}

int main(void)
{
  vectors();
  refusals();
  roster();
  flash();
  rest_request();
  schedule(1000, 0x2B);
  schedule(0xFFFFFE00u, 0); /* over the time wrap */
  sealing_interface();
  wants();
  printf("r3_party %d/%d\n", checks - failed, checks);
  return failed ? 1 : 0;
}
