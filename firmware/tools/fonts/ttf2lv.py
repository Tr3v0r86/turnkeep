"""TrueType to LVGL 9 bitmap fonts, standard library only (no FreeType, no lv_font_conv).

Writes boards/tdisplay-s3-v2/main/fonts/tk_*.c and core/src/font_metrics.c.
Unhinted outlines, 4 bits per pixel, plain bitmap format, no kerning.

  python ttf2lv.py                         generate
  python ttf2lv.py --compare <v1.c> <ttf> <size>   check against an lv_font_conv file
"""
import math
import pathlib
import re
import struct
import sys

HERE = pathlib.Path(__file__).resolve().parent
FIRMWARE = HERE.parent.parent
FONT_DIR = FIRMWARE / "boards" / "tdisplay-s3-v2" / "main" / "fonts"
METRICS = FIRMWARE / "core" / "src" / "font_metrics.c"

TEXT = list(range(0x20, 0x7F)) + [0xB7]
# order matches tk_font_id_t
FONTS = [
    ("tk_h104", "IBMPlexMono-Bold.ttf", 104, [ord(c) for c in "-0123456789"]),
    ("tk_h90", "IBMPlexMono-Bold.ttf", 90, [ord(c) for c in "%-0123456789"]),
    ("tk_b28", "IBMPlexSans-Bold.ttf", 28, TEXT),
    ("tk_b20", "IBMPlexSans-Bold.ttf", 20, TEXT),
    ("tk_r20", "IBMPlexSans-Regular.ttf", 20, TEXT),
]


class Font:
    def __init__(self, path):
        self.data = pathlib.Path(path).read_bytes()
        d = self.data
        count = struct.unpack_from(">H", d, 4)[0]
        self.tables = {}
        for i in range(count):
            tag, _, off, length = struct.unpack_from(">4sIII", d, 12 + 16 * i)
            self.tables[tag.decode()] = (off, length)
        head = self.tables["head"][0]
        self.upem = struct.unpack_from(">H", d, head + 18)[0]
        long_loca = struct.unpack_from(">h", d, head + 50)[0]
        glyphs = struct.unpack_from(">H", d, self.tables["maxp"][0] + 4)[0]
        metrics = struct.unpack_from(">H", d, self.tables["hhea"][0] + 34)[0]
        loca = self.tables["loca"][0]
        if long_loca:
            self.loca = struct.unpack_from(">%dI" % (glyphs + 1), d, loca)
        else:
            self.loca = [2 * v for v in struct.unpack_from(">%dH" % (glyphs + 1), d, loca)]
        hmtx = self.tables["hmtx"][0]
        adv = [struct.unpack_from(">H", d, hmtx + 4 * i)[0] for i in range(metrics)]
        self.advance = adv + [adv[-1]] * (glyphs - metrics)
        self.cmap = self._cmap()

    def _cmap(self):
        d = self.data
        base = self.tables["cmap"][0]
        n = struct.unpack_from(">H", d, base + 2)[0]
        for i in range(n):
            platform, encoding, off = struct.unpack_from(">HHI", d, base + 4 + 8 * i)
            at = base + off
            if struct.unpack_from(">H", d, at)[0] != 4 or platform not in (0, 3):
                continue
            seg = struct.unpack_from(">H", d, at + 6)[0] // 2
            ends = struct.unpack_from(">%dH" % seg, d, at + 14)
            starts = struct.unpack_from(">%dH" % seg, d, at + 16 + 2 * seg)
            deltas = struct.unpack_from(">%dH" % seg, d, at + 16 + 4 * seg)
            ro_at = at + 16 + 6 * seg
            offsets = struct.unpack_from(">%dH" % seg, d, ro_at)
            table = {}
            for s, e, delta, ro, k in zip(starts, ends, deltas, offsets, range(seg)):
                for cp in range(s, min(e, 0xFFFE) + 1):
                    if ro == 0:
                        gid = (cp + delta) & 0xFFFF
                    else:
                        gid = struct.unpack_from(">H", d, ro_at + 2 * k + ro + 2 * (cp - s))[0]
                        if gid:
                            gid = (gid + delta) & 0xFFFF
                    if gid:
                        table[cp] = gid
            return table
        raise ValueError("no format 4 cmap")

    def contours(self, gid):
        """List of contours, each a list of (x, y, on_curve) in font units."""
        d = self.data
        start, end = self.loca[gid], self.loca[gid + 1]
        if start == end:
            return []
        at = self.tables["glyf"][0] + start
        count = struct.unpack_from(">h", d, at)[0]
        p = at + 10
        if count < 0:
            return self._compound(p)
        ends = struct.unpack_from(">%dH" % count, d, p)
        p += 2 * count
        p += 2 + struct.unpack_from(">H", d, p)[0]
        total = ends[-1] + 1
        flags = []
        while len(flags) < total:
            f = d[p]
            p += 1
            flags.append(f)
            if f & 8:
                flags.extend([f] * d[p])
                p += 1

        def axis(p, short, same):
            out, v = [], 0
            for f in flags:
                if f & short:
                    v += d[p] if f & same else -d[p]
                    p += 1
                elif not f & same:
                    v += struct.unpack_from(">h", d, p)[0]
                    p += 2
                out.append(v)
            return out, p

        xs, p = axis(p, 2, 16)
        ys, p = axis(p, 4, 32)
        out, first = [], 0
        for e in ends:
            out.append([(xs[i], ys[i], bool(flags[i] & 1)) for i in range(first, e + 1)])
            first = e + 1
        return out

    def _compound(self, p):
        d = self.data
        out = []
        while True:
            flags, gid = struct.unpack_from(">HH", d, p)
            p += 4
            if flags & 1:
                dx, dy = struct.unpack_from(">hh", d, p)
                p += 4
            else:
                dx, dy = struct.unpack_from(">bb", d, p)
                p += 2
            if not flags & 2:
                raise ValueError("point-matched compound glyph")
            a, b, c, e = 1.0, 0.0, 0.0, 1.0
            if flags & 8:
                a = e = struct.unpack_from(">h", d, p)[0] / 16384
                p += 2
            elif flags & 64:
                a, e = (v / 16384 for v in struct.unpack_from(">hh", d, p))
                p += 4
            elif flags & 128:
                a, b, c, e = (v / 16384 for v in struct.unpack_from(">hhhh", d, p))
                p += 8
            for contour in self.contours(gid):
                out.append([(a * x + c * y + dx, b * x + e * y + dy, on) for x, y, on in contour])
            if not flags & 32:
                return out


