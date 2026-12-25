/* Positions and wording from the prototype's drawLedger; 22 px text is drawn at 20. */
#include <string.h>
#include "tk_box.h"
#include "tk_rules.h"

#define WHITE 0xE8E6E0u
#define MUTED 0x8A8A85u
#define AMBER 0xFFB020u
#define RED 0xFF5A4Fu
#define GREEN 0x4CD97Bu
#define CYAN 0x4FC3F7u
#define LABEL 0xB8B6B0u
#define BLACK 0x000000u
#define LINE 0x2C2C30u
#define TRACK 0x26262Au
#define BASEFILL 0x7A2A26u
#define TOASTBG 0x1F3A4Au
#define SELBG 0x242428u

enum { LEFT, CENTRE, RIGHT };

/* -Os would fold every screen into one large stack frame */
#define TK_NOINLINE __attribute__((noinline))

static tk_cmd_t *add(tk_view_t *v, tk_op_t op, int x, int y, int w, int h, uint32_t rgb)
{
  static tk_cmd_t spare;
  tk_cmd_t *c = &spare;
  if (v->n < TK_VIEW_MAX) c = &v->c[v->n++];
  else v->overflow = true;
  memset(c, 0, sizeof *c);
  c->op = (uint8_t)op;
  c->x = (int16_t)x;
  c->y = (int16_t)y;
  c->w = (int16_t)w;
  c->h = (int16_t)h;
  c->rgb = rgb;
  return c;
}

static void rect(tk_view_t *v, int x, int y, int w, int h, uint32_t rgb)
{
  if (w > 0 && h > 0) add(v, TK_D_RECT, x, y, w, h, rgb);
}

/* Cuts by pixels to `max` (0: the panel), then places. Returns the width. */
static int text(tk_view_t *v, const char *s, int x, int y, tk_font_id_t font, uint32_t rgb, int align, int max)
{
  char cut[40] = { 0 }; /* copied whole into the draw list, which is compared by bytes */
  tk_put_str(cut, cut + sizeof cut, s);
  int limit = max > 0 && max < 162 ? max : 162;
  int w = tk_text_w(font, cut);
  while (w > limit && cut[0]) {
    size_t n = strlen(cut) - 1;
    while (n && ((uint8_t)cut[n] & 0xC0) == 0x80) n--;
    cut[n] = 0;
    w = tk_text_w(font, cut);
  }
  int left = align == CENTRE ? x - w / 2 : align == RIGHT ? x - w : x;
  if (left < 4 || left + w > 166) v->overflow = true;
  tk_cmd_t *c = add(v, TK_D_TEXT, left, y, w, 0, rgb);
  c->font = (uint8_t)font;
  memcpy(c->text, cut, sizeof cut);
  return w;
}

static void pips(tk_view_t *v, int x, int y, int pitch, int n, int full, int pending, bool square, uint32_t rgb)
{
  tk_cmd_t *c = add(v, TK_D_PIPS, x, y, pitch, 0, rgb);
  c->n = (uint8_t)n;
  c->full = (uint8_t)full;
  c->pending = (uint8_t)pending;
  c->square = square;
}

static char *num(char *o, const char *end, int32_t n) { return tk_put_num(o, end, n, false); }

/* "a<sep>b" */
static void two(char *out, size_t cap, int a, const char *sep, int b)
{
  char *o = num(out, out + cap, a);
  o = tk_put_str(o, out + cap, sep);
  num(o, out + cap, b);
}

/* ---- names ---- */
static void res_label(const tk_char_t *c, int kind, int i, char out[24])
{
  char *o = out, *end = out + 24;
  if (kind == TK_ROW_SLOT) { o = tk_put_str(o, end, "Slot "); num(o, end, i + 1); }
  else if (kind == TK_ROW_PACT) tk_put_str(o, end, "Pact");
  else if (kind == TK_ROW_RES) tk_text(c->bytes, c->pack.res[i].label, out, 24);
  else if (kind == TK_ROW_HD) {
    if (c->pack.n_hd > 1) { o = tk_put_str(o, end, "Hit d"); num(o, end, c->pack.hd[i].die); }
    else tk_put_str(o, end, "Hit dice");
  } else tk_put_str(o, end, "UNDO");
}

static void res_value(const tk_char_t *c, const tk_play_t *p, int kind, int i, int *left, int *max)
{
  int spent = 0;
  *max = 0;
  if (kind == TK_ROW_SLOT) { *max = c->pack.slots[i]; spent = p->slots[i]; }
  else if (kind == TK_ROW_PACT) { *max = c->pack.pact_max; spent = p->pact; }
  else if (kind == TK_ROW_RES) { *max = c->pack.res[i].max; spent = p->res[i]; }
  else if (kind == TK_ROW_HD) { *max = c->pack.hd[i].max; spent = p->hd[i]; }
  *left = *max - spent;
}

static uint32_t band(const tk_pack_t *pk, int hp, const char **word)
{
  *word = "";
  if (hp == 0) { *word = "DOWN"; return RED; }
  if (hp * 4 <= pk->hp_max) { *word = "LOW"; return RED; }
  if (hp * 2 <= pk->hp_max) { *word = "HURT"; return AMBER; }
  return WHITE;
}

static TK_NOINLINE void hints(tk_view_t *v, const char *a, const char *b, const char *toast)
{
  rect(v, 0, 274, 170, 46, BLACK);
  rect(v, 4, 275, 162, 1, LINE);
  text(v, a, 85, 295, TK_F_B20, WHITE, CENTRE, 0);
  if (toast) {
    rect(v, 4, 297, 162, 23, TOASTBG);
    text(v, toast, 85, 316, TK_F_B20, WHITE, CENTRE, 0);
  } else text(v, b, 85, 316, TK_F_R20, MUTED, CENTRE, 0);
}

static void toast_box(tk_view_t *v, const char *s, int y)
{
  rect(v, 4, y, 162, 28, TOASTBG);
  text(v, s, 85, y + 21, TK_F_B20, WHITE, CENTRE, 0);
}

