"""Check the CAD. Writes out/validation.json and .md. Exit code 1 on any FAIL.

Run build.py first (the STL checks read out/).
"""
import json
import math
import sys
from itertools import combinations
from pathlib import Path

import numpy as np
import trimesh
from OCP.BRep import BRep_Tool
from OCP.GeomAdaptor import GeomAdaptor_Surface
from shapely.geometry import Point, Polygon

import assembly_checks
import params as P
import parts
from geom import inside_length, probe, section, volume

OUT = Path(__file__).resolve().parent / "out"
LEN_TOL, VOL_TOL = 0.01, 0.001
V = parts.V
rows, details = [], {}


def report(number, name, status, measured):
    rows.append({"check": number, "name": name, "status": status, "measured": measured})
    print(f"{status:4} {number:>3} {name}: {measured}")


def check(number, name, ok, measured, warn=False):
    report(number, name, "PASS" if ok else ("WARN" if warn else "FAIL"), measured)


def close(a, b, tol=LEN_TOL):
    return abs(a - b) <= tol


def nominal_dice():
    return (P.D4_EDGE, P.D6_SIDE, P.D8_TIPS, P.D10_FLATS, P.D12_FLATS, P.D20_FLATS,
            P.DPCT_FLATS) == (20.0, 17.0, 24.0, 14.5, 19.0, 20.5, 14.5)


def nominal_inputs():
    """True while every measured or assumed input still has its CONCEPT value."""
    board = (P.PCB_W, P.PCB_L, P.PCB_T, P.GLASS_T, P.GLASS_FROM_USB, P.REAR_DEPTH,
             P.BTN_FROM_USB, P.BTN_H, P.CELL_H, P.MINI_W, P.MINI_L, P.MINI_H)
    return nominal_dice() and board == (25.5, 60.8, 1.2, 5.2, 6.66, 3.5, 2.3, 2.5, 6.0,
                                        33.0, 39.0, 25.0)


CONCEPT_BAYS = {
    "d4": (1.2, 19.6, 1.6, 22.6), "d6": (1.2, 19.6, 23.5, 41.5),
    "d10": (1.2, 19.6, 42.4, 65.1), "mini": (20.5, 54.1, 1.6, 41.2),
    "d20": (20.5, 46.9, 42.1, 65.1), "board": (55.0, 81.6, 1.6, 65.1),
    "d8": (82.5, 105.9, 1.6, 20.9), "d12": (82.5, 105.9, 21.8, 46.3),
    "dpct": (82.5, 105.9, 47.2, 65.1),
}


def cylinders(shape, radius):
    """(x, y) of vertical cylindrical faces with this radius."""
    found = set()
    for face in shape.Faces():
        if face.geomType() != "CYLINDER":
            continue
        cyl = GeomAdaptor_Surface(BRep_Tool.Surface_s(face.wrapped)).Cylinder()
        if abs(cyl.Radius() - radius) < 1e-4:
            loc = cyl.Location()
            found.add((round(loc.X(), 3), round(loc.Y(), 3)))
    return found


