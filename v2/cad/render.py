"""Pictures in out/renders/: CadQuery line SVGs plus shaded PNGs and filled sections."""
from pathlib import Path

import cadquery as cq
import numpy as np
from PIL import Image, ImageDraw, ImageFont

import params as P
import parts
from build import lf
from geom import section

OUT = Path(__file__).resolve().parent / "out" / "renders"
V = parts.V

COLOURS = {
    "base": (214, 208, 190), "lid": (140, 155, 180), "bezel": (90, 90, 100),
    "shelf": (200, 165, 60), "die": (190, 75, 60), "mini": (175, 115, 165),
    "pcb": (60, 130, 80), "glass": (40, 45, 60), "board": (110, 165, 125),
    "cell": (225, 205, 120), "felt": (150, 190, 150), "mag": (30, 30, 30),
}


def colour(name):
    if name in P.DIE_OUTLINES:
        return COLOURS["die"]
    if name.startswith("mag"):
        return COLOURS["mag"]
    return COLOURS.get(name, COLOURS["board"])


def font(size):
    try:
        return ImageFont.truetype("arial.ttf", size)
    except OSError:
        return ImageFont.load_default()


def shaded(items, toward, up, path, scale=8, labels=(), title=""):
    """Orthographic z-buffer render. items: [(name, shape)]."""
    d = np.array(toward, float) / np.linalg.norm(toward)
    u = np.array(up, float) - d * np.dot(up, d)
    u /= np.linalg.norm(u)
    r = np.cross(u, d)
    basis = np.array([r, -u, d])
    ss = 2
    tris, meta = [], []
    face_id = 0
    for name, shape in items:
        for face in shape.Faces():
            verts, idx = face.tessellate(0.02, 0.15)
            pts = np.array([v.toTuple() for v in verts])
            face_id += 1
            for t in idx:
                tris.append(pts[list(t)])
                meta.append((face_id, colour(name)))
    tris = np.array(tris)
    screen = tris @ basis.T
    low = screen[..., :2].reshape(-1, 2).min(0) - 5
    high = screen[..., :2].reshape(-1, 2).max(0) + 5
    k = scale * ss
    w, h = (np.ceil((high - low) * k)).astype(int)
    depth = np.full((h, w), -1e9)
    image = np.full((h, w, 3), 255.0)
    ids = np.zeros((h, w), int)
    light = np.array([-0.35, -0.55, 0.75])
    light /= np.linalg.norm(light)
    for tri, view, (fid, base) in zip(tris, screen, meta):
        p = (view[:, :2] - low) * k
        x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 1, (w, h))
        (ax, ay), (bx, by), (cx, cy) = p
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-9 or x1 <= x0 or y1 <= y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        a = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / det
        b = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / det
        c = 1 - a - b
        z = a * view[0, 2] + b * view[1, 2] + c * view[2, 2]
        window = depth[y0:y1, x0:x1]
        hit = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6) & (z > window)
        normal = np.cross(tri[1] - tri[0], tri[2] - tri[0])
        normal = basis @ (normal / max(np.linalg.norm(normal), 1e-12))
        lit = 0.55 + 0.45 * abs(float(np.dot(np.array([normal[0], normal[1], normal[2]]), light)))
        window[hit] = z[hit]
        image[y0:y1, x0:x1][hit] = np.array(base) * lit
        ids[y0:y1, x0:x1][hit] = fid
    edge = np.zeros((h, w), bool)
    edge[:-1] |= ids[:-1] != ids[1:]
    edge[:, :-1] |= ids[:, :-1] != ids[:, 1:]
    image[edge] = image[edge] * 0.3
    out = Image.fromarray(image.astype(np.uint8)).resize((w // ss, h // ss), Image.LANCZOS)
    draw = ImageDraw.Draw(out)
    for point, text in labels:
        q = (basis @ np.array(point, float))[:2]
        x, y = (q - low) * scale
        draw.text((x, y), text, fill=(0, 0, 0), font=font(16), anchor="mm",
                  stroke_width=2, stroke_fill=(255, 255, 255))
    if title:
        draw.text((10, 8), title, fill=(0, 0, 0), font=font(18))
    out.save(path)


def filled_section(items, axis, pos, path, title, scale=10):
    cuts = [(name, section(shape, axis, pos)) for name, shape in items]
    cuts = [(n, g) for n, g in cuts if not g.is_empty]
    xmin = min(g.bounds[0] for _, g in cuts) - 3
    xmax = max(g.bounds[2] for _, g in cuts) + 3
    zmax = max(g.bounds[3] for _, g in cuts) + 4
    zmin = -2
    size = (int((xmax - xmin) * scale), int((zmax - zmin) * scale))
    img = Image.new("RGB", size, "white")

    def px(ring):
        return [((x - xmin) * scale, (zmax - z) * scale) for x, z in ring.coords]

    draw = ImageDraw.Draw(img)
    for name, geometry in cuts:
        for poly in getattr(geometry, "geoms", [geometry]):
            mask = Image.new("L", size, 0)
            m = ImageDraw.Draw(mask)
            m.polygon(px(poly.exterior), fill=255)
            for hole in poly.interiors:
                m.polygon(px(hole), fill=0)
            img.paste(colour(name), (0, 0), mask)
            for ring in [poly.exterior, *poly.interiors]:
                draw.line(px(ring), fill=(20, 20, 20), width=1)
        if name in P.DIE_OUTLINES or name in ("mini", "cell", "glass"):
            c = geometry.representative_point()
            draw.text(((c.x - xmin) * scale, (zmax - c.y) * scale), name, fill="white",
                      font=font(15), anchor="mm", stroke_width=2, stroke_fill="black")
    draw.text((8, 4), title, fill="black", font=font(16))
    img.save(path)


def line_svg(shape, name, direction):
    path = OUT / f"{name}.svg"
    cq.exporters.export(shape, str(path), exportType="SVG",
                        opt={"projectionDir": direction, "showHidden": False,
                             "width": 1100, "height": 750, "showAxes": False})
    lf(path)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    base, lid, bezel, shelf = parts.base(), parts.lid(), parts.bezel(), parts.shelf()
    dummies = parts.content_dummies()
    mags_b, mags_l = parts.magnets("base"), parts.magnets("lid")
    board = ["pcb", "glass", "usb", "rear_parts", "button_left", "button_right"]
    dice = [(n, dummies[n]) for n in P.DIE_OUTLINES]
    contents = dice + [("mini", dummies["mini"]), ("cell", dummies["cell"]), ("shelf", shelf),
                       ("switch", dummies["switch"])] \
        + [(n, dummies[n]) for n in board] + list(mags_b.items())
    labels = [((*P.die_centre(n), 30), n) for n in P.DIE_OUTLINES]
    labels += [((P.LX0 + 17, 21, 30), "mini")]
    labels += [((x, y, 30), k) for k, (x, y) in P.STATIONS.items()]
    top = ((0, 0, 1), (0, 1, 0))

    shaded([("base", base)] + contents, *top, OUT / "plan.png", labels=labels,
           title="Plan, lid and bezel off (USB at bottom)")
    shaded([("base", base)] + list(mags_b.items()), *top, OUT / "plan_base.png",
           title="Base, empty")
    shaded([("base", base), ("bezel", bezel)] + contents, *top, OUT / "plan_bezel.png",
           title="Plan with bezel fitted")

    closed = [("base", base), ("lid", lid), ("bezel", bezel)] + contents \
        + [("felt", dummies["felt"])] + list(mags_l.items())
    filled_section(closed, "y", 39.0, OUT / "section_y39.png",
                   "Section Y 39, closed (X right, Z up)")
    filled_section(closed, "y", 4.0, OUT / "section_y4.png",
                   "Section Y 4: d4, mini, toes, buttons, USB, d8")
    filled_section(closed, "x", P.MID, OUT / "section_x68.png",
                   "Section X %.1f along the board (Y right, USB left; gold strip = shelf)" % P.MID)
    filled_section(closed, "x", P.BX0 + 1.0, OUT / "section_toe.png",
                   "Section through left toe and button (Y right)")

    def up(shape, dz):
        return shape.translate(V(0, 0, dz))

    exploded = [("base", base)] + list(mags_b.items()) + dice + [("mini", dummies["mini"])]
    exploded += [("cell", up(dummies["cell"], 22)), ("shelf", up(shelf, 27))]
    exploded += [(n, up(dummies[n], 36)) for n in board]
    exploded += [("bezel", up(bezel, 48)), ("lid", up(lid, 80))]
    exploded += [(n, up(s, 80)) for n, s in mags_l.items()]
    shaded(exploded, (-0.55, -0.75, 0.6), (0, 0, 1), OUT / "exploded.png", scale=6,
           title="Exploded")

    def turned(shape):
        return shape.rotate(V(0, 0, 0), V(1, 0, 0), 180).translate(V(0, P.D, P.H))

    tray = [("lid", turned(lid))] + [(n, turned(s)) for n, s in mags_l.items()]
    shaded(tray, *top, OUT / "lid_tray.png", title="Lid turned over as the dice tray")
    shaded([("base", base)], (-0.5, -0.8, 0.65), (0, 0, 1), OUT / "base_iso.png",
           title="Base")
    under = bezel.rotate(V(0, 0, 0), V(1, 0, 0), 180)
    shaded([("bezel", under)], (-0.6, -0.55, 0.6), (0, 0, 1), OUT / "bezel_under.png",
           scale=10, title="Bezel, turned over")
    shaded([("base", base), ("lid", lid)], (-0.5, -0.8, 0.45), (0, 0, 1),
           OUT / "closed.png", title="Closed")

    def compound(items):
        return cq.Compound.makeCompound([s for _, s in items])

    line_svg(compound([("base", base)] + contents), "plan", (0, 0, 1))
    for name, keep in (("section_y39", parts.box(-5, P.W + 5, 39, P.D + 5, -5, 40)),
                       ("section_y4", parts.box(-5, P.W + 5, 4, P.D + 5, -5, 40))):
        line_svg(compound([(n, s.intersect(keep)) for n, s in closed]), name, (0, -1, 0))
    keep = parts.box(P.MID, P.W + 5, -5, P.D + 5, -5, 40)
    line_svg(compound([(n, s.intersect(keep)) for n, s in closed]), "section_x68", (-1, 0, 0))
    line_svg(compound(exploded), "exploded", (-0.55, -0.75, 0.6))
    line_svg(compound(tray), "lid_tray", (0, 0, 1))
    print("renders written to", OUT)


if __name__ == "__main__":
    main()