/* ---- main screen ---- */
typedef struct {
  const char *title, *line1, *line2, *toast;
  char delta[8], was[16];
  uint32_t title_rgb, delta_rgb;
  bool pending;
  int drain; /* bar width, 0 none */
} main_t;

/* "in 17" in amber at x, only if it ends before `limit`. */
static void initiative(tk_view_t *v, const tk_play_t *p, int x, int y, int limit)
{
  char s[12], *o = tk_put_str(s, s + sizeof s, "in ");
  if (!p->ini) return;
  num(o, s + sizeof s, p->ini - 100);
  if (x + tk_text_w(TK_F_R20, s) <= limit) text(v, s, x, y, TK_F_R20, AMBER, LEFT, 0);
}

static void conc_tag(tk_view_t *v, const tk_play_t *p)
{
  if (!p->conc) return;
  rect(v, 148, 26, 18, 18, CYAN);
  text(v, "C", 157, 42, TK_F_B20, BLACK, CENTRE, 0);
}

/* The name in the header, or the battery warning at 15 percent and below. `word` is the state word at
 * the right: a name is cut at `max`; the warning is never cut and goes small if it would meet the word. */
static void header(tk_view_t *v, const tk_box_t *b, const char *word, int max)
{
  char s[40], *end = s + sizeof s;
  tk_font_id_t font = TK_F_B20;
  if (!b->on_usb && b->batt >= 0 && b->batt <= 15) {
    char *o = tk_put_str(s, end, "BATT ");
    o = num(o, end, b->batt);
    tk_put_str(o, end, "%");
    if (*word) {
      max = 159 - tk_text_w(TK_F_B20, word); /* x 6, the word ends at 165 */
      if (tk_text_w(TK_F_B20, s) > max) font = TK_F_R20;
    }
  } else tk_text(b->ch.bytes, b->ch.pack.name, s, sizeof s);
  text(v, s, 6, 21, font, WHITE, LEFT, max);
}

static TK_NOINLINE void hero(tk_view_t *v, const tk_box_t *b, const tk_play_t *p, const main_t *m)
{
  const tk_pack_t *pk = &b->ch.pack;
  const char *word;
  uint32_t colour = band(pk, p->hp, &word);
  char s[40], *end = s + sizeof s, *o;
  if (m->title) text(v, m->title, 6, 21, TK_F_B20, m->title_rgb, LEFT, 110);
  else header(v, b, word, *word ? 96 : 156);
  if (*word) text(v, word, 165, 21, TK_F_B20, colour, RIGHT, 0);
  num(s, end, p->hp);
  text(v, s, 85, 110, p->hp > 99 ? TK_F_H90 : TK_F_H104, colour, CENTRE, 0);
  if (m->pending) {
    text(v, m->delta, 8, 145, TK_F_B28, m->delta_rgb, LEFT, 80);
    text(v, m->was, 162, 144, TK_F_R20, MUTED, RIGHT, 74);
  } else {
    int left_w;
    if (p->hp == 0 && p->death[1] >= 3) tk_put_str(s, end, "DEAD");
    else if (p->hp == 0 && p->death[0] >= 3) tk_put_str(s, end, "STABLE");
    else { o = tk_put_str(s, end, "of "); num(o, end, pk->hp_max); }
    left_w = text(v, s, 8, 142, TK_F_R20, MUTED, LEFT, 0);
    int limit = 162;
    if (p->temp) {
      o = tk_put_str(s, end, "+");
      o = num(o, end, p->temp);
      tk_put_str(o, end, " temp");
      if (8 + left_w + 4 + tk_text_w(TK_F_R20, s) > 162) { o = tk_put_str(s, end, "+"); num(o, end, p->temp); }
      limit = 162 - text(v, s, 162, 142, TK_F_R20, CYAN, RIGHT, 0) - 4;
    }
    initiative(v, p, 8 + left_w + 8, 142, limit);
  }
}

static TK_NOINLINE void bar(tk_view_t *v, const tk_pack_t *pk, const tk_play_t *shown, const tk_play_t *base,
                uint32_t colour)
{
  const int W = 154;
  int max = pk->hp_max;
  int fill = (W * shown->hp * 2 + max) / (2 * max);
  int base_fill = (W * base->hp * 2 + max) / (2 * max);
  rect(v, 8, 152, W, 10, TRACK);
  if (base_fill > fill) rect(v, 8 + fill, 152, base_fill - fill, 10, BASEFILL);
  rect(v, 8, 152, fill, 10, colour == WHITE ? GREEN : colour);
  if (shown->temp) {
    int tw = (W * shown->temp * 2 + max) / (2 * max);
    rect(v, 8 + fill, 152, tw < W - fill ? tw : W - fill, 10, CYAN);
    if (fill >= W) rect(v, 8, 159, tw < W ? tw : W, 3, CYAN);
  }
  rect(v, 8 + W / 4, 152, 1, 10, BLACK);
  rect(v, 8 + W / 2, 152, 1, 10, BLACK);
}

static TK_NOINLINE void stats(tk_view_t *v, const tk_pack_t *pk)
{
  char s[8], *end = s + sizeof s;
  text(v, "AC", 8, 192, TK_F_R20, MUTED, LEFT, 0);
  if (pk->has & TK_HAS_AC) num(s, end, pk->ac);
  else tk_put_str(s, end, "--");
  text(v, s, 38, 193, TK_F_B28, WHITE, LEFT, 0);
  if (pk->has & TK_HAS_DC) {
    text(v, "DC", 92, 192, TK_F_R20, MUTED, LEFT, 0);
    num(s, end, pk->dc);
    text(v, s, 122, 193, TK_F_B28, WHITE, LEFT, 0);
  } else {
    text(v, "INIT", 78, 192, TK_F_R20, MUTED, LEFT, 0);
    if (pk->has & TK_HAS_INIT) tk_put_num(s, end, pk->init, true);
    else tk_put_str(s, end, "--");
    /* a two digit initiative is drawn smaller to stay clear of the label */
    text(v, s, 164, 193, strlen(s) > 2 ? TK_F_B20 : TK_F_B28, WHITE, RIGHT, 0);
  }
  rect(v, 8, 200, 154, 1, LINE);
}