def stl_bodies(mesh):
    parent = list(range(len(mesh.vertices)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b, c in mesh.faces:
        parent[root(a)] = root(b)
        parent[root(b)] = root(c)
    return len({root(i) for i in np.unique(mesh.faces)})


def size_checks(made):
    closed = made["base"].fuse(made["lid"]).BoundingBox()
    size = (closed.xlen, closed.ylen, closed.zlen)
    ok = all(close(a, b) for a, b in zip(size, (P.W, P.D, P.H)))
    check(1, "closed bbox", ok, "%.2f x %.2f x %.2f" % size)
    concept = all(close(a, b, 0.05) for a, b in zip(size, (107.1, 66.7, 28.8)))
    check(1, "matches CONCEPT 107.1 x 66.7 x 28.8", concept, "%.2f x %.2f x %.2f" % size,
          warn=not nominal_inputs())
    top = made["bezel"].BoundingBox().zmax
    check(1, "bezel top matches CONCEPT 19.7", close(top, 19.7), f"{top:.2f}",
          warn=not nominal_inputs())
    worst = max(abs(a - b) for name, bay in CONCEPT_BAYS.items()
                for a, b in zip(P.BAYS[name], bay))
    check(1, "CONCEPT bay table", worst <= 0.05, f"worst difference {worst:.3f}",
          warn=not nominal_inputs())


def solid_checks(made):
    for name, shape in made.items():
        ok = shape.isValid() and len(shape.Solids()) == 1
        check(2, f"{name} one valid solid", ok,
              f"valid={shape.isValid()} solids={len(shape.Solids())}")
    expected = {"base": 1, "lid": 1, "bezel": 1, "coupon_a": 6, "coupon_b": 2,
                "coupon_b2": 2, "coupon_c": 1}
    for name, bodies in expected.items():
        mesh = trimesh.load(OUT / f"{name}.stl")
        got = stl_bodies(mesh)
        check(2, f"{name}.stl watertight, {bodies} bodies",
              mesh.is_watertight and got == bodies,
              f"watertight={mesh.is_watertight} bodies={got}")


def coupon_checks():
    top = trimesh.load(OUT / "coupon_c.stl").bounds[1][2]
    check(2, "trial base coupon_c reaches the base rim", close(top, P.BASE_RIM, 0.02),
          f"height {top:.2f}")


def seam_checks(made, mags):
    base, lid = made["base"], made["lid"]
    common = volume(base, lid)
    check(3, "base-lid intersection", common <= VOL_TOL, f"{common:.4f} mm3")
    base_rim = max(p[2] for _, a, b in probe(base, (0.6, 30, 5), (0.6, 30, 40)) for p in (a, b))
    lid_rim = min(p[2] for _, a, b in probe(lid, (0.6, 30, 5), (0.6, 30, 40)) for p in (a, b))
    check(3, "rims 15.8 and 16.2", close(base_rim, 15.8) and close(lid_rim, 16.2),
          f"base {base_rim:.2f}, lid {lid_rim:.2f}")

    top = {round(mags[f"mag_base_{k}"].BoundingBox().zmax, 3) for k in P.STATIONS}
    bottom = {round(mags[f"mag_lid_{k}"].BoundingBox().zmin, 3) for k in P.STATIONS}
    check(4, "magnet faces at Z 16.0", top == {16.0} and bottom == {16.0},
          f"base tops {sorted(top)}, lid bottoms {sorted(bottom)}")
    axes_base = cylinders(base, P.MAG_POCKET_BASE_D / 2)
    axes_lid = cylinders(lid, P.MAG_POCKET_LID_D / 2)
    wanted = {(round(x, 3), round(y, 3)) for x, y in P.STATIONS.values()}
    check(4, "five pocket pairs coaxial", axes_base == axes_lid == wanted,
          f"{len(axes_base)} base, {len(axes_lid)} lid, identical={axes_base == axes_lid}")
    proud_base, proud_lid = P.CONTACT - base_rim, lid_rim - P.CONTACT
    check(4, "0.2 proud of both rims", close(proud_base, 0.2) and close(proud_lid, 0.2),
          f"base {proud_base:.2f}, lid {proud_lid:.2f}")
    gap_b = P.MAG_POCKET_BASE_D / 2 - P.MAG_D / 2
    gap_l = P.MAG_POCKET_LID_D / 2 - P.MAG_D / 2
    check(4, "radial gap 0.075 base, 0.125 lid (pocket radii found)", close(gap_b, 0.075, 0.001)
          and close(gap_l, 0.125, 0.001) and len(axes_base) == 5 and len(axes_lid) == 5,
          f"base {gap_b:.3f}, lid {gap_l:.3f}")


def pocket_depth_checks(made):
    """Probe the material left in each pocket axis."""
    floors, roofs = set(), set()
    for x, y in P.STATIONS.values():
        floors.add(round(max(p[2] for _, a, b in probe(made["base"], (x, y, -1), (x, y, 40))
                             for p in (a, b)), 3))
        roofs.add(round(min(p[2] for _, a, b in probe(made["lid"], (x, y, -1), (x, y, 40))
                            for p in (a, b)), 3))
    want_floor, want_roof = P.CONTACT - P.MAG_T, P.CONTACT + P.MAG_T + P.EPOXY
    check(4, "pocket floors probed: base 13.0, lid 19.4",
          floors == {round(want_floor, 3)} and roofs == {round(want_roof, 3)},
          f"base {sorted(floors)}, lid {sorted(roofs)}")


def collision_checks(made, dummies, mags):
    everything = {**made, **dummies, **mags}
    pairs = []
    for a, b in combinations(everything, 2):
        pairs.append((a, b, volume(everything[a], everything[b])))
    details["pairs"] = [{"a": a, "b": b, "mm3": round(v, 4)} for a, b, v in pairs]
    bad = [f"{a}/{b} {v:.3f}" for a, b, v in pairs if v > VOL_TOL]
    check(5, f"all {len(pairs)} pairs of parts, dummies and magnets", not bad,
          "0 overlaps" if not bad else "; ".join(bad))

    upper_names = ["lid", "felt"] + [f"mag_lid_{k}" for k in P.STATIONS]
    lower_names = [n for n in everything if n not in upper_names]
    touching, nearest = [], 99.0
    for a in upper_names:
        for b in lower_names:
            gap = everything[a].distance(everything[b])
            magnets = a.startswith("mag_") and b.startswith("mag_")
            if gap < 1e-6 and not magnets:
                touching.append(f"{a}/{b}")
            if not magnets:
                nearest = min(nearest, gap)
    check(5, "only magnet faces touch across the seam", not touching,
          f"nearest non-magnet gap {nearest:.3f}" if not touching else "; ".join(touching))


def clearance_checks(made):
    walls = {z: section(made["base"], "z", z) for z in (2.0, 5.0, 10.0, 12.5, 15.5, 17.5)}
    die_wall, die_post = {}, {}
    for name in P.DIE_OUTLINES:
        outline = Polygon(parts.die_polygon(name))
        top = P.FLOOR + P.DIE_HEIGHT[name]
        die_wall[name] = min(outline.distance(s) for z, s in walls.items() if z < top)
        for station, xy in P.STATIONS.items():
            die_post[f"{station}-{name}"] = outline.distance(Point(xy)) - P.POST_D / 2
    details["die_wall"] = {k: round(v, 3) for k, v in die_wall.items()}
    details["die_post_under_3"] = {k: round(v, 3) for k, v in die_post.items() if v < 3}
    low = min(die_wall, key=die_wall.get)
    check(6, "die to any wall or post >= 0.45", die_wall[low] >= 0.45 - LEN_TOL,
          f"min {die_wall[low]:.3f} ({low})")
    low = min(die_post, key=die_post.get)
    check(6, "die to post >= 0.5", die_post[low] >= 0.5 - LEN_TOL,
          f"min {die_post[low]:.3f} ({low}); S3-d8 {die_post['S3-d8']:.3f}")
    x0, y0 = P.LX0 + P.MINI_CLEAR, P.IY0 + P.MINI_CLEAR
    mini = Polygon([(x0, y0), (x0 + P.MINI_W, y0), (x0 + P.MINI_W, y0 + P.MINI_L),
                    (x0, y0 + P.MINI_L)])
    gap = min(mini.distance(s) for s in walls.values())
    check(6, "mini clearance >= 0.3", gap >= 0.3 - LEN_TOL, f"min {gap:.3f}")


def motion_checks(made, dummies, mags):
    base, lid, bezel, shelf = (made[k] for k in ("base", "lid", "bezel", "shelf"))
    board = {k: dummies[k] for k in
             ("pcb", "glass", "usb", "rear_parts", "button_left", "button_right")}

    hit = volume(bezel, base)
    check(7, "bezel-base intersection", hit <= VOL_TOL, f"{hit:.4f} mm3")
    bb = bezel.BoundingBox()
    hook, nub = bb.ymax - P.IY1, P.IY0 - bb.ymin
    check(7, "snap hook engagement >= 0.3", hook >= 0.3 - LEN_TOL, f"{hook:.2f}")
    check(7, "toe nub engagement >= 0.5", nub >= 0.5 - LEN_TOL, f"{nub:.2f}")

    insert = assembly_checks.toe_insertion(base, bezel, board)
    details["toe_insertion"] = insert
    check(7, "bezel toe end can go in and out (section search)", insert["found"],
          f"max tilt {insert['max_tilt_deg']} deg, Y shift {insert['min_shift_y']} to "
          f"{insert['max_shift_y']}" if insert["found"] else insert["reason"])
    tilted = assembly_checks.toe_insertion(base, bezel, board, start_tilt=10)
    details["toe_insertion_rear_raised"] = tilted
    check(7, "toes withdraw with the rear raised 10 deg (leg clear of the wall)",
          tilted["found"], f"max tilt {tilted['max_tilt_deg']} deg, Y shift "
          f"{tilted['min_shift_y']} to {tilted['max_shift_y']}" if tilted["found"]
          else tilted["reason"])
    for label, back in (("nominal board", 0.0),
                        ("board fully back and long", P.STOP_CLEAR + P.PCB_L_TOL)):
        window, tilt, low, high = assembly_checks.snap_window(base, bezel, board, back)
        check(7, f"snap deflection window >= 0.2, {label}", window >= 0.2,
              "no deflection clears at tilt %.2f" % tilt if window < 0 else
              f"{window:.2f} at tilt {tilt:.2f} deg (tip {low:.2f} to {high:.2f})")
    rise = 0.2
    pivot = assembly_checks.PIVOT
    angle = math.degrees(math.asin(rise / (P.IY1 - pivot[0])))
    lifted = bezel.rotate(V(0, *pivot), V(1, *pivot), angle)
    check(7, "rear lift of 0.2 is stopped by the hook", volume(lifted, base) > 1e-4,
          f"overlap {volume(lifted, base):.4f} mm3")
    front = volume(bezel.translate(V(0, 0, 0.3)), base.intersect(parts.box(0, P.W, 0, 5, 0, 40)))
    check(7, "front lift of 0.3 is stopped by the toe nubs", front > 1e-4,
          f"overlap {front:.4f} mm3")
    lip = P.BASE_RIM - P.TOE_POCKET_Z[1]
    check(10, "wall over toe pockets >= 0.4", lip >= 0.4 - LEN_TOL, f"{lip:.2f}")

    y = parts.snap_faces()[1] - P.SNAP_T - P.SNAP_GUSSET / 3
    z = P.BEZEL_Z0 - P.SNAP_GUSSET / 3
    root = inside_length(bezel, (P.MID - 1, y, z), (P.MID + 1, y, z))
    check(7, "root gusset present behind the snap leg", close(root, 2.0), f"{root:.2f} of 2.00")
    swing = assembly_checks.snap_swing(base, bezel, board)
    details["snap_swing_tilt_deg_vs_deflection"] = swing
    needs = [n for _, n in swing]
    if any(n is None for n in needs):
        report(7, "snap leg while swinging in", "FAIL", f"no deflection clears: {swing}")
    else:
        worst = max(needs)
        root, relief = snap_strain(worst)
        check(7, "snap leg while swinging in (strain <= 1.5 percent)", max(root, relief) <= 1.5,
              f"needs {worst:.2f} tip deflection, strain {root:.2f} at root, "
              f"{relief:.2f} in the relief", warn=True)

    swung = assembly_checks.body_swing(base, bezel, board)
    check(7, "bezel body swings down clear (snap leg excluded)", swung <= 0.05,
          f"worst overlap {swung:.3f} mm3 over tilts 1 to 10 deg")
    held = {"cell +Y": (dummies["cell"], (0, 0.6, 0)), "cell -Y": (dummies["cell"], (0, -0.5, 0)),
            "cell -X": (dummies["cell"], (-3.0, 0, 0)), "shelf +Y": (shelf, (0, 0.2, 0))}
    loose = [k for k, (s, v) in held.items() if volume(s.translate(V(*v)), base) <= 1e-4]
    check(9, "cell stopped at +Y 0.6, -Y 0.5, -X 3.0; shelf at +Y 0.2", not loose,
          "all stopped" if not loose else "free: " + ", ".join(loose))
    path = assembly_checks.switch_path(base)
    check(7, "switch envelope goes in after the cell (lower at back, slide forward)",
          path <= VOL_TOL, f"{path:.4f} mm3; no switch chosen")
    path = assembly_checks.cell_path(base)
    check(7, "cell drops left of seat and slides in", path <= VOL_TOL, f"{path:.4f} mm3")

    lid_stack = [lid, dummies["felt"]] + [mags[f"mag_lid_{k}"] for k in P.STATIONS]
    lower = [base, bezel, shelf] + [s for n, s in dummies.items() if n != "felt"]
    lower += [mags[f"mag_base_{k}"] for k in P.STATIONS]

    def overlap(vector):
        moved = [s.translate(V(*vector)) for s in lid_stack]
        return sum(volume(a, b) for a in moved for b in lower)

    lifts = {z: overlap((0, 0, z)) for z in (0.1, 0.5, 1, 2, 3, 5, 8, 12)}
    check(8, "lid lifts straight off", max(lifts.values()) <= VOL_TOL,
          f"worst {max(lifts.values()):.4f} mm3 over lifts {list(lifts)}")
    moves = [(1, 0), (-1, 0), (0, 1), (0, -1)]
    small = [overlap((0.25 * x, 0.25 * y, 0)) for x, y in moves]
    check(8, "closed lid shifted 0.25 is free", max(small) <= VOL_TOL,
          "+X -X +Y -Y: " + " ".join(f"{v:.4f}" for v in small))

    def contact(x, y):
        stack = [s.translate(V(0.35 * x, 0.35 * y, 0)) for s in lid_stack]
        on_base = sum(volume(a, base) for a in stack)
        # the mini lies loose in its bay, so it moves with the lid and is left out
        on_other = sum(volume(a, b) for a in stack for b in lower
                       if b is not base and b is not dummies["mini"])
        return on_base, on_other

    hits = [contact(x, y) for x, y in moves]
    check(8, "closed lid shifted 0.35 meets the base tabs before the bezel or contents (mini aside)",
          all(b > VOL_TOL and o <= VOL_TOL for b, o in hits),
          "base/other +X -X +Y -Y: " + " ".join(f"{b:.3f}/{o:.3f}" for b, o in hits))

    a0, a1 = V(0, 0, P.LID_RIM), V(0, 1, P.LID_RIM)
    peel = {}
    for tilt in (1, 3, 5, 10, 20, 30):
        stack = [s.rotate(a0, a1, -tilt) for s in lid_stack]
        peel[tilt] = sum(volume(a, b) for a in stack for b in lower)
    lifted = lid.rotate(a0, a1, -10).BoundingBox().zmax > lid.BoundingBox().zmax + 5
    check(8, "lid peels open about its left rim (scoop side rises)",
          lifted and max(peel.values()) <= VOL_TOL,
          f"worst {max(peel.values()):.4f} mm3 over tilts {list(peel)} deg")

    others = [base, shelf] + [mags[f"mag_base_{k}"] for k in P.STATIONS]
    worst = max(volume(s.translate(V(0, 0, z)), o)
                for z in (1, 2, 4, 8) for s in board.values() for o in others)
    check(9, "board lifts out with bezel off", worst <= VOL_TOL, f"worst {worst:.4f} mm3")
    worst = max(volume(shelf.translate(V(0, 0, z)), base) for z in (1, 2, 4, 8))
    check(9, "shelf lifts out with board off", worst <= VOL_TOL, f"worst {worst:.4f} mm3")
    for side in ("button_left", "button_right"):
        gap = bezel.distance(dummies[side])
        pressed = volume(bezel.translate(V(0, 0, -0.35)), dummies[side])
        check(9, f"nib meets {side} after {P.NIB_GAP} free travel",
              close(gap, P.NIB_GAP) and pressed > VOL_TOL, f"gap {gap:.3f}")
    for (tip, hinge), x in zip(parts.paddle_x(), P.BTN_X):
        arm, travel = abs(hinge - x), P.NIB_GAP + P.BTN_TRAVEL
        strain = 150 * P.PADDLE_T * travel / arm ** 2
        side = "left" if x < P.MID else "right"
        check(9, f"{side} button tongue strain <= 0.8 percent per press", strain <= 0.8,
              f"t {P.PADDLE_T}, travel {travel:.2f}, arm {arm:.2f}: {strain:.2f} percent")


def wall_checks(made):
    base, lid = made["base"], made["lid"]

    def thick(number_name, shape, segments, minimum):
        values = [inside_length(shape, a, b) for a, b in segments]
        check(10, f"{number_name} >= {minimum}", min(values) >= minimum - LEN_TOL,
              f"min {min(values):.3f}")

    thick("end wall (sampled)", base, [((-2, 30, 5), (P.END_W + 1, 30, 5)),
                             ((P.W + 2, 34, 5), (P.W - P.END_W - 1, 34, 5))], 1.2)
    thick("side wall (sampled)", base, [((38, -2, 8), (38, P.IY0 + 1, 8)),
                              ((38, P.D + 2, 8), (38, P.IY1 - 1, 8))], 1.6)
    across = [((x - 0.5, y, z), (x + P.DIV + 0.5, y, z))
              for x, y, z in ((P.AX1, 10, 5), (P.LX1, 30, 5), (P.BX1, 30, 12))]
    for name, x in (("d4", 10), ("d6", 10), ("mini", 38), ("d8", 94), ("d12", 94)):
        y = P.BAYS[name][3]
        across.append(((x, y - 0.3, 5), (x, y + P.DIV + 0.3, 5)))
    thick("divider (sampled)", base, across, 0.9)
    thick("floor (sampled)", base, [((30, 20, -2), (30, 20, P.FLOOR + 1))], 1.0)
    thick("roof (sampled)", lid, [((30, 20, P.H - P.ROOF - 1), (30, 20, P.H + 2))], 1.6)

    outside, ring = [], []
    for part, z in ((base, 14.5), (lid, 17.5)):
        for name, (x, y) in P.STATIONS.items():
            ends = []
            if x < 10:
                ends.append((-3, y, z))
            if x > P.W - 10:
                ends.append((P.W + 3, y, z))
            if y < 10:
                ends.append((x, -3, z))
            if y > P.D - 10:
                ends.append((x, P.D + 3, z))
            outside += [inside_length(part, (x, y, z), end) for end in ends]
            dx = 1 if name in ("S1", "S2", "S5") else -1
            dy = 1 if name in ("S1", "S3", "S5") else -1
            step = 4.5 / math.sqrt(2)
            z_ring = 15.5 if part is base else 17.5
            ring.append(inside_length(part, (x, y, z_ring), (x + dx * step, y + dy * step, z_ring)))
    check(10, "outside magnet (sampled) >= 0.85", min(outside) >= 0.85 - LEN_TOL, f"min {min(outside):.3f}")
    check(10, "post ring (sampled) >= 0.65", min(ring) >= 0.65 - LEN_TOL, f"min {min(ring):.3f}")

    sx = P.CX0 + P.SCOOP_X_OFFSET + P.SCOOP_W / 2
    toe = P.BX0 + 2
    holes = []
    for z in (1.5, 5, 10, 14, 15.7):
        area = section(base, "z", z).buffer(1e-3)
        for piece in getattr(area, "geoms", [area]):
            holes += [(z, round(Polygon(r).area, 3)) for r in piece.interiors
                      if Polygon(r).area < 2]
    check(10, "no sealed slivers in base sections", not holes, f"{holes}" if holes else "none")

    thick("behind scoop and toe pockets", base,
          [((sx, -2, 14.5), (sx, P.IY0 + 0.5, 14.5)),
           ((toe, -2, 14.5), (toe, P.IY0 + 0.5, 14.5)),
           ((2 * P.MID - toe, -2, 14.5), (2 * P.MID - toe, P.IY0 + 0.5, 14.5))], 0.8)
    thick("behind snap pocket", base, [((P.MID, P.D + 2, 9.5), (P.MID, P.IY1 - 0.5, 9.5))], 1.0)


def volume_checks(made):
    details["mass"] = {}
    for name, concept in (("base", 22.7), ("lid", 18.0), ("bezel", 1.5)):
        cm3 = made[name].Volume() / 1000
        details["mass"][name] = {"cm3": round(cm3, 2), "PETG_g": round(cm3 * 1.27, 1),
                                 "ASA_g": round(cm3 * 1.07, 1)}
        diff = 100 * (cm3 / concept - 1)
        check(11, f"{name} volume vs concept {concept} cm3", abs(diff) <= 10,
              f"{cm3:.2f} cm3 ({diff:+.0f} percent), PETG {cm3 * 1.27:.1f} g, "
              f"ASA {cm3 * 1.07:.1f} g", warn=True)
    total = sum(m["cm3"] for m in details["mass"].values())
    report(11, "total at solid density", "INFO",
           f"{total:.2f} cm3, PETG {total * 1.27:.1f} g, ASA {total * 1.07:.1f} g")


def expected_overhangs(name):
    """Boxes (x0, x1, y0, y1, z0, z1) where an overhang is by design."""
    toes = (P.BX0, P.BX0 + P.TOE_W + 0.25)
    both = (toes, parts.mirror_x(*toes))
    if name == "base":
        sx = P.BX0 + P.SWITCH_X_OFFSET
        boxes = {"switch slot": (sx, sx + P.SWITCH_W, 0, P.IY0, *P.SWITCH_Z),
                 "reset slot": (P.LX1, P.BX0, *P.RESET_Y, *P.RESET_Z),
                 "snap pocket": (P.MID - P.SNAP_POCKET_W / 2, P.MID + P.SNAP_POCKET_W / 2,
                                 P.IY1, P.IY1 + P.SNAP_POCKET_D, *P.SNAP_POCKET_Z)}
        for i, (x0, x1) in enumerate(both):
            boxes[f"toe pocket {i + 1}"] = (x0, x1, P.IY0 - P.TOE_POCKET_D, P.IY0,
                                            *P.TOE_POCKET_Z)
        return boxes
    return {}


def overhang_checks(made):
    limit = -math.sin(math.radians(45)) - 0.01
    for name, up in (("base", 1), ("lid", -1), ("bezel", -1)):
        shape = made[name]
        bb = shape.BoundingBox()
        bed = bb.zmin if up == 1 else -bb.zmax
        found, other = set(), []
        for face in shape.Faces():
            verts, tris = face.tessellate(0.01, 0.1)
            points = np.array([v.toTuple() for v in verts])
            area = 0.0
            for tri in tris:
                a, b, c = points[list(tri)]
                normal = np.cross(b - a, c - a)
                size = np.linalg.norm(normal)
                if size < 1e-9:
                    continue
                down = normal[2] / size * up
                on_bed = all(abs(up * p[2] - bed) < 0.01 for p in (a, b, c))
                if down < limit and not on_bed:
                    area += size / 2
            if area < 0.05:
                continue
            f = face.BoundingBox()
            span = (f.xmin, f.xmax, f.ymin, f.ymax, f.zmin, f.zmax)
            for label, box in expected_overhangs(name).items():
                if all(span[i] >= box[i] - 0.06 and span[i + 1] <= box[i + 1] + 0.06
                       for i in (0, 2, 4)):
                    found.add(label)
                    break
            else:
                other.append("x %.1f..%.1f y %.1f..%.1f z %.1f..%.1f (%.1f mm2)"
                             % (*span, area))
        check(12, f"{name} overhangs over 45 degrees", not other,
              ("expected only: " + (", ".join(sorted(found)) or "none")) if not other
              else "unexpected: " + "; ".join(other), warn=True)


def snap_strain(deflect):
    """(root, relief) surface strain in percent, smooth end-loaded beam from the gusset end."""
    mid = sum(P.SNAP_HOOK_Z) / 2
    length = P.BEZEL_Z0 - P.SNAP_GUSSET - mid
    root = 150 * P.SNAP_T * deflect / length ** 2
    arm = P.SNAP_RELIEF_TOP + P.SNAP_RELIEF - mid
    relief = root * arm / length * (P.SNAP_T / (P.SNAP_T - P.SNAP_RELIEF)) ** 2
    return root, relief


def strain_info():
    deflect = P.SNAP_HOOK - P.SNAP_GAP
    root, relief = snap_strain(deflect)
    report(13, "snap strain, straight press", "INFO",
           f"t {P.SNAP_T}, d {deflect:.2f}: {root:.2f} at root, {relief:.2f} in relief, percent")


# measured or assumed inputs changed by one line each, as a user would
EDITS = {
    "PCB_T 1.6": [("PCB_W, PCB_L, PCB_T = 25.5, 60.8, 1.2", "PCB_W, PCB_L, PCB_T = 25.5, 60.8, 1.6")],
    "PCB_L 62": [("PCB_W, PCB_L, PCB_T = 25.5, 60.8, 1.2", "PCB_W, PCB_L, PCB_T = 25.5, 62.0, 1.2")],
    "REAR_DEPTH 4.0": [("REAR_DEPTH = 3.5", "REAR_DEPTH = 4.0")],
    "BTN 3.3 in, 2.2 high": [("BTN_FROM_USB = 2.3", "BTN_FROM_USB = 3.3"),
                             ("BTN_H = 2.5", "BTN_H = 2.2")],
    "D8 24.5": [("D8_TIPS, D8_H = 24.0", "D8_TIPS, D8_H = 24.5")],
    "D10 15.5": [("D10_FLATS, D10_H = 14.5", "D10_FLATS, D10_H = 15.5")],
    "DPCT 15.5": [("DPCT_FLATS, DPCT_H = 14.5", "DPCT_FLATS, DPCT_H = 15.5")],
}


def parameter_checks():
    """Re-derive the layout with edited inputs; arithmetic only, no solids rebuilt."""
    source = Path(P.__file__).read_text(encoding="utf-8")
    for label, edits in EDITS.items():
        text = source
        for old, new in edits:
            if old not in text:
                check(14, f"edit {label}", False, f"line not found: {old}", warn=True)
            text = text.replace(old, new)
        q = {"__name__": "edited"}
        exec(compile(text, "params-edit", "exec"), q)
        post = 99.0
        for name, shape in q["DIE_OUTLINES"].items():
            x0, x1, y0, y1 = q["BAYS"][name]
            saved = {k: getattr(P, k) for k in ("BAYS", "DIE_SIZE", "DIE_OUTLINES")}
            for k in saved:
                setattr(P, k, q[k])
            try:
                cx, cy = P.die_centre(name)
            finally:
                for k, v in saved.items():
                    setattr(P, k, v)
            outline = Polygon([(cx + x, cy + y) for x, y in shape])
            post = min(post, *(outline.distance(Point(p)) - q["POST_D"] / 2
                               for p in q["STATIONS"].values()))
        gap = q["NIB_Z0"] - q["PCB_Z1"] - q["BTN_H"]
        lip = q["BASE_RIM"] - q["TOE_POCKET_Z"][1]
        over = q["TOE_Z0"] - q["PCB_Z1"]
        ok = post >= 0.5 - LEN_TOL and close(gap, q["NIB_GAP"]) and lip >= 0.4 - LEN_TOL \
            and over >= 0
        check(14, f"layout follows edit {label}", ok,
              f"die to post {post:.2f}, nib gap {gap:.2f}, toe lip {lip:.2f}, "
              f"toe over PCB {over:.2f}, box {q['W']} x {q['D']}")


def write_reports():
    OUT.mkdir(exist_ok=True)
    result = {"box_mm": [P.W, P.D, P.H], "rows": rows, **details}
    with open(OUT / "validation.json", "w", newline="\n") as f:
        json.dump(result, f, indent=1)
    lines = ["# Turnkeep v2 compact CAD validation", "",
             "| # | Status | Check | Measured |", "|---|---|---|---|"]
    lines += [f"| {r['check']} | {r['status']} | {r['name']} | {r['measured']} |" for r in rows]
    with open(OUT / "validation.md", "w", newline="\n") as f:
        f.write("\n".join(lines) + "\n")


def main():
    made = {"base": parts.base(), "lid": parts.lid(), "bezel": parts.bezel(),
            "shelf": parts.shelf()}
    dummies = parts.content_dummies()
    mags = {**parts.magnets("base"), **parts.magnets("lid")}
    size_checks(made)
    solid_checks(made)
    coupon_checks()
    seam_checks(made, mags)
    pocket_depth_checks(made)
    collision_checks(made, dummies, mags)
    clearance_checks(made)
    motion_checks(made, dummies, mags)
    wall_checks(made)
    volume_checks(made)
    overhang_checks(made)
    strain_info()
    parameter_checks()
    write_reports()
    fails = sum(r["status"] == "FAIL" for r in rows)
    warns = sum(r["status"] == "WARN" for r in rows)
    print(f"{len(rows)} rows, {fails} FAIL, {warns} WARN")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