def flatten(contour, scale):
    """Quadratic contour to a closed polygon in pixels, y up."""
    pts = [(x * scale, y * scale, on) for x, y, on in contour]
    n = len(pts)
    full = []
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        full.append(a)
        if not a[2] and not b[2]:
            full.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, True))
    start = next(i for i, p in enumerate(full) if p[2])
    full = full[start:] + full[:start]
    full.append(full[0])
    poly = [(full[0][0], full[0][1])]
    i = 1
    while i < len(full):
        x, y, on = full[i]
        if on:
            poly.append((x, y))
            i += 1
            continue
        x0, y0 = poly[-1]
        x1, y1 = full[i + 1][0], full[i + 1][1]
        for k in range(1, 9):
            t = k / 8
            u = 1 - t
            poly.append((u * u * x0 + 2 * u * t * x + t * t * x1, u * u * y0 + 2 * u * t * y + t * t * y1))
        i += 2
    return poly


def raster(polys, sub=8):
    """Nonzero fill with exact horizontal coverage. Returns (x0, y0, w, h, rows of 0..15)."""
    if not polys:
        return 0, 0, 0, 0, []
    xs = [x for p in polys for x, _ in p]
    ys = [y for p in polys for _, y in p]
    x0, y0 = math.floor(min(xs) + 1e-6), math.floor(min(ys) + 1e-6)
    x1, y1 = math.ceil(max(xs) - 1e-6), math.ceil(max(ys) - 1e-6)
    w, h = x1 - x0, y1 - y0
    edges = [(a, b) for p in polys for a, b in zip(p, p[1:]) if a[1] != b[1]]
    rows = []
    for row in range(h):
        acc = [0.0] * w
        for s in range(sub):
            y = y1 - row - (s + 0.5) / sub
            hits = []
            for (ax, ay), (bx, by) in edges:
                if (ay <= y) != (by <= y):
                    hits.append((ax + (y - ay) * (bx - ax) / (by - ay), 1 if by > ay else -1))
            hits.sort()
            winding, left = 0, 0.0
            for x, direction in hits:
                was = winding
                winding += direction
                if was == 0:
                    left = x
                elif winding == 0:
                    a, b = left - x0, x - x0
                    for px in range(max(0, int(a)), min(w, int(math.ceil(b)))):
                        acc[px] += max(0.0, min(b, px + 1) - max(a, px))
        rows.append([min(15, int(v / sub * 15 + 0.5)) for v in acc])
    # trim empty edges
    while rows and not any(rows[0]):
        rows.pop(0)
        y1 -= 1
    while rows and not any(rows[-1]):
        rows.pop()
    while rows and not any(r[0] for r in rows):
        rows = [r[1:] for r in rows]
        x0 += 1
    while rows and not any(r[-1] for r in rows):
        rows = [r[:-1] for r in rows]
    h = len(rows)
    w = len(rows[0]) if rows else 0
    return x0, y1 - h, w, h, rows