static TK_NOINLINE void main_pools(tk_view_t *v, const tk_box_t *b, const tk_play_t *shown, bool toast)
{
  static tk_row_t rows[TK_ROWS_MAX]; /* scratch, off the stack */
  int n = tk_ledger_rows(&b->ch.pack, rows), k = 0;
  for (int i = 0; i < n && k < 2; i++) {
    int kind = rows[i].kind, left, max;
    char label[24], value[12];
    if (kind != TK_ROW_SLOT && kind != TK_ROW_PACT && kind != TK_ROW_RES) continue;
    int y = 226 + k * 28;
    if (k++ == 1 && toast) break;
    res_label(&b->ch, kind, rows[i].index, label);
    res_value(&b->ch, shown, kind, rows[i].index, &left, &max);
    if (max <= 5) {
      text(v, label, 8, y, TK_F_R20, LABEL, LEFT, 140 - max * 16 + 2);
      pips(v, 156 - (max - 1) * 16, y - 7, 16, max, left, 0, false, WHITE);
    } else {
      two(value, sizeof value, left, "/", max);
      int w = text(v, value, 162, y, TK_F_B20, WHITE, RIGHT, 0);
      text(v, label, 8, y, TK_F_R20, LABEL, LEFT, 148 - w);
    }
  }
}

/* At 0 HP (committed) with nothing pending but a save: the whole screen is the saves. */
static TK_NOINLINE void death_screen(tk_view_t *v, const tk_box_t *b, const tk_play_t *shown, const main_t *m)
{
  const tk_play_t *base = &b->ch.play;
  if (m->title) text(v, m->title, 6, 21, TK_F_B20, m->title_rgb, LEFT, 96);
  else header(v, b, "DOWN", 96);
  text(v, "DOWN", 165, 21, TK_F_B20, RED, RIGHT, 0);
  if (shown->death[1] >= 3) text(v, "DEAD", 85, 60, TK_F_B28, RED, CENTRE, 0);
  else if (shown->death[0] >= 3) text(v, "STABLE", 85, 60, TK_F_B28, WHITE, CENTRE, 0);
  else text(v, "roll a d20", 85, 60, TK_F_B20, MUTED, CENTRE, 0);
  for (int i = 0; i < 2; i++) {
    int full = shown->death[i], was = base->death[i];
    text(v, i ? "FAIL" : "PASS", 8, i ? 186 : 100, TK_F_B20, MUTED, LEFT, 0);
    pips(v, 43, i ? 214 : 128, 42, 3, full, full > was ? full - was : 0, i != 0, i ? RED : GREEN);
    v->c[v->n - 1].h = 34;
  }
}

static TK_NOINLINE void notice(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  char s[16], *o = tk_put_str(s, s + sizeof s, "CON DC ");
  num(o, s + sizeof s, b->ledger.dc);
  bool lit = !(((t - b->ledger.dc_at) / 400) & 1);
  rect(v, 4, 168, 162, 30, lit ? AMBER : BLACK);
  text(v, s, 85, 192, tk_text_w(TK_F_B28, s) <= 162 ? TK_F_B28 : TK_F_B20, lit ? BLACK : AMBER, CENTRE, 0);
}

static TK_NOINLINE void view_main(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  const tk_ledger_t *s = &b->ledger;
  const tk_play_t *base = &b->ch.play;
  static main_t m;
  static char undo_line[40];
  tk_play_t shown;
  memset(&m, 0, sizeof m);
  tk_ledger_shown(s, &shown);
  m.title_rgb = m.delta_rgb = WHITE;
  bool saves = !base->hp && (!s->pend || s->target == TK_P_PASS || s->target == TK_P_FAIL);
  if (s->pend) {
    static const char *const names[] = { "DAMAGE", "HEAL", "TEMP HP", "PASS", "FAIL" };
    int minus = s->target == TK_P_DAMAGE || s->target == TK_P_FAIL;
    uint32_t wait = s->target == TK_P_TEMP ? 2500 : 1200, gone = t - s->idle_since;
    m.pending = true;
    m.title = names[s->target];
    m.title_rgb = m.delta_rgb = s->target == TK_P_TEMP ? CYAN : minus ? RED : GREEN;
    tk_put_num(m.delta, m.delta + sizeof m.delta, minus ? -(int32_t)s->n : s->n, true);
    if (s->target == TK_P_TEMP) num(tk_put_str(m.was, m.was + 16, "temp "), m.was + 16, base->temp);
    else if (s->target == TK_P_PASS || s->target == TK_P_FAIL) tk_put_str(m.was, m.was + 16, "save");
    else num(tk_put_str(m.was, m.was + 16, "was "), m.was + 16, base->hp);
    m.drain = gone >= wait ? 0 : (int)(154 * (wait - gone) / wait);
    m.line1 = s->target == TK_P_HEAL ? "both: to temp" : s->target == TK_P_PASS ? "both: to heal" : "both: drop";
    m.line2 = s->hold ? "other: add ones" : minus ? "+ steps back" : "- steps back";
  } else {
    if (s->has_toast) m.toast = s->toast;
    if (tk_ledger_fresh_undo(s, t)) {
      uint32_t gone = t - s->fresh_at;
      char *o = tk_put_str(undo_line, undo_line + sizeof undo_line, "both: undo ");
      tk_put_str(o, undo_line + sizeof undo_line, s->hist.e[s->hist.n - 1].label);
      m.line1 = tk_text_w(TK_F_B20, undo_line) <= 160 ? undo_line : "both: undo";
      m.drain = (int)(154u * (s->cfg.undo_ms - gone) / s->cfg.undo_ms);
      m.delta_rgb = AMBER;
    } else m.line1 = "both: pools";
    if (base->hp) m.line2 = "hold both: rest";
    else m.line2 = base->death[1] >= 3 ? "+ heals 1" : base->death[0] >= 3 ? "- fail  + heals 1" : "- fail  + pass";
  }
  if (saves) death_screen(v, b, &shown, &m);
  else {
    const char *word;
    hero(v, b, &shown, &m);
    bar(v, &b->ch.pack, &shown, base, band(&b->ch.pack, shown.hp, &word));
    stats(v, &b->ch.pack);
    main_pools(v, b, &shown, m.toast != NULL);
    conc_tag(v, &shown);
  }
  if (m.toast) toast_box(v, m.toast, 246);
  if (s->dc && !s->pend) notice(v, b, t);
  rect(v, 8, 267, m.drain, 6, m.delta_rgb);
  hints(v, m.line1, m.line2, NULL);
}

