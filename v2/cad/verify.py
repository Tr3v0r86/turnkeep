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
    print2 = all(close(a, b, 0.05) for a, b in zip(size, (115.8, 66.7, 28.8)))
    check(1, "matches print 2 size 115.8 x 66.7 x 28.8", print2, "%.2f x %.2f x %.2f" % size,
          warn=not nominal_dice())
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
    expected = {"base": 1, "lid": 1, "bezel": 1, "guard": 1, "coupon_a": 6, "coupon_b": 2,
                "coupon_b2": 2, "coupon_c": 1, "coupon_dock": 2}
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
    x = sum(P.STEP_X) / 2 + 9
    for wall, y in (("front", P.IY0 / 2), ("back", P.IY1 + 0.4)):
        step_top = max(p[2] for _, a, b in probe(base, (x, y, 14.9), (x, y, 40)) for p in (a, b))
        window = min(p[2] for _, a, b in probe(lid, (x, y, 14), (x, y, 40)) for p in (a, b))
        check(3, f"stepped {wall} wall: base to BOARD_RIM, 0.4 under the lid window",
              close(step_top, P.BOARD_RIM) and close(window - step_top, P.REVEAL),
              f"base {step_top:.2f}, lid {window:.2f}")
    z = (P.LID_RIM + P.BOARD_RIM) / 2
    edge = max(p[0] for _, a, b in probe(lid, (P.STEP_X[0] - 8, 0.8, z), (P.STEP_X[0] + 4, 0.8, z))
               for p in (a, b))
    check(3, "step seam gap 0.5 in X", close(P.STEP_X[0] - edge, 0.5), f"{P.STEP_X[0] - edge:.2f}")

    top = {round(mags[f"mag_base_{k}"].BoundingBox().zmax, 3) for k in P.STATIONS}
    bottom = {round(mags[f"mag_lid_{k}"].BoundingBox().zmin, 3) for k in P.STATIONS}
    check(4, "magnet faces at Z 16.0", top == {16.0} and bottom == {16.0},
          f"base tops {sorted(top)}, lid bottoms {sorted(bottom)}")
    axes_base = cylinders(base, P.MAG_POCKET_BASE_D / 2)
    axes_lid = cylinders(lid, P.MAG_POCKET_LID_D / 2)
    wanted = {(round(x, 3), round(y, 3)) for x, y in P.STATIONS.values()}
    check(4, f"{len(P.STATIONS)} pocket pairs coaxial", axes_base == axes_lid == wanted,
          f"{len(axes_base)} base, {len(axes_lid)} lid, identical={axes_base == axes_lid}")
    proud_base, proud_lid = P.CONTACT - base_rim, lid_rim - P.CONTACT
    check(4, "0.2 proud of both rims", close(proud_base, 0.2) and close(proud_lid, 0.2),
          f"base {proud_base:.2f}, lid {proud_lid:.2f}")
    gap_b = P.MAG_POCKET_BASE_D / 2 - P.MAG_D / 2
    gap_l = P.MAG_POCKET_LID_D / 2 - P.MAG_D / 2
    check(4, "radial gap 0.075 base, 0.125 lid (pocket radii found)", close(gap_b, 0.075, 0.001)
          and close(gap_l, 0.125, 0.001) and len(axes_base) == len(P.STATIONS)
          and len(axes_lid) == len(P.STATIONS),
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
    check(4, f"pocket floors probed: base {want_floor:.1f}, lid {want_roof:.1f}",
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
    base, lid, bezel, guard = (made[k] for k in ("base", "lid", "bezel", "guard"))
    board = {k: dummies[k] for k in
             ("pcb", "glass", "usb", "rear_parts", "button_left", "button_right")}
    joints = parts.joint_dummies()

    hit = volume(bezel, base)
    check(7, "bezel-base intersection", hit <= VOL_TOL, f"{hit:.4f} mm3")
    bb = bezel.BoundingBox()
    hook, nub = bb.ymax - P.IY1, P.IY0 - bb.ymin
    check(7, "snap hook engagement >= 0.3", hook >= 0.3 - LEN_TOL, f"{hook:.2f}")
    check(7, "toe nub engagement >= 0.5", nub >= 0.5 - LEN_TOL, f"{nub:.2f}")

    insert = assembly_checks.toe_insertion(base, bezel, {**board, **joints})
    details["toe_insertion"] = insert
    check(7, "bezel toe end can go in and out (section search)", insert["found"],
          f"max tilt {insert['max_tilt_deg']} deg, Y shift {insert['min_shift_y']} to "
          f"{insert['max_shift_y']}" if insert["found"] else insert["reason"])
    tilted = assembly_checks.toe_insertion(base, bezel, {**board, **joints},
                                           start_tilt=10)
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
    lip = P.BOARD_RIM - P.TOE_POCKET_Z[1]
    check(10, "wall over toe pockets >= 0.4", lip >= 0.4 - LEN_TOL, f"{lip:.2f}")

    y = parts.snap_faces()[1] - P.SNAP_ROOT_T - P.SNAP_GUSSET / 3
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
        strain = snap_strain(worst)
        check(7, "snap leg while swinging in (strain <= 1.0 percent)", strain <= 1.0,
              f"needs {worst:.2f} tip deflection, peak strain {strain:.2f} percent", warn=True)

    swung = assembly_checks.body_swing(base, bezel, board)
    check(7, "bezel body swings down clear (snap leg excluded)", swung <= 0.05,
          f"worst overlap {swung:.3f} mm3 over tilts 1 to 10 deg")
    held = {"cell +Y": (dummies["cell"], (0, 0.6, 0)), "cell -Y": (dummies["cell"], (0, -0.6, 0)),
            "cell +X": (dummies["cell"], (0.4, 0, 0)), "cell -X": (dummies["cell"], (-0.4, 0, 0)),
            "guard +Y": (guard, (0, 0.5, 0)), "guard -Y": (guard, (0, -0.5, 0))}
    loose = [k for k, (s, v) in held.items() if volume(s.translate(V(*v)), base) <= 1e-4]
    check(9, "cell stopped at Y 0.6 and X 0.4; guard at Y 0.5", not loose,
          "all stopped" if not loose else "free: " + ", ".join(loose))
    swollen = parts.cell_dummy(swollen=True)
    path = assembly_checks.switch_path(base)
    check(7, "switch goes in first (lower at the back, slide forward)",
          path <= VOL_TOL, f"{path:.4f} mm3; no switch chosen")
    path = assembly_checks.lift_path(dummies["cell"], [base, dummies["switch"]])
    check(7, "cell lowers straight in, switch fitted", path <= VOL_TOL, f"{path:.4f} mm3")
    path = assembly_checks.lift_path(guard, [base, dummies["cell"], dummies["switch"]])
    check(7, "guard lowers straight in over the cell", path <= VOL_TOL, f"{path:.4f} mm3")
    pins = parts.pin_corridor()
    path = max(assembly_checks.lift_path(s, [base, guard, swollen, dummies["switch"]])
               for s in [*board.values(), *pins.values(), *joints.values()])
    check(9, "board with pins lowers straight in and lifts out", path <= VOL_TOL,
          f"worst {path:.4f} mm3 over lifts 0 to 15")

    lid_stack = [lid, dummies["felt"]] + [mags[f"mag_lid_{k}"] for k in P.STATIONS]
    lower = [base, bezel, guard] + [s for n, s in dummies.items() if n != "felt"]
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
    peel, brush = {}, 0.0
    for tilt in (1, 3, 5, 10, 20, 30):
        stack = [s.rotate(a0, a1, -tilt) for s in lid_stack]
        peel[tilt] = sum(volume(a, b) for a in stack for b in lower if b is not dummies["mini"])
        brush = max(brush, sum(volume(a, dummies["mini"]) for a in stack))
    lifted = lid.rotate(a0, a1, -10).BoundingBox().zmax > lid.BoundingBox().zmax + 5
    check(8, "lid peels open about its left rim (scoop side rises), loose mini aside",
          lifted and max(peel.values()) <= VOL_TOL,
          f"worst {max(peel.values()):.4f} mm3 over tilts {list(peel)} deg")
    check(8, "peeling lid misses the mini (full-block stand-in)", brush <= VOL_TOL,
          f"post S7 brushes its top front corner, worst {brush:.2f} mm3; mini is loose"
          if brush > VOL_TOL else "clear", warn=True)

    b0, b1 = V(0, P.D, P.LID_RIM), V(1, P.D, P.LID_RIM)
    other, mini = 0.0, {}
    for tilt in (1, 3, 6, 10):
        stack = [s.rotate(b0, b1, -tilt) for s in lid_stack]
        other = max(other, sum(volume(a, b) for a in stack for b in lower
                               if b is not dummies["mini"]))
        mini[tilt] = sum(volume(a, dummies["mini"]) for a in stack)
    check(8, "lid peels about its back rim (front rises), loose mini aside", other <= VOL_TOL,
          f"worst {other:.4f} mm3")
    check(8, "back rim peel misses the mini (full-block stand-in)", max(mini.values()) <= VOL_TOL,
          "lid front wall meets its top front edge: " + " ".join(
              f"{t} deg {v:.2f}" for t, v in mini.items()) + " mm3"
          if max(mini.values()) > VOL_TOL else "clear", warn=True)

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
              for x, y, z in ((P.AX1, 10, 5), (P.LX1, 30, 5), (P.BX1, 30, 14))]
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
            dy = 1 if name in ("S1", "S3", "S5", "S7") else -1
            step = 4.5 / math.sqrt(2)
            z_ring = 15.5 if part is base else 17.5
            ring.append(inside_length(part, (x, y, z_ring), (x + dx * step, y + dy * step, z_ring)))
    check(10, "outside magnet (sampled) >= 0.85", min(outside) >= 0.85 - LEN_TOL, f"min {min(outside):.3f}")
    check(10, "post ring (sampled) >= 0.65", min(ring) >= 0.65 - LEN_TOL, f"min {min(ring):.3f}")

    sx = P.CX0 + P.SCOOP_X_OFFSET + P.SCOOP_W / 2
    toe = P.BX0 + 2
    holes = []
    for z in (1.5, 4.5, 5, 10, 14, P.BASE_RIM - 0.1, P.BOARD_RIM - 0.2):
        area = section(base, "z", z).buffer(1e-3)
        for piece in getattr(area, "geoms", [area]):
            holes += [(z, round(Polygon(r).area, 3)) for r in piece.interiors
                      if Polygon(r).area < 2]
    check(10, "no sealed slivers in base sections", not holes, f"{holes}" if holes else "none")

    zt = sum(P.TOE_POCKET_Z) / 2
    thick("behind scoop and toe pockets", base,
          [((sx, -2, 14.5), (sx, P.IY0 + 0.5, 14.5)),
           ((toe, -2, zt), (toe, P.IY0 + 0.5, zt)),
           ((2 * P.MID - toe, -2, zt), (2 * P.MID - toe, P.IY0 + 0.5, zt))], 0.8)
    zs = sum(P.SNAP_POCKET_Z) / 2
    thick("behind snap pocket", base, [((P.MID, P.D + 2, zs), (P.MID, P.IY1 - 0.5, zs))], 1.0)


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
        for i, x in enumerate(P.DOCK_X):
            boxes[f"dock pocket {i + 1}"] = (x - P.DOCK_R, x + P.DOCK_R, P.D - P.DOCK_DEPTH, P.D,
                                             P.DOCK_Z - P.DOCK_R, P.DOCK_Z + P.DOCK_R
                                             + P.DOCK_CREST)
        return boxes
    if name == "lid":
        z = P.H - P.DOCK_Z
        return {f"dock pocket {i + 1}": (x - P.DOCK_R, x + P.DOCK_R, P.D - P.DOCK_DEPTH, P.D,
                                         z - P.DOCK_R - P.DOCK_CREST, z + P.DOCK_R)
                for i, x in enumerate(P.DOCK_X)}
    return {}


def overhang_checks(made):
    limit = -math.sin(math.radians(45)) - 0.01
    for name, up in (("base", 1), ("lid", -1), ("bezel", -1), ("guard", -1)):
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
    """Peak surface strain in percent for a tip deflection, tapered beam to the gusset end."""
    lo, hi = parts.snap_faces()
    load = sum(P.SNAP_HOOK_Z) / 2
    root = P.BEZEL_Z0 - P.SNAP_GUSSET
    j0 = P.BOARD_RIM + P.SNAP_JOG_Z
    z = np.linspace(load, root, 2000)
    outer = np.interp(z, [j0, j0 + lo - hi], [lo, hi])
    inner = np.interp(z, [P.SNAP_TAPER_Z0, root], [lo - P.SNAP_LOW_T, hi - P.SNAP_ROOT_T])
    t = outer - inner
    s = z - load
    compliance = np.sum(s ** 2 / t ** 3) * (z[1] - z[0])
    return float(100 * deflect * np.max(s / t ** 2) / (2 * compliance))


def strain_info():
    deflect = P.SNAP_HOOK - P.SNAP_GAP
    report(13, "snap strain, straight press", "INFO",
           f"t {P.SNAP_LOW_T} to {P.SNAP_ROOT_T}, d {deflect:.2f}: peak {snap_strain(deflect):.2f} "
           "percent")
    free = parts.snap_faces()[0] - P.SNAP_LOW_T - P.PCB_Y1
    worst = snap_strain(free)
    check(13, "snap leg pried against the board (strain <= 1.0 percent)", worst <= 1.0,
          f"free gap {free:.2f} to the PCB: peak {worst:.2f} percent; do not pry the leg", warn=True)


def run_edited(source, edits, label):
    """Exec params.py with lines replaced."""
    for old, new in edits:
        if old not in source:
            check(14, f"edit {label}", False, f"line not found: {old}", warn=True)
        source = source.replace(old, new)
    q = {"__name__": "edited"}
    exec(compile(source, "params-edit", "exec"), q)
    return q


def pin_checks(made, dummies):
    base, bezel, guard = made["base"], made["bezel"], made["guard"]
    pins = list(parts.pin_corridor().values())
    swollen = parts.cell_dummy(swollen=True)
    joints = parts.joint_dummies()

    def gap(a):
        return min(p.distance(a) for p in pins)

    bodies = {"base": base, "guard": guard, "swollen cell": swollen,
              "switch": dummies["switch"], "bezel": bezel}
    overlaps = {k: sum(volume(p, s) for p in pins) for k, s in bodies.items()}
    check(15, "header pins (full-length rows) overlap nothing", max(overlaps.values()) <= VOL_TOL,
          " ".join(f"{k} {v:.3f}" for k, v in overlaps.items()))
    got = {k: gap(s) for k, s in bodies.items()}
    check(15, f"pin clearance: guard >= {P.PIN_CLEAR}", got["guard"] >= P.PIN_CLEAR - LEN_TOL,
          f"{got['guard']:.3f}")
    check(15, "pin clearance: base end stops and supports >= 0.1", got["base"] >= 0.1 - LEN_TOL,
          f"{got['base']:.3f}")
    stops = [s for s in parts._board_supports()
             if s.BoundingBox().zmax < P.PCB_Z0 + 0.01]
    supports = min(gap(s) for s in stops + parts._stops())
    check(15, "pin clearance: supports and ribs (end stops apart) >= 0.4", supports >= 0.4 - LEN_TOL,
          f"{supports:.3f}")
    check(15, "pin clearance: cell >= 0.9", got["swollen cell"] >= 0.9 - LEN_TOL,
          f"{got['swollen cell']:.3f}")
    rear = dummies["rear_parts"]
    air = guard.distance(rear)
    check(15, "guard to parts under the PCB >= 0.3", air >= 0.3, f"{air:.3f}")
    rail = min(guard.intersect(parts.box(0, P.W, 0, P.D, 0, P.CELL_Z1 - 0.5)).distance(c)
               for c in [dummies["cell"]])
    check(15, "guard rails to the cell >= 0.2", rail >= 0.2 - LEN_TOL, f"{rail:.3f}")
    below = P.PIN_TIP_Z - max(P.FLOOR, P.CELL_SIDE_RIB_TOP)
    check(15, "pin tips >= 2.0 above floor ribs", below >= 2.0 - LEN_TOL, f"{below:.2f}")
    cover = P.PIN_TIP_Z - guard.BoundingBox().zmin
    check(15, "guard rails reach >= 0.8 below the pin tips", cover >= 0.8 - LEN_TOL, f"{cover:.2f}")
    top = made["bezel"].distance(dummies["felt"])
    check(15, "bezel top to lid felt >= 0.5", top >= 0.5 - LEN_TOL, f"{top:.2f}")
    over_cell = guard.intersect(parts.box(P.MID - 5, P.MID + 5, 10, 40, 0, P.PCB_Z0))
    bed = over_cell.BoundingBox().zmin - swollen.BoundingBox().zmax
    check(15, f"guard clears the {P.CELL_H} mm cell plus {P.CELL_SWELL} swell",
          bed >= -LEN_TOL, f"cell top {P.CELL_Z1:.2f}, swelled {swollen.BoundingBox().zmax:.2f}, "
          f"guard underside {over_cell.BoundingBox().zmin:.2f}")
    a, b = P.SUP_X
    for label, y in (("front", P.PCB_Y0 + 0.5), ("rear", P.PCB_Y1 - 0.5)):
        under = [inside_length(base, (P.MID + s * (a + b) / 2, y, P.PCB_Z0 - 1),
                               (P.MID + s * (a + b) / 2, y, P.PCB_Z0)) for s in (-1, 1)]
        check(15, f"PCB carried at the {label} end, both sides", min(under) >= 0.99,
              " ".join(f"{u:.2f}" for u in under))
    hit = max(volume(j, s) for j in joints.values() for s in (bezel, base))
    near = min(j.distance(bezel) for j in joints.values())
    check(15, f"display-side solder joints (from {P.PIN_JOINT_FROM_USB} behind the USB end) "
          "clear bezel and base", hit <= VOL_TOL, f"overlap {hit:.3f}, nearest {near:.2f}")


def hang_checks(made, dummies):
    bezel = made["bezel"]
    widths, thicks = [], []
    y0 = P.IY0 + P.BEZEL_END_GAP
    for x0, x1 in parts._toe_x():
        xm = (x0 + x1) / 2
        for i in range(5):
            z = P.TOE_Z0 + (P.BEZEL_Z0 - P.TOE_Z0) * (0.02 + 0.22 * i)
            thicks.append(inside_length(bezel, (xm, y0 - 0.001, z), (xm, y0 + 8, z)))
            widths.append(inside_length(bezel, (x0 - 0.5, y0 + 0.8, z), (x1 + 0.5, y0 + 0.8, z)))
    check(16, f"toe section at 5 heights >= {P.HANG_MIN}",
          min(widths + thicks) >= P.HANG_MIN - LEN_TOL,
          f"X min {min(widths):.2f}, Y {min(thicks):.2f} to {max(thicks):.2f}")
    root = parts.snap_faces()[1] - P.SNAP_ROOT_T
    xl = P.BX0 + P.LUG_GAP + P.LUG_W / 2
    z = P.LUG_Z0 + 0.5
    lug = (inside_length(bezel, (xl - 2, root - 0.8, z), (xl + 2, root - 0.8, z)),
           inside_length(bezel, (xl, root - 3, z), (xl, root + 0.5, z)))
    check(16, f"lug section >= {P.HANG_MIN}", min(lug) >= P.HANG_MIN - LEN_TOL,
          "%.2f x %.2f" % lug)
    toes = bezel.intersect(parts.box(P.BX0, P.BX1, 0, P.IY0 + P.BEZEL_END_GAP + P.TOE_ROOT_L
                                     + 0.1, 0, P.BEZEL_Z0 - 0.05))
    for name, least in (("glass", 0.8), ("pcb", 0.4), ("button_left", 0.2), ("button_right", 0.2)):
        shape = toes if name != "button_left" and name != "button_right" else bezel.intersect(
            parts.box(P.BX0, P.BX1, 0, 8, 0, P.PCB_Z1 + P.BTN_H))
        got = shape.distance(dummies[name])
        check(16, f"seated toe to {name} >= {least}", got >= least - LEN_TOL, f"{got:.2f}")


def divider_station_checks(made, dummies, mags):
    base, lid = made["base"], made["lid"]
    r = P.POST_D / 2
    mini = dummies["mini"].BoundingBox()
    for name in P.DIV_STATIONS:
        x, y = P.STATIONS[name]
        die = min(Polygon(parts.die_polygon(n)).distance(Point(x, y)) - r for n in P.DIE_OUTLINES)
        gap = Point(x, y).distance(Polygon([(mini.xmin, mini.ymin), (mini.xmax, mini.ymin),
                                            (mini.xmax, mini.ymax), (mini.xmin, mini.ymax)])) - r
        bezel = P.BX0 - P.DIV - (x + r)
        notch = P.NOTCH_X[0] - (x + r)
        check(17, f"{name}: dice >= 0.5, mini >= 0.3, lid boss to bezel >= 0.45, notch >= 2",
              die >= 0.5 and gap >= 0.3 - LEN_TOL and bezel >= 0.45 and notch >= 2,
              f"die {die:.2f}, mini {gap:.2f}, bezel {bezel:.2f}, notch {notch:.2f}")
    gap = lid.distance(made["bezel"])
    check(17, "lid to bezel >= 0.45", gap >= 0.45 - LEN_TOL, f"{gap:.3f}")


def dock_checks(made, dummies, mags):
    base, lid = made["base"], made["lid"]
    tray = parts.docked_tray(lid)
    base_m = parts.dock_magnets("base")
    lid_m = parts.dock_magnets("lid")
    docked = {k: parts.docked_tray(s) for k, s in lid_m.items()}
    others = [base, made["bezel"], *base_m.values()]
    hit = sum(volume(a, b) for a in [tray, *docked.values()] for b in others)
    bb = tray.BoundingBox()
    check(18, "docked tray against base, bezel and discs: no overlap, stands on the table",
          hit <= VOL_TOL and close(bb.zmin, 0) and close(bb.ymin, P.D),
          f"overlap {hit:.4f}, z {bb.zmin:.2f}, y from {bb.ymin:.2f}")
    worst, faces = 0.0, []
    for side in ("left", "right"):
        a = base_m[f"mag_dock_base_{side}"].BoundingBox()
        b = docked[f"mag_dock_lid_{side}"].BoundingBox()
        worst = max(worst, abs((a.xmin + a.xmax) - (b.xmin + b.xmax)) / 2,
                    abs((a.zmin + a.zmax) - (b.zmin + b.zmax)) / 2)
        faces.append(b.ymin - a.ymax)
    check(18, "dock discs coaxial within 0.01, face gap 0.2",
          worst <= LEN_TOL and all(close(f, 0.2) for f in faces),
          f"axis error {worst:.4f}, gaps " + " ".join(f"{f:.2f}" for f in faces))
    x0, x1 = P.DOCK_X
    check(18, "dock discs symmetric about the middle of the box",
          close(x0 + x1, P.W), f"X {x0:.1f} and {x1:.1f} of {P.W}")
    discs = [*base_m.items(), *lid_m.items()]
    parts_ = [base, lid, made["bezel"], made["guard"], *dummies.values(), *mags.values()]
    bad = [f"{k} {v:.3f}" for k, s in discs for o in parts_ for v in [volume(s, o)] if v > VOL_TOL]
    check(18, "dock discs overlap nothing", not bad, "0 overlaps" if not bad else "; ".join(bad))
    die, post = 99.0, 99.0
    who = ""
    for bx0, bx1 in P.DOCK_BOSS_X:
        boss = Polygon([(bx0, P.DOCK_Y_IN), (bx1, P.DOCK_Y_IN), (bx1, P.IY1), (bx0, P.IY1)])
        for n in P.DIE_OUTLINES:
            d = boss.distance(Polygon(parts.die_polygon(n)))
            if d < die:
                die, who = d, n
    check(18, "dock boss to dice >= 0.5", die >= 0.5 - LEN_TOL, f"min {die:.3f} ({who})")
    for name, (x, y) in P.STATIONS.items():
        for dx in P.DOCK_X:
            z_base = (P.CONTACT - P.MAG_T) - (P.DOCK_Z + P.DOCK_R)
            z_lid = (P.H - P.DOCK_Z - P.DOCK_R - P.DOCK_CREST) - (P.CONTACT + P.MAG_T + P.EPOXY)
            plan = math.hypot(max(abs(x - dx) - P.DOCK_R, 0),
                              max(P.D - P.DOCK_DEPTH - y, 0)) - P.MAG_POCKET_LID_D / 2
            post = min(post, max(plan, z_base), max(plan, z_lid))
    check(18, "dock pocket to closure pocket >= 0.65", post >= 0.65 - LEN_TOL, f"min {post:.3f}")
    bosses = [s for w in ("base", "lid") for s in parts.dock_bosses(w)]
    near = min(s.distance(made["bezel"]) for s in bosses)
    check(18, "dock bosses to bezel >= 0.5", near >= 0.5, f"{near:.2f}")
    skin = [inside_length(s, (x, P.D - P.DOCK_DEPTH + 0.001, z), (x, P.DOCK_Y_IN - 2, z))
            for s, z in ((base, P.DOCK_Z), (lid, P.H - P.DOCK_Z)) for x in P.DOCK_X]
    check(18, f"dock skin behind the disc >= {P.DOCK_SKIN}", min(skin) >= P.DOCK_SKIN - LEN_TOL,
          f"min {min(skin):.2f}")
    crest = []
    for s, z, up in ((base, P.DOCK_Z, 1), (lid, P.H - P.DOCK_Z, -1)):
        for x in P.DOCK_X:
            y = P.IY1 - 0.5          # inside the cavity, where only the boss covers the pocket
            start = z + up * (P.DOCK_R + P.DOCK_CREST + 0.001)
            crest.append(inside_length(s, (x, y, start), (x, y, start + up * 6)))
    check(18, f"dock pocket crest >= {P.MIN_WALL}", min(crest) >= P.MIN_WALL - LEN_TOL,
          f"min {min(crest):.2f}")
    check(18, "tray height holds the dock boss", P.TRAY_H >= P.DOCK_TOP + 0.3,
          f"tray {P.TRAY_H:.2f}, boss {P.DOCK_TOP:.2f}")
    floor = (P.W - 2 * P.END_W) * (P.IY1 - P.IY0)
    lost = sum((x1 - x0) * (P.IY1 - P.DOCK_Y_IN) for x0, x1 in P.DOCK_BOSS_X)
    lost += len(P.STATIONS) * math.pi * P.POST_D ** 2 / 4
    report(18, "tray floor taken by posts and dock bosses", "INFO",
           f"at most {100 * lost / floor:.1f} percent")
    br, mu = 1.29, 4e-7 * math.pi
    pull = lambda gap: _pull(gap, br, mu)
    report(18, "dock pull, calculated (ideal coaxial N42, not measured)", "INFO",
           f"{2 * pull(0.2):.0f} N for two pairs at 0.2 gap; closure "
           f"{len(P.STATIONS) * pull(0.2):.0f} N for {len(P.STATIONS)} pairs")


def _pull(gap, br, mu):
    """Force between two coaxial discs, stacked-disc approximation with ring charges."""
    radius, length = P.MAG_D / 2e3, P.MAG_T / 1e3
    n = 40
    r = (np.arange(n) + 0.5) / n * radius
    ra = r[:, None, None]
    rb = r[None, :, None]
    phi = ((np.arange(n) + 0.5) / n * 2 * np.pi)[None, None, :]
    rho2 = ra ** 2 + rb ** 2 - 2 * ra * rb * np.cos(phi)
    area = ra * rb * (radius / n) ** 2 * (2 * np.pi / n) * 2 * np.pi
    g = gap / 1e3
    total = 0.0
    for dz, sign in ((g, 1), (g + length, -2), (g + 2 * length, 1)):
        dz = max(dz, 2e-5)
        total += sign * np.sum(area * dz / (rho2 + dz * dz) ** 1.5)
    return float(br ** 2 / (4 * np.pi * mu) * total)


def fit_checks(made, dummies):
    """Board off centre, raised wall welds, cell lead route."""
    base, bezel, guard = made["base"], made["bezel"], made["guard"]
    board = [dummies[k] for k in ("pcb", "glass", "usb", "button_left", "button_right")]
    worst = 0.0
    for dx in (-0.3, 0.3):
        for dy in (0.0, 0.6):      # seated, and slid back during fitting
            moved = bezel.translate(V(0, dy, 0))
            worst = max(worst, sum(volume(moved, s.translate(V(dx, 0, 0))) for s in board[3:]))
    check(16, "toes miss the buttons with the board 0.3 off centre", worst <= VOL_TOL,
          f"worst overlap {worst:.4f} mm3")
    z = (P.BASE_RIM + P.BOARD_RIM) / 2
    welds = [inside_length(base, (x + P.DIV / 2, y0, z), (x + P.DIV / 2, y1, z))
             for x in (P.LX1, P.BX1)
             for y0, y1 in ((P.IY0 - 0.2, P.IY0 + 0.6), (P.IY1 - 0.6, P.IY1 + 0.2))]
    check(10, "raised dividers joined to the raised walls", min(welds) >= 0.79,
          f"min {min(welds):.2f} of 0.80")
    side = parts.box(P.BX0, P.BX0 + 1.8, P.SUP_SEAT_Y + 0.2, P.IY1 - 7.0, 4.0, 5.8)
    cross = parts.box(P.BX0, P.MID, P.IY1 - 8.8, P.IY1 - 7.0, 4.0, 5.8)
    others = [base, guard, dummies["cell"], dummies["switch"], *parts.pin_corridor().values()]
    hit = sum(volume(a, b) for a in (side, cross) for b in others)
    check(15, "1.8 mm cell lead route below the guard, rear pocket to the switch",
          hit <= VOL_TOL, f"{hit:.4f} mm3")


def cell_edit_check():
    source = Path(P.__file__).read_text(encoding="utf-8")
    q = run_edited(source, [("CELL_W, CELL_L, CELL_H = 20.0, 50.0, 9.0",
                             "CELL_W, CELL_L, CELL_H = 20.0, 50.0, 10.0")], "CELL_H 10")
    felt = q["H"] - q["ROOF"] - q["FELT"] - q["BEZEL_Z1"]
    ok = (q["W"], q["D"], q["H"]) == (P.W, P.D, P.H) and felt >= 0.5 \
        and close(q["BOARD_RIM"] - q["PCB_Z1"], 2.5) and q["PIN_TIP_Z"] - q["CELL_SIDE_RIB_TOP"] >= 2
    check(14, "layout follows edit CELL_H 10", ok,
          f"box unchanged {q['W']} x {q['D']} x {q['H']}, felt over bezel {felt:.2f}")


# measured or assumed inputs changed by one line each, as a user would
EDITS = {
    "PCB_T 1.6": [("PCB_W, PCB_L, PCB_T = 25.5, 60.8, 1.2", "PCB_W, PCB_L, PCB_T = 25.5, 60.8, 1.6")],
    "PCB_L 62": [("PCB_W, PCB_L, PCB_T = 25.5, 60.8, 1.2", "PCB_W, PCB_L, PCB_T = 25.5, 62.0, 1.2")],
    "REAR_DEPTH 4.0": [("REAR_DEPTH = 3.5", "REAR_DEPTH = 4.0")],
    "BTN 3.3 in, 2.2 high": [("BTN_FROM_USB = 2.3", "BTN_FROM_USB = 3.3"),
                             ("BTN_H = 2.5", "BTN_H = 2.2")],
    "PIN_ROW_SPACING 23.2": [("PIN_ROW_SPACING = 22.86", "PIN_ROW_SPACING = 23.2")],
    "PIN_TIP 9.0": [("PIN_TIP = 8.5 ", "PIN_TIP = 9.0 ")],
    "CELL_W 19.5": [("CELL_W, CELL_L, CELL_H = 20.0,", "CELL_W, CELL_L, CELL_H = 19.5,")],
    "CELL_L 48": [("CELL_W, CELL_L, CELL_H = 20.0, 50.0,", "CELL_W, CELL_L, CELL_H = 20.0, 48.0,")],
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
        lip = q["BOARD_RIM"] - q["TOE_POCKET_Z"][1]
        over = q["TOE_Z0"] - q["PCB_Z1"]
        pin = q["PIN_ROW_SPACING"] / 2 - q["PIN_SQ"] / 2 - q["GUARD_HALF_W"]
        rail = q["GUARD_HALF_W"] - q["GUARD_RAIL_T"] - q["CELL_W"] / 2
        rib = q["PIN_TIP_Z"] - q["CELL_SIDE_RIB_TOP"]
        ok = post >= 0.5 - LEN_TOL and close(gap, q["NIB_GAP"]) and lip >= 0.4 - LEN_TOL \
            and over >= 0 and pin >= q["PIN_CLEAR"] - LEN_TOL and rail >= 0.2 - LEN_TOL \
            and rib >= 2.0 - LEN_TOL
        check(14, f"layout follows edit {label}", ok,
              f"die to post {post:.2f}, nib gap {gap:.2f}, toe lip {lip:.2f}, "
              f"toe over PCB {over:.2f}, guard to pin {pin:.2f}, rail to cell {rail:.2f}, "
          f"box {q['W']} x {q['D']}")
    least = 2 * (P.CELL_W / 2 + 0.2 + P.GUARD_RAIL_T + P.PIN_SQ / 2 + P.PIN_CLEAR)
    widest = 2 * (P.GUARD_HALF_W - P.GUARD_RAIL_T - 0.2)
    report(14, "limits of the railed guard", "INFO",
           f"cell {P.CELL_W} wide needs pin rows >= {least:.2f} apart; rows {P.PIN_ROW_SPACING} "
           f"apart take a cell up to {widest:.2f} wide")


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
            "guard": parts.guard()}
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
    cell_edit_check()
    pin_checks(made, dummies)
    fit_checks(made, dummies)
    hang_checks(made, dummies)
    divider_station_checks(made, dummies, mags)
    dock_checks(made, dummies, mags)
    write_reports()
    fails = sum(r["status"] == "FAIL" for r in rows)
    warns = sum(r["status"] == "WARN" for r in rows)
    print(f"{len(rows)} rows, {fails} FAIL, {warns} WARN")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