def glyph(font, cp, size):
    gid = font.cmap.get(cp)
    if gid is None:
        raise ValueError("font has no U+%04X" % cp)
    scale = size / font.upem
    x0, y0, w, h, rows = raster([flatten(c, scale) for c in font.contours(gid) if c])
    return {"cp": cp, "adv": int(font.advance[gid] * scale * 16 + 0.5), "w": w, "h": h, "x": x0, "y": y0, "rows": rows}


def pack_bits(rows):
    """lv_font_conv plain format: nibbles run on across row ends, byte aligned per glyph."""
    nibbles = [v for r in rows for v in r]
    if len(nibbles) & 1:
        nibbles.append(0)
    return [(nibbles[i] << 4) | nibbles[i + 1] for i in range(0, len(nibbles), 2)]


def ranges(cps):
    out = []
    for cp in cps:
        if out and cp == out[-1][0] + out[-1][1]:
            out[-1][1] += 1
        else:
            out.append([cp, 1])
    return out


def emit(name, ttf, size, cps):
    font = Font(HERE / ttf)
    glyphs = [glyph(font, cp, size) for cp in cps]
    ascent = max(g["y"] + g["h"] for g in glyphs if g["h"])
    descent = min(g["y"] for g in glyphs if g["h"])
    bitmap, dsc = [], ["  {0, 0, 0, 0, 0, 0}, /* reserved */"]
    for g in glyphs:
        dsc.append("  {%d, %d, %d, %d, %d, %d}, /* U+%04X */" % (len(bitmap), g["adv"], g["w"], g["h"], g["x"], g["y"], g["cp"]))
        bitmap.extend(pack_bits(g["rows"]))
    lines = [
        "/* Generated by firmware/tools/fonts/ttf2lv.py from %s at %d px. Do not edit." % (ttf, size),
        " * IBM Plex, SIL Open Font License 1.1: see firmware/licenses. */",
        "#ifdef LV_LVGL_H_INCLUDE_SIMPLE",
        '#include "lvgl.h"',
        "#else",
        '#include "lvgl/lvgl.h"',
        "#endif",
        "",
        "static LV_ATTRIBUTE_LARGE_CONST const uint8_t glyph_bitmap[] = {",
    ]
    for i in range(0, len(bitmap), 16):
        lines.append("  " + ",".join("0x%02x" % b for b in bitmap[i:i + 16]) + ",")
    lines += ["};", "", "static const lv_font_fmt_txt_glyph_dsc_t glyph_dsc[] = {"] + dsc + ["};", ""]
    cmaps, gid = [], 1
    for start, length in ranges(cps):
        cmaps.append("  {.range_start = %d, .range_length = %d, .glyph_id_start = %d, .unicode_list = NULL, "
                     ".glyph_id_ofs_list = NULL, .list_length = 0, .type = LV_FONT_FMT_TXT_CMAP_FORMAT0_TINY}," % (start, length, gid))
        gid += length
    lines += ["static const lv_font_fmt_txt_cmap_t cmaps[] = {"] + cmaps + ["};", ""]
    lines += [
        "static const lv_font_fmt_txt_dsc_t font_dsc = {",
        "  .glyph_bitmap = glyph_bitmap, .glyph_dsc = glyph_dsc, .cmaps = cmaps, .kern_dsc = NULL,",
        "  .kern_scale = 0, .cmap_num = %d, .bpp = 4, .kern_classes = 0, .bitmap_format = 0," % len(cmaps),
        "};",
        "",
        "const lv_font_t %s = {" % name,
        "  .get_glyph_dsc = lv_font_get_glyph_dsc_fmt_txt, .get_glyph_bitmap = lv_font_get_bitmap_fmt_txt,",
        "  .line_height = %d, .base_line = %d, .subpx = LV_FONT_SUBPX_NONE," % (ascent - descent, -descent),
        "  .underline_position = -2, .underline_thickness = 1, .dsc = &font_dsc, .fallback = NULL, .user_data = NULL,",
        "};",
        "",
    ]
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    (FONT_DIR / (name + ".c")).write_text("\n".join(lines), encoding="utf-8", newline="\n")
    return glyphs, len(bitmap)