/* The resting face: the portrait, shown while the main screen is dim. */
static TK_NOINLINE void view_face(tk_view_t *v, const tk_box_t *b)
{
  const tk_play_t *p = &b->ch.play;
  const tk_pack_t *pk = &b->ch.pack;
  const char *word;
  uint32_t colour = band(pk, p->hp, &word);
  char s[40], *end = s + sizeof s;
  tk_cmd_t *c = add(v, TK_D_IMAGE, 21, 24, TK_ART_SIDE, TK_ART_SIDE, 0);
  c->n = b->art.serial;
  tk_text(b->ch.bytes, pk->name, s, sizeof s);
  text(v, s, 85, 182, TK_F_B20, WHITE, CENTRE, 0);
  two(s, sizeof s, p->hp, "/", pk->hp_max);
  text(v, s, 85, 218, TK_F_B28, colour, CENTRE, 0);
  rect(v, 8, 230, 154, 10, TRACK);
  rect(v, 8, 230, (154 * p->hp * 2 + pk->hp_max) / (2 * pk->hp_max), 10, colour == WHITE ? GREEN : colour);
  int limit = 162;
  if (p->temp) {
    char *o = tk_put_str(s, end, "+");
    o = num(o, end, p->temp);
    tk_put_str(o, end, " temp");
    limit = 162 - text(v, s, 162, 264, TK_F_R20, CYAN, RIGHT, 0) - 4;
  }
  initiative(v, p, 8, 264, limit);
  conc_tag(v, p);
}

/* ---- pools page ---- */
static TK_NOINLINE void view_pools(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  const tk_ledger_t *s = &b->ledger;
  const tk_play_t *p = &b->ch.play;
  static tk_row_t rows[TK_ROWS_MAX]; /* scratch, off the stack */
  int n = tk_ledger_rows(&b->ch.pack, rows), sel = s->row;
  const char *word;
  uint32_t colour = band(&b->ch.pack, p->hp, &word);
  static char str[40];
  char *end = str + sizeof str;
  two(tk_put_str(str, end, "HP "), sizeof str - 3, p->hp, "/", b->ch.pack.hp_max);
  text(v, str, 6, 23, TK_F_B20, colour, LEFT, *word ? 100 : 156);
  if (*word) text(v, word, 165, 23, TK_F_B20, colour, RIGHT, 0);
  int first = sel - 4;
  if (first > n - 5) first = n - 5;
  if (first < 0) first = 0;
  for (int k = 0; k < 5 && first + k < n; k++) {
    int i = first + k, y = 32 + k * 48, kind = rows[i].kind, left, max;
    char label[24], value[12];
    if (i == sel) { rect(v, 0, y, 170, 47, SELBG); rect(v, 0, y, 4, 47, WHITE); }
    res_label(&b->ch, kind, rows[i].index, label);
    text(v, label, 8, y + 21, TK_F_B20, WHITE, LEFT, 108);
    if (kind == TK_ROW_UNDO) {
      if (s->hist.n) tk_put_str(tk_put_str(str, end, "last: "), end, s->hist.e[s->hist.n - 1].label);
      else tk_put_str(str, end, "nothing");
      text(v, str, 8, y + 43, TK_F_R20, MUTED, LEFT, 156);
      continue;
    }
    res_value(&b->ch, p, kind, rows[i].index, &left, &max);
    two(value, sizeof value, left, "/", max);
    text(v, value, 164, y + 21, TK_F_B20, WHITE, RIGHT, 0);
    if (max <= 8) pips(v, 16, y + 35, 18, max, left, 0, false, WHITE);
  }
  if (first + 5 < n) rect(v, 160, 270, 6, 3, MUTED);
  bool undo = rows[sel].kind == TK_ROW_UNDO;
  /* "both: next" for 2 s after a press, then in turn with the way to Tools */
  hints(v, undo ? "- undo it" : "- spend  + back", ((t - s->pools_at) / 2000) & 1 ? "hold +: tools" : "both: next",
        s->has_toast ? s->toast : NULL);
}

/* ---- rest sheet ---- */
#define DIFF_MAX 30
#define DIFF_LINE 32 /* a 23 byte label and two numbers */
typedef struct { char line[DIFF_MAX][DIFF_LINE]; int n; } diff_t;

static void diff_add(diff_t *d, const char *label, int a, int b)
{
  if (a == b || d->n >= DIFF_MAX) return;
  char *o = d->line[d->n++], *end = o + DIFF_LINE;
  o = tk_put_str(o, end, label);
  o = tk_put_str(o, end, " ");
  o = num(o, end, a);
  o = tk_put_str(o, end, ">");
  num(o, end, b);
}

/* What the rest would change, drawn as at most `limit` lines; returns the next baseline. */
static TK_NOINLINE int changes(tk_view_t *v, const tk_box_t *bx, bool is_long, int y, int limit)
{
  static diff_t d;
  const tk_play_t *a = &bx->ch.play;
  const tk_pack_t *pk = &bx->ch.pack;
  tk_play_t after = *a;
  char label[24];
  int left, left2, max;
  d.n = 0;
  tk_rest(pk, &after, is_long);
  diff_add(&d, "HP", a->hp, after.hp);
  diff_add(&d, "Temp", a->temp, after.temp);
  for (int i = 0; i < 9; i++)
    if (pk->slots[i]) {
      res_label(&bx->ch, TK_ROW_SLOT, i, label);
      diff_add(&d, label, pk->slots[i] - a->slots[i], pk->slots[i] - after.slots[i]);
    }
  if (pk->pact_max) diff_add(&d, "Pact", pk->pact_max - a->pact, pk->pact_max - after.pact);
  for (int i = 0; i < pk->n_res; i++) {
    res_label(&bx->ch, TK_ROW_RES, i, label);
    res_value(&bx->ch, a, TK_ROW_RES, i, &left, &max);
    res_value(&bx->ch, &after, TK_ROW_RES, i, &left2, &max);
    diff_add(&d, label, left, left2);
  }
  for (int i = 0; i < pk->n_hd; i++) {
    if (pk->n_hd > 1) num(tk_put_str(label, label + 24, "d"), label + 24, pk->hd[i].die);
    else tk_put_str(label, label + 24, "Dice");
    diff_add(&d, label, pk->hd[i].max - a->hd[i], pk->hd[i].max - after.hd[i]);
  }
  if (!d.n) {
    text(v, "no change", 14, y, TK_F_R20, WHITE, LEFT, 150);
    return y + 21;
  }
  int show = d.n > limit ? limit - 1 : d.n;
  for (int i = 0; i < show; i++) text(v, d.line[i], 14, y + i * 21, TK_F_R20, WHITE, LEFT, 150);
  if (d.n > limit) {
    char *o = tk_put_str(label, label + 24, "+");
    o = num(o, label + 24, d.n - show);
    tk_put_str(o, label + 24, " more");
    text(v, label, 14, y + show * 21, TK_F_R20, WHITE, LEFT, 150);
    show++;
  }
  return y + show * 21;
}

/* "dice 4d10+12"; several die sizes wrap to a second line. */
static TK_NOINLINE void dice_lines(tk_view_t *v, const tk_box_t *b)
{
  const tk_pack_t *pk = &b->ch.pack;
  char line[2][40] = { "", "" }, one[16];
  int at = 0;
  tk_put_str(line[0], line[0] + 40, "dice");
  for (int i = 0; i < pk->n_hd; i++) {
    int left = pk->hd[i].max - b->ch.play.hd[i];
    char *o = one, *end = one + sizeof one;
    if (!left) continue;
    o = num(o, end, left);
    o = tk_put_str(o, end, "d");
    o = num(o, end, pk->hd[i].die);
    if (pk->has & TK_HAS_HD_MOD) {
      int bonus = left * pk->hd_mod;
      if (bonus >= 0) o = tk_put_str(o, end, "+");
      num(o, end, bonus);
    }
    if (tk_text_w(TK_F_R20, line[at]) + tk_text_w(TK_F_R20, one) + 6 > 156 && !at) at = 1;
    o = line[at] + strlen(line[at]);
    if (*line[at]) o = tk_put_str(o, line[at] + 40, " ");
    tk_put_str(o, line[at] + 40, one);
  }
  if (!strcmp(line[0], "dice") && !at) tk_put_str(line[0], line[0] + 40, "no dice");
  text(v, line[0], 8, at ? 247 : 268, TK_F_R20, MUTED, LEFT, 158);
  if (at) text(v, line[1], 8, 268, TK_F_R20, MUTED, LEFT, 158);
}

static TK_NOINLINE void view_rest(tk_view_t *v, const tk_box_t *b)
{
  text(v, "SHORT  -", 8, 23, TK_F_B20, AMBER, LEFT, 0);
  int y = changes(v, b, false, 45, 3);
  text(v, "LONG  +", 8, y + 8, TK_F_B20, GREEN, LEFT, 0);
  changes(v, b, true, y + 30, 4);
  dice_lines(v, b);
  bool armed = b->ledger.armed;
  hints(v, armed ? "- short  + long" : "let go first", armed ? "hold both: link" : "or hold: party", NULL);
}

/* ---- link, receiving, prompt, empty ---- */
static TK_NOINLINE void link_lines(tk_view_t *v, const tk_box_t *b, int name_y, int left_y)
{
  char s[24];
  text(v, b->name, 85, name_y, TK_F_B28, WHITE, CENTRE, 0);
  if (b->xfer.linked >= 0) tk_put_str(s, s + sizeof s, "connected");
  else {
    char *o = num(s, s + sizeof s, (int32_t)((b->xfer.left_ms + 999) / 1000));
    tk_put_str(o, s + sizeof s, " s left");
  }
  text(v, s, 85, left_y, TK_F_R20, MUTED, CENTRE, 0);
}

static TK_NOINLINE void view_link(tk_view_t *v, const tk_box_t *b)
{
  text(v, "LINK", 85, 21, TK_F_B20, WHITE, CENTRE, 0);
  link_lines(v, b, 110, 150);
  if (b->ledger.has_toast) toast_box(v, b->ledger.toast, 246); /* PUSH FAILED lands back here */
  text(v, "both: close", 85, 295, TK_F_B20, WHITE, CENTRE, 0);
}

static TK_NOINLINE void view_receiving(tk_view_t *v, const tk_box_t *b)
{
  char s[8];
  int pct = b->xfer.x.length ? b->xfer.x.offset * 100 / b->xfer.x.length : 0;
  text(v, "RECEIVING", 85, 21, TK_F_B20, WHITE, CENTRE, 0);
  num(s, s + sizeof s, pct);
  /* "100%" is wider than the panel at this size, so the sign sits below */
  text(v, s, 85, 110, TK_F_H90, WHITE, CENTRE, 0);
  text(v, "%", 85, 142, TK_F_B28, MUTED, CENTRE, 0);
  rect(v, 8, 152, 154, 10, TRACK);
  rect(v, 8, 152, 154 * pct / 100, 10, GREEN);
  text(v, "hold both: stop", 85, 295, TK_F_B20, WHITE, CENTRE, 0);
}