def metrics(tables):
    lines = [
        "/* Generated by firmware/tools/fonts/ttf2lv.py. Advance widths in pixels, rounded per glyph. */",
        "#include <stdint.h>",
        '#include "tk_view.h"',
        "",
    ]
    for (name, _, _, cps), glyphs in zip(FONTS, tables):
        widths = {g["cp"]: (g["adv"] + 8) >> 4 for g in glyphs}
        row = [widths.get(cp, 0) for cp in TEXT]
        lines.append("static const uint8_t w_%s[%d] = {" % (name, len(row)))
        for i in range(0, len(row), 16):
            lines.append("  " + ",".join(str(v) for v in row[i:i + 16]) + ",")
        lines.append("};")
    lines += [
        "",
        "int tk_text_w(tk_font_id_t font, const char *s)",
        "{",
        "  static const uint8_t *const tables[] = { %s };" % ", ".join("w_" + f[0] for f in FONTS),
        "  const uint8_t *w = tables[font];",
        "  int sum = 0;",
        "  for (const uint8_t *p = (const uint8_t *)s; *p; p++) {",
        "    if (p[0] == 0xC2 && p[1] == 0xB7) { sum += w[95]; p++; }",
        "    else if (*p >= 0x20 && *p < 0x7F) sum += w[*p - 0x20];",
        "  }",
        "  return sum;",
        "}",
        "",
    ]
    METRICS.write_text("\n".join(lines), encoding="utf-8", newline="\n")


def compare(v1, ttf, size):
    """Advances must be equal and boxes within 1 px of an lv_font_conv file."""
    text = pathlib.Path(v1).read_text(encoding="utf-8")
    rows = re.findall(r"\{\.bitmap_index = \d+, \.adv_w = (\d+), \.box_w = (\d+), \.box_h = (\d+), \.ofs_x = (-?\d+), \.ofs_y = (-?\d+)\}", text)
    theirs = [tuple(map(int, r)) for r in rows][1:]
    if len(theirs) != len(TEXT):
        print("compare: expected %d glyphs, found %d" % (len(TEXT), len(theirs)))
        return 1
    font = Font(HERE / ttf)
    bad_adv, bad_box = [], []
    for cp, (adv, w, h, x, y) in zip(TEXT, theirs):
        g = glyph(font, cp, size)
        if g["adv"] != adv:
            bad_adv.append("U+%04X %d/%d" % (cp, g["adv"], adv))
        if w and h:
            mine = (g["x"], g["x"] + g["w"], g["y"], g["y"] + g["h"])
            ref = (x, x + w, y, y + h)
            if any(abs(a - b) > 1 for a, b in zip(mine, ref)):
                bad_box.append("U+%04X %r/%r" % (cp, mine, ref))
    print("compare %s %d: %d glyphs, %d advance mismatches, %d boxes off by more than 1 px"
          % (ttf, size, len(TEXT), len(bad_adv), len(bad_box)))
    for line in (bad_adv + bad_box)[:12]:
        print("  " + line)
    return 1 if bad_adv or bad_box else 0


def main():
    if len(sys.argv) == 5 and sys.argv[1] == "--compare":
        return compare(sys.argv[2], sys.argv[3], int(sys.argv[4]))
    tables = []
    for spec in FONTS:
        glyphs, size = emit(*spec)
        tables.append(glyphs)
        print("%s: %d glyphs, %d bitmap bytes" % (spec[0], len(glyphs), size))
    metrics(tables)
    return 0


if __name__ == "__main__":
    sys.exit(main())