static TK_NOINLINE void view_prompt(tk_view_t *v, const tk_box_t *b)
{
  static const char *const why[5] = { "other character", "play is replaced", "play will not fit",
                                      "not newer", "go back" };
  const tk_char_t *c = &b->xfer.cand;
  char s[40], *end = s + sizeof s, *o;
  text(v, "NEW SHEET?", 85, 21, TK_F_B20, AMBER, CENTRE, 0);
  tk_text(c->bytes, c->pack.name, s, sizeof s);
  text(v, s, 85, 60, TK_F_B20, WHITE, CENTRE, 162);
  o = tk_put_str(s, end, "HP ");
  o = num(o, end, c->play.hp);
  o = tk_put_str(o, end, "  AC ");
  if (c->pack.has & TK_HAS_AC) num(o, end, c->pack.ac);
  else tk_put_str(o, end, "--");
  text(v, s, 85, 90, TK_F_R20, WHITE, CENTRE, 0);
  for (int i = 0, y = 130; i < 5; i++)
    if (b->xfer.x.reasons & (1u << i)) {
      text(v, why[i], 85, y, TK_F_R20, MUTED, CENTRE, 0);
      y += 24;
    }
  text(v, "hold +: accept", 85, 295, TK_F_B20, WHITE, CENTRE, 0);
  text(v, "tap -: keep", 85, 316, TK_F_R20, MUTED, CENTRE, 0);
}

static TK_NOINLINE void view_empty(tk_view_t *v, const tk_box_t *b)
{
  text(v, "TURNKEEP", 85, 60, TK_F_B28, WHITE, CENTRE, 0);
  if (b->storage_bad) {
    text(v, "NO STORAGE", 85, 100, TK_F_B20, RED, CENTRE, 0);
    text(v, "erase tkdata", 85, 124, TK_F_R20, MUTED, CENTRE, 0);
  } else text(v, "no character", 85, 100, TK_F_R20, MUTED, CENTRE, 0);
  if (b->ledger.has_toast) toast_box(v, b->ledger.toast, 246);
  if (b->xfer.open) link_lines(v, b, 165, 195);
  else text(v, "press to link", 85, 195, TK_F_R20, WHITE, CENTRE, 0);
}

/* ---- tools and dice ---- */
static void battery_text(const tk_box_t *b, char out[8])
{
  if (b->on_usb) tk_put_str(out, out + 8, "USB");
  else if (b->batt < 0) tk_put_str(out, out + 8, "--");
  else tk_put_str(num(out, out + 8, b->batt), out + 8, "%");
}

static void die_name(uint8_t die, char out[8])
{
  num(tk_put_str(out, out + 8, "d"), out + 8, TK_DIE[die % TK_DICE_N]);
}

static TK_NOINLINE void view_tools(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  static const char *const names[TK_T_ROWS] = { "Dice", "Concentration", "Initiative", "Party" };
  static const char *const keys[TK_T_ROWS] = { "+: open", "- off  + on", "- less  + more", "+: open" };
  const tk_ledger_t *s = &b->ledger;
  const tk_play_t *p = &b->ch.play;
  char value[16], *end = value + sizeof value;
  text(v, "TOOLS", 6, 23, TK_F_B20, WHITE, LEFT, 0);
  battery_text(b, value);
  text(v, value, 165, 23, TK_F_R20, MUTED, RIGHT, 0);
  for (int k = 0; k < TK_T_ROWS; k++) {
    int y = 32 + k * 48;
    if (k == s->row) { rect(v, 0, y, 170, 47, SELBG); rect(v, 0, y, 4, 47, WHITE); }
    if (k == TK_T_DICE) die_name(s->die, value);
    else if (k == TK_T_CONC) tk_put_str(value, end, p->conc ? "on" : "off");
    else if (k == TK_T_INIT) {
      if (p->ini) num(value, end, p->ini - 100);
      else tk_put_str(value, end, "--");
    } else if (b->party.have_key) tk_put_str(num(value, end, tk_party_near(&b->party, t)), end, " near");
    else tk_put_str(value, end, "--");
    text(v, names[k], 8, y + 21, TK_F_B20, WHITE, LEFT, 156);
    text(v, value, 8, y + 43, TK_F_R20, MUTED, LEFT, 156);
  }
  hints(v, keys[s->row % TK_T_ROWS], "both: next", s->has_toast ? s->toast : NULL);
}

static TK_NOINLINE void view_dice(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  const tk_ledger_t *s = &b->ledger;
  char str[8];
  text(v, "DICE", 6, 21, TK_F_B20, WHITE, LEFT, 0);
  die_name(s->die, str);
  text(v, str, 85, 60, TK_F_B28, AMBER, CENTRE, 0);
  for (int i = 0; i < s->n_roll; i++) {
    uint32_t colour = WHITE;
    if (s->n_roll == 2 && s->roll[i] < s->roll[1 - i]) colour = MUTED;
    else if (TK_DIE[s->die] == 20 && s->roll[i] == 20) colour = GREEN;
    else if (TK_DIE[s->die] == 20 && s->roll[i] == 1) colour = RED;
    num(str, str + sizeof str, s->roll[i]);
    int y = s->n_roll == 1 ? 175 : i ? 235 : 145;
    text(v, str, 85, y, s->n_roll == 1 && s->roll[i] < 100 ? TK_F_H104 : TK_F_H90, colour, CENTRE, 0);
  }
  hints(v, "- die  + roll", ((t - s->dice_at) / 3000) & 1 ? "both: close" : "hold +: two rolls", NULL);
}

/* ---- party screen and DM board ---- */
static void two_lines(tk_view_t *v, const char *a, const char *b)
{
  text(v, a, 85, 140, TK_F_B20, WHITE, CENTRE, 0);
  if (b) text(v, b, 85, 165, TK_F_R20, MUTED, CENTRE, 0);
}

/* The message in place of rows; false: draw the rows. */
static bool party_message(tk_view_t *v, const tk_box_t *b, uint32_t t, uint32_t since, int listed)
{
  if (b->party.failed) two_lines(v, "party is off", "not saved");
  else if (!b->party.have_key) two_lines(v, "no party code", "set it in the app");
  else if (!listed) two_lines(v, t - since < 10000 ? "listening" : "nobody near", NULL);
  else return false;
  return true;
}

static void near_count(tk_view_t *v, const tk_box_t *b, uint32_t t, int y)
{
  char s[12];
  tk_put_str(num(s, s + sizeof s, tk_party_near(&b->party, t)), s + sizeof s, " near");
  text(v, s, 165, y, TK_F_R20, MUTED, RIGHT, 0);
}

/* The initiative or `away` at the right of the name line; returns the width left for the name. */
static int name_room(tk_view_t *v, const tk_member_t *m, int y, bool muted)
{
  char s[8];
  if (tk_member_away(m)) {
    text(v, "away", 164, y, TK_F_R20, MUTED, RIGHT, 0);
    return 104;
  }
  if (!m->ini) return 156;
  num(s, s + sizeof s, m->ini - 100);
  text(v, s, 164, y, TK_F_R20, muted ? MUTED : AMBER, RIGHT, 0);
  return 116;
}

static const char *down_word(const tk_member_t *m)
{
  return m->flags & TK_B_DEAD ? "DEAD" : m->flags & TK_B_STABLE ? "STABLE" : "DOWN";
}

static void member_bar(tk_view_t *v, const tk_member_t *m, int x, int y, int w, int h, uint32_t colour, bool muted)
{
  int max = m->hp_max, fill = (w * m->hp * 2 + max) / (2 * max);
  int tw = (w * m->temp * 2 + max) / (2 * max);
  rect(v, x, y, w, h, TRACK);
  rect(v, x, y, fill, h, muted ? MUTED : colour == WHITE ? GREEN : colour);
  rect(v, x + fill, y, tw < w - fill ? tw : w - fill, h, muted ? MUTED : CYAN);
  if (fill >= w) rect(v, x, y + h - 3, tw < w ? tw : w, 3, muted ? MUTED : CYAN);
}

static uint32_t member_colour(const tk_member_t *m)
{
  if (!m->hp || m->hp * 4 <= m->hp_max) return RED;
  return m->hp * 2 <= m->hp_max ? AMBER : WHITE;
}

/* The off hold that passed the party screen: the red bar shrinks to nothing at 3000 ms. */
static int off_bar(const tk_box_t *b, uint32_t t)
{
  uint32_t held = t - b->hold_at;
  if (b->hold != TK_HOLD_SHEET || held < TK_CHORD_LONG_MS || held >= TK_CHORD_OFF_MS) return 0;
  return (int)(154 * (TK_CHORD_OFF_MS - held) / (TK_CHORD_OFF_MS - TK_CHORD_LONG_MS));
}

static TK_NOINLINE void party_row(tk_view_t *v, const tk_member_t *m, int y, uint32_t t)
{
  bool muted = tk_member_stale(m, t);
  bool lit = tk_member_flashing(m, t) && !(((t - m->down_at) / 500) & 1);
  uint32_t colour = member_colour(m);
  if (lit) rect(v, 0, y, 170, 47, RED);
  int room = name_room(v, m, y + 19, muted);
  text(v, m->name, 8, y + 19, TK_F_B20, muted ? MUTED : WHITE, LEFT, room);
  member_bar(v, m, 8, y + 30, 70, 10, colour, muted);
  if (!m->hp) text(v, down_word(m), 164, y + 41, TK_F_B20, muted ? MUTED : lit ? WHITE : RED, RIGHT, 0);
  else {
    char s[12];
    two(s, sizeof s, m->hp, "/", m->hp_max);
    text(v, s, 164, y + 41, TK_F_B20, muted ? MUTED : colour, RIGHT, 0);
  }
}

/* The first row shown; `hidden_flash`: a member off screen is flashing. */
static int list_start(const tk_box_t *b, const uint8_t *order, int n, int shown, uint32_t t, bool *hidden_flash)
{
  int first = b->ledger.scroll;
  if (first > n - shown) first = n - shown;
  if (first < 0) first = 0;
  *hidden_flash = false;
  for (int i = 0; i < n; i++)
    if ((i < first || i >= first + shown) && tk_member_flashing(&b->party.m[order[i]], t)) *hidden_flash = true;
  return first;
}

static TK_NOINLINE void view_party(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  uint8_t order[TK_ROSTER_MAX];
  int n = tk_party_list(&b->party, order);
  bool flash;
  text(v, "PARTY", 6, 23, TK_F_B20, WHITE, LEFT, 0);
  near_count(v, b, t, 23);
  if (!party_message(v, b, t, b->ledger.party_at, n)) {
    int first = list_start(b, order, n, 5, t, &flash);
    for (int k = 0; k < 5 && first + k < n; k++) party_row(v, &b->party.m[order[first + k]], 32 + k * 48, t);
    if (first + 5 < n || flash) rect(v, 160, 270, 6, 3, flash ? RED : MUTED);
  }
  int red = off_bar(b, t);
  if (red) {
    hints(v, "let go now", "or hold: off", NULL);
    rect(v, 8, 267, red, 6, RED);
    return;
  }
  char s[16];
  if (n > 5) tk_put_str(s, s + sizeof s, "- up  + down");
  else if (b->party.have_key) {
    uint16_t tag = tk_party_tag(b->party.key);
    char *o = tk_put_str(s, s + sizeof s, "party ");
    for (int i = 12; i >= 0; i -= 4) *o++ = "0123456789ABCDEF"[(tag >> i) & 15];
    *o = 0;
  } else s[0] = 0;
  hints(v, "both: close", s, b->ledger.has_toast ? b->ledger.toast : NULL);
}

static TK_NOINLINE void board_row(tk_view_t *v, const tk_member_t *m, int y, uint32_t t)
{
  bool muted = tk_member_stale(m, t);
  bool lit = tk_member_flashing(m, t) && !(((t - m->down_at) / 500) & 1);
  uint32_t colour = member_colour(m);
  char s[12];
  if (lit) rect(v, 0, y, 170, 60, RED);
  int room = name_room(v, m, y + 20, muted);
  text(v, m->name, 8, y + 20, TK_F_B20, muted ? MUTED : WHITE, LEFT, room > 116 ? 116 : room);
  if (!m->hp) tk_put_str(s, s + sizeof s, down_word(m));
  else two(s, sizeof s, m->hp, "/", m->hp_max);
  int w = text(v, s, 8, y + 46, TK_F_B28, muted ? MUTED : lit ? WHITE : colour, LEFT, 0);
  if (m->temp) {
    num(tk_put_str(s, s + sizeof s, "+"), s + sizeof s, m->temp);
    if (8 + w + 4 + tk_text_w(TK_F_R20, s) <= 164) text(v, s, 164, y + 46, TK_F_R20, muted ? MUTED : CYAN, RIGHT, 0);
  }
  member_bar(v, m, 8, y + 51, 156, 6, colour, muted);
}

static TK_NOINLINE void view_dm(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  const tk_ledger_t *s = &b->ledger;
  uint8_t order[TK_ROSTER_MAX];
  int n = tk_party_list(&b->party, order);
  bool flash;
  text(v, "DM", 6, 21, TK_F_B20, WHITE, LEFT, 0);
  near_count(v, b, t, 21);
  if (!party_message(v, b, t, s->party_at, n)) {
    int first = list_start(b, order, n, 4, t, &flash);
    for (int k = 0; k < 4 && first + k < n; k++) board_row(v, &b->party.m[order[first + k]], 28 + k * 62, t);
    if (first + 4 < n || flash) rect(v, 160, 276, 6, 3, flash ? RED : MUTED);
  }
  int red = off_bar(b, t);
  const char *hint = ((t / 3000) & 1) ? "hold +: ask rest" : "both: dice";
  if (b->party.asking) hint = "rest asked";
  if (s->has_toast) hint = s->toast;
  text(v, red ? "or hold: off" : hint, 85, 312, TK_F_R20, MUTED, CENTRE, 0);
  if (red) rect(v, 8, 282, red, 6, RED);
  else if (s->dm_hold) {
    uint32_t held = t - s->dm_hold_at;
    if (held >= TK_HOLD_MS) rect(v, 8, 282, held >= 1000 ? 154 : (int)(154 * (held - 400) / 600), 6, AMBER);
  }
}

static TK_NOINLINE void view_dm_sheet(tk_view_t *v)
{
  hints(v, "hold both: link", "both: close", NULL);
}

/* ---- the DM's question, the off countdown ---- */
static TK_NOINLINE void view_ask(tk_view_t *v, const tk_box_t *b)
{
  text(v, "LONG REST?", 85, 21, TK_F_B20, AMBER, CENTRE, 0);
  text(v, "the DM asks", 85, 60, TK_F_R20, MUTED, CENTRE, 0);
  changes(v, b, true, 100, 7);
  text(v, "hold +: take it", 85, 295, TK_F_B20, WHITE, CENTRE, 0);
  text(v, "tap -: not now", 85, 316, TK_F_R20, MUTED, CENTRE, 0);
}

static TK_NOINLINE void view_countdown(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  uint32_t held = t - b->hold_at;
  text(v, "keep holding: off", 85, 120, TK_F_B20, WHITE, CENTRE, 0);
  if (held < TK_CHORD_OFF_MS)
    rect(v, 8, 140, (int)(154 * (TK_CHORD_OFF_MS - held) / (TK_CHORD_OFF_MS - TK_CHORD_HOLD_MS)), 6, RED);
  text(v, "let go: stay on", 85, 180, TK_F_R20, MUTED, CENTRE, 0);
}

static TK_NOINLINE void view_off(tk_view_t *v)
{
  text(v, "OFF", 85, 150, TK_F_B28, WHITE, CENTRE, 0);
  text(v, "let go", 85, 180, TK_F_R20, MUTED, CENTRE, 0);
}

/* Top right of every screen, above where any header's capitals start. */
static TK_NOINLINE void gauge(tk_view_t *v, const tk_box_t *b)
{
  rect(v, 142, 0, 22, 5, LINE);
  rect(v, 164, 1, 2, 3, LINE);
  if (b->on_usb) rect(v, 143, 1, 20, 3, CYAN);
  else if (b->batt >= 0) {
    int w = (b->batt * 20 + 50) / 100;
    rect(v, 143, 1, w ? w : 1, 3, b->batt > 30 ? GREEN : b->batt > 15 ? AMBER : RED);
  }
}

static TK_NOINLINE void view_screen(tk_view_t *v, const tk_box_t *b, uint32_t t)
{
  const tk_ledger_t *s = &b->ledger;
  bool dm = b->role == 1;
  if (s->view == TK_VIEW_OFF) view_off(v);
  else if (b->hold == TK_HOLD_SPARE) view_countdown(v, b, t);
  else if (!b->have && !dm) view_empty(v, b);
  else if (s->view == TK_VIEW_LINK) view_link(v, b);
  else if (s->view == TK_VIEW_REST) { if (dm) view_dm_sheet(v); else view_rest(v, b); }
  else if (s->view == TK_VIEW_POOLS) view_pools(v, b, t);
  else if (s->view == TK_VIEW_TOOLS) view_tools(v, b, t);
  else if (s->view == TK_VIEW_DICE) view_dice(v, b, t);
  else if (s->view == TK_VIEW_PARTY) view_party(v, b, t);
  else if (s->view == TK_VIEW_ASK) view_ask(v, b);
  else if (dm) view_dm(v, b, t);
  else if (s->dim && b->ch.play.hp && b->art.crc && !b->art.filling) view_face(v, b);
  else view_main(v, b, t);
}

void tk_view_build(const tk_box_t *b, uint32_t t, tk_view_t *out)
{
  int phase = tk_xfer_phase(&b->xfer);
  memset(out, 0, sizeof *out);
  if (phase == TK_PHASE_PROMPT) view_prompt(out, b);
  else if (phase == TK_PHASE_RECEIVING) view_receiving(out, b);
  else view_screen(out, b, t);
  if (phase != TK_PHASE_PROMPT && phase != TK_PHASE_RECEIVING && b->ledger.view != TK_VIEW_OFF &&
      b->hold != TK_HOLD_SPARE && (b->have || b->role == 1)) {
    if (b->ledger.ring) {
      rect(out, 0, 30, 170, 244, BLACK);
      tk_cmd_t *c = add(out, TK_D_RING, 85, 110, 124, 0, AMBER);
      c->n = b->ledger.ring_pct;
      text(out, "REST", 85, 118, TK_F_B20, WHITE, CENTRE, 108);
    }
    if (b->ledger.awake) {
      rect(out, 20, 120, 130, 50, TOASTBG);
      text(out, "AWAKE", 85, 154, TK_F_B28, WHITE, CENTRE, 0);
    }
  }
  gauge(out, b);
}
