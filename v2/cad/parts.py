"""Base, lid, bezel, shelf, dummies and magnets. No exports on import.

All solids are in assembled, closed-box coordinates.
"""
import cadquery as cq

import params as P

V = cq.Vector


def box(x0, x1, y0, y1, z0, z1):
    return cq.Solid.makeBox(x1 - x0, y1 - y0, z1 - z0, V(x0, y0, z0))


def cyl(x, y, z0, z1, d):
    return cq.Solid.makeCylinder(d / 2, z1 - z0, V(x, y, z0), V(0, 0, 1))


def _prism(points, vector):
    wire = cq.Wire.makePolygon([V(*p) for p in points], close=True)
    return cq.Solid.extrudeLinear(cq.Face.makeFromWires(wire), V(*vector))


def prism_x(yz, x0, x1):
    """Extrude a (y, z) profile from x0 to x1."""
    return _prism([(x0, y, z) for y, z in yz], (x1 - x0, 0, 0))


def prism_y(xz, y0, y1):
    """Extrude an (x, z) profile from y0 to y1."""
    return _prism([(x, y0, z) for x, z in xz], (0, y1 - y0, 0))


def prism_z(xy, z0, z1):
    return _prism([(x, y, z0) for x, y in xy], (0, 0, z1 - z0))


def mirror_x(x0, x1):
    """Mirror an X range about the board centre line."""
    return 2 * P.MID - x1, 2 * P.MID - x0


def outline(z0, z1, bottom_chamfer=0.0, top_chamfer=0.0):
    w = cq.Workplane("XY").add(box(0, P.W, 0, P.D, z0, z1)).edges("|Z").fillet(P.CORNER_R)
    if bottom_chamfer:
        w = w.faces("<Z").chamfer(bottom_chamfer)
    if top_chamfer:
        w = w.faces(">Z").chamfer(top_chamfer)
    return w.val()


def fuse(solid, *others):
    return solid.fuse(*others).clean() if others else solid


def cut(solid, *tools):
    return solid.cut(*tools) if tools else solid


def only_solid(shape):
    solids = shape.Solids()
    if len(solids) != 1:
        raise ValueError(f"expected one solid, got {len(solids)}")
    return solids[0]


def screw_points():
    """Optional bezel screw bosses: in the nook and the d8 relief corner."""
    return [(P.BX0 - P.DIV - 1.9, P.IY0 + 58.4), (P.BX1 + P.DIV + 1.5, P.IY0 + 1.5)]


def _keep_region():
    """Volume that may rise above the base rim, chamfered at the top."""
    x0, x1 = P.END_W + P.TAB_CLEAR, P.W - P.END_W - P.TAB_CLEAR
    y0, y1 = P.IY0 + P.TAB_CLEAR, P.IY1 - P.TAB_CLEAR
    keep = box(x0, x1, y0, y1, P.BASE_RIM - 0.5, P.DIV_TOP)
    return cq.Workplane("XY").add(keep).faces(">Z").chamfer(P.TAB_CHAMFER).val()


def _dividers():
    z0, z1 = P.FLOOR - 0.1, P.DIV_TOP
    y0, y1 = P.IY0 - 0.1, P.IY1 + 0.1
    b = P.BAYS
    walls = [box(x, x + P.DIV, y0, y1, z0, z1) for x in (P.AX1, P.LX1, P.BX1)]
    for name in ("d4", "d6"):
        y = b[name][3]
        walls.append(box(P.AX0 - 0.1, P.AX1 + 0.1, y, y + P.DIV, z0, z1))
    y = b["mini"][3]
    walls.append(box(P.LX0 - 0.1, P.LX1 + 0.1, y, y + P.DIV, z0, z1))
    for name in ("d8", "d12"):
        y = b[name][3]
        walls.append(box(P.CX0 - 0.1, P.CX1 + 0.1, y, y + P.DIV, z0, z1))
    nook = b["d20"][1]
    if P.LX1 - nook > P.DIV:
        walls.append(box(nook, nook + P.DIV, b["d20"][2] - 0.1, y1, z0, z1))
    return walls


def _stops():
    """Cell rib, shelf stops, cell nub and switch rail, all on the board bay dividers."""
    z0 = P.FLOOR - 0.1
    rib_y0 = P.CELL_FROM_FRONT + P.CELL_L + P.CELL_RIB_GAP
    stop_y0 = P.SHELF_Y1 + P.SHELF_STOP_GAP
    y1 = stop_y0 + P.SHELF_STOP_L
    top = P.FLOOR + P.CELL_RIB_H
    out = [box(P.BX0 - 0.1, P.CELL_X0 + 3.0, rib_y0, y1, z0, top),
           box(P.CELL_X1 - 4.0, P.BX1 + 0.1, rib_y0, y1, z0, top)]
    for x0, x1 in ((P.BX0 - 0.1, P.BX0 + P.SHELF_STOP_W), (P.BX1 - P.SHELF_STOP_W, P.BX1 + 0.1)):
        out.append(box(x0, x1, stop_y0, y1, z0, P.SHELF_Z1 - P.SHELF_STOP_TOP_GAP))
    nub_x1 = P.CELL_X0 - P.CELL_DROP_SHIFT - 0.1
    out.append(box(P.BX0 - 0.1, nub_x1, *P.CELL_NUB_Y, z0, top))
    out.append(box(P.BX0 - 0.1, P.SW_X0 - 0.1, P.IY0 - 0.1, P.IY0 + P.SW_D, z0,
                   P.FLOOR + P.SW_RAIL_H))
    return out


def _board_supports():
    solids = []
    for y0, y1 in P.LEDGE_Y:
        top, tip_low = P.PCB_Z0, P.PCB_Z0 - P.LEDGE_LIP
        root_low = tip_low - P.LEDGE_PROJ
        for wall, sign in ((P.BX0, 1), (P.BX1, -1)):
            tip, inside = wall + sign * P.LEDGE_PROJ, wall - sign * 0.1
            solids.append(prism_y([(inside, top), (tip, top), (tip, tip_low),
                                   (wall, root_low), (inside, root_low)], y0, y1))
    top, tip_low = P.PCB_Z1, P.PCB_Z1 - P.STOP_LIP
    ends = [(P.IY0, P.PCB_Y0 - P.STOP_CLEAR, -1), (P.IY1, P.PCB_Y1 + P.STOP_CLEAR, 1)]
    for wall, tip, out in ends:
        inside = wall + out * 0.1
        root_low = tip_low - abs(wall - tip)
        profile = [(inside, top), (tip, top), (tip, tip_low),
                   (wall, root_low), (inside, root_low)]
        for x0, x1 in ((P.BX0, P.BX0 + P.STOP_W), mirror_x(P.BX0, P.BX0 + P.STOP_W)):
            solids.append(prism_x(profile, x0, x1))
    return solids


def _shelf_seats():
    z0, z1 = P.FLOOR - 0.1, P.SHELF_Z0
    return [box(P.BX0 - 0.1, P.BX0 + P.SEAT_LEFT_W, P.SEAT_LEFT_Y0, P.SHELF_Y1, z0, z1),
            box(P.BX1 - P.SEAT_RIGHT_W, P.BX1 + 0.1, P.SEAT_RIGHT_Y0, P.SHELF_Y1, z0, z1)]


def _toe_x():
    x0 = P.BX0 + P.TOE_GAP_X
    return [(x0, x0 + P.TOE_W), mirror_x(x0, x0 + P.TOE_W)]


def base(mag_d=P.MAG_POCKET_BASE_D):
    shell = outline(0, P.BASE_RIM, bottom_chamfer=P.BOTTOM_CHAMFER)
    body = cut(shell, box(P.END_W, P.W - P.END_W, P.IY0, P.IY1, P.FLOOR, 50))
    footprint = outline(0, 40)
    posts = [cyl(x, y, P.FLOOR - 0.1, P.BASE_RIM, P.POST_D).intersect(footprint)
             for x, y in P.STATIONS.values()]
    body = fuse(body, *_dividers(), *posts)

    # tabs: above the rim keep only what sits inside the lid, clear of its bosses
    above = cut(box(-5, P.W + 5, -5, P.D + 5, P.BASE_RIM, 50), _keep_region())
    body = cut(body, above)
    body = cut(body, *[cyl(x, y, P.BASE_RIM, 50, P.POST_D + 2 * P.BOSS_CLEAR)
                       for x, y in P.STATIONS.values()])
    # and leave no sliver of divider between the S5 boss hole and the end wall
    x, y = P.STATIONS["S5"]
    r = P.POST_D / 2 + P.BOSS_CLEAR
    body = cut(body, box(-1, x, y - r, y + r, P.BASE_RIM, 50))

    # fill the sealed void between the S5 post, the end wall and the d4 cross wall
    y = P.BAYS["d4"][3]
    fill = box(P.END_W - 0.1, P.END_W + 0.6, y - 0.55, y + 0.05, P.FLOOR - 0.1, P.BASE_RIM)
    body = fuse(body, fill, *_shelf_seats(), *_board_supports(), *_stops())

    cuts = [box(P.NOTCH_X[0], P.NOTCH_X[1], -1, P.IY0, P.NOTCH_Z[0], P.BASE_RIM + 0.01)]
    sx = P.BX0 + P.SWITCH_X_OFFSET
    cuts.append(box(sx, sx + P.SWITCH_W, -1, P.IY0, *P.SWITCH_Z))
    for x0, x1 in (( P.BX0, P.BX0 + P.TOE_W + 0.25), mirror_x(P.BX0, P.BX0 + P.TOE_W + 0.25)):
        cuts.append(box(x0, x1, P.IY0 - P.TOE_POCKET_D, P.IY0, *P.TOE_POCKET_Z))
    cuts.append(box(P.MID - P.SNAP_POCKET_W / 2, P.MID + P.SNAP_POCKET_W / 2,
                    P.IY1, P.IY1 + P.SNAP_POCKET_D, *P.SNAP_POCKET_Z))
    scoop = P.CX0 + P.SCOOP_X_OFFSET
    cuts.append(box(scoop, scoop + P.SCOOP_W, -1, P.SCOOP_DEPTH, P.SCOOP_Z0, P.BASE_RIM + 0.01))
    if P.RESET_SLOT:
        cuts.append(box(P.LX1 - 0.01, P.BX0 + 0.01, *P.RESET_Y, *P.RESET_Z))
    body = cut(body, *cuts)

    if P.BEZEL_SCREWS:
        limit = fuse(box(-5, P.W + 5, -5, P.D + 5, -1, P.BASE_RIM), _keep_region())
        for x, y in screw_points():
            boss = cyl(x, y, P.FLOOR - 0.1, P.DIV_TOP, P.SCREW_BOSS_D).intersect(limit)
            body = fuse(body, boss)
            body = cut(body, cyl(x, y, P.DIV_TOP - P.SCREW_PILOT_DEPTH, P.DIV_TOP + 1,
                                 P.SCREW_PILOT_D))

    pockets = [cyl(x, y, P.CONTACT - P.MAG_T, P.CONTACT + 0.5, mag_d)
               for x, y in P.STATIONS.values()]
    return only_solid(cut(body, *pockets))


def lid(mag_d=P.MAG_POCKET_LID_D):
    shell = outline(P.LID_RIM, P.H, top_chamfer=P.TOP_CHAMFER)
    body = cut(shell, box(P.END_W, P.W - P.END_W, P.IY0, P.IY1, P.LID_RIM - 0.1, P.H - P.ROOF))
    footprint = outline(0, 40)
    bosses = [cyl(x, y, P.LID_RIM, P.H - P.ROOF + 0.1, P.POST_D).intersect(footprint)
              for x, y in P.STATIONS.values()]
    body = fuse(body, *bosses)
    body = cut(body, box(P.NOTCH_X[0], P.NOTCH_X[1], -1, P.IY0, P.LID_RIM - 0.01, P.NOTCH_Z[1]))
    pockets = [cyl(x, y, P.LID_RIM - 0.01, P.CONTACT + P.MAG_T + P.EPOXY, mag_d)
               for x, y in P.STATIONS.values()]
    return only_solid(cut(body, *pockets))


def paddle_x():
    """(tip, hinge) X of the left and right button tongues."""
    return [(P.BX0 + P.PADDLE_TIP, P.MID - P.HINGE_W / 2),
            (P.BX1 - P.PADDLE_TIP, P.MID + P.HINGE_W / 2)]


def snap_faces():
    """Y of the leg's outer face at the hook end and above the base rim."""
    return P.IY1 - P.SNAP_GAP, P.IY1 - P.BEZEL_END_GAP


def _snap_leg():
    """(y, z) profile: hook, thinned lower part, dogleg clear of the lid wall.

    The leg swings in from about 4 degrees, so its whole lower part passes the PCB edge.
    """
    lo, hi = snap_faces()
    low, high = P.SNAP_HOOK_Z
    z1 = P.BEZEL_Z0 + 0.01
    jog = lo - hi
    j0 = P.BASE_RIM + 0.1
    j1 = j0 + jog
    r = P.SNAP_RELIEF
    r1 = P.SNAP_RELIEF_TOP
    inner = lo - P.SNAP_T
    return [(lo, low), (lo + P.SNAP_HOOK, low + P.SNAP_HOOK),
            (lo + P.SNAP_HOOK, high - P.SNAP_HOOK), (lo, high), (lo, j0), (hi, j1), (hi, z1),
            (hi - P.SNAP_T, z1), (hi - P.SNAP_T, j1), (inner, j0), (inner, r1 + r),
            (inner + r, r1), (inner + r, low)]


def bezel():
    z0, z1 = P.BEZEL_Z0, P.BEZEL_Z1
    x0, x1 = P.BX0 - P.DIV, P.BX1 + P.DIV
    y0, y1 = P.IY0 + P.BEZEL_END_GAP, P.IY1 - P.BEZEL_END_GAP
    body = box(x0, x1, y0, y1, z0, z1)
    adds = [box(x0, P.BX0, y0, y1, P.DIV_TOP, z0 + 0.01),
            box(P.BX1, x1, y0, y1, P.DIV_TOP, z0 + 0.01)]
    for tx0, tx1 in _toe_x():
        adds.append(box(tx0, tx1, y0, y0 + P.TOE_T, P.TOE_Z0, z0 + 0.01))
        low, rise = P.TOE_Z0, P.NUB_H
        root = y0 + 0.1
        flat = low + rise + P.NUB_FLAT
        nub = [(root, low), (P.IY0, low), (P.NUB_Y_TIP, low + rise), (P.NUB_Y_TIP, flat),
               (root, flat + root - P.NUB_Y_TIP)]
        adds.append(prism_x(nub, tx0, tx1))
    sx0, sx1 = P.MID - P.SNAP_W / 2, P.MID + P.SNAP_W / 2
    adds.append(prism_x(_snap_leg(), sx0, sx1))
    root = snap_faces()[1] - P.SNAP_T
    g = P.SNAP_GUSSET
    adds.append(prism_x([(root - g, z0 + 0.01), (root + 0.01, z0 + 0.01), (root + 0.01, z0 - g),
                         (root, z0 - g), (root - g, z0)], sx0, sx1))
    lug = (P.BX0 + P.LUG_GAP, P.BX0 + P.LUG_GAP + P.LUG_W)
    for lx0, lx1 in (lug, mirror_x(*lug)):
        adds.append(box(lx0, lx1, root - P.LUG_L, root + 0.01, P.LUG_Z0, z0 + 0.01))
    body = fuse(body, *adds)

    # display window with a chamfered top edge
    wx0, wx1 = P.PCB_X0 - (P.GLASS_W - P.PCB_W) / 2 + P.WINDOW_INSET_X, \
        P.PCB_X1 + (P.GLASS_W - P.PCB_W) / 2 - P.WINDOW_INSET_X
    wy0, wy1 = P.GLASS_Y0 + P.WINDOW_INSET_Y, P.GLASS_Y1 - P.WINDOW_INSET_Y
    c = P.WINDOW_CHAMFER
    lower = cq.Wire.makePolygon([V(x, y, z1 - c) for x, y in
                                 [(wx0, wy0), (wx1, wy0), (wx1, wy1), (wx0, wy1)]], close=True)
    upper = cq.Wire.makePolygon([V(x, y, z1) for x, y in
                                 [(wx0 - c, wy0 - c), (wx1 + c, wy0 - c),
                                  (wx1 + c, wy1 + c), (wx0 - c, wy1 + c)]], close=True)
    cuts = [box(wx0, wx1, wy0, wy1, z0 - 1, z1 - c + 0.001),
            cq.Solid.makeLoft([lower, upper], True)]

    # button tongues: slots on three sides, thinned from below
    py0, py1 = P.PADDLE_Y
    s = P.PADDLE_SLOT
    for tip, hinge in paddle_x():
        out = -1 if tip < hinge else 1
        xa, xb = sorted((tip + out * s, hinge))
        cuts.append(box(xa, xb, py0 - s, py0, z0 - 1, z1 + 1))
        cuts.append(box(xa, xb, py1, py1 + s, z0 - 1, z1 + 1))
        cuts.append(box(*sorted((tip, tip + out * s)), py0 - s, py1 + s, z0 - 1, z1 + 1))
        cuts.append(box(*sorted((tip, hinge)), py0, py1, z0 - 0.01, z1 - P.PADDLE_T))
    body = cut(body, *cuts)
    body = fuse(body, *[cyl(x, P.BTN_Y, P.NIB_Z0, z1 - P.PADDLE_T + 0.05, P.NIB_D)
                        for x in P.BTN_X])

    if P.BEZEL_SCREWS:
        for x, y in screw_points():
            edge = x0 + 0.5 if x < P.MID else x1 - 0.5
            r = P.SCREW_BOSS_D / 2
            ear = fuse(box(min(x, edge), max(x, edge), y - r, y + r, P.DIV_TOP, z1),
                       cyl(x, y, P.DIV_TOP, z1, P.SCREW_BOSS_D))
            ear = ear.intersect(box(0, P.W, y0, y1, 0, 40))      # clear of the lid wall
            body = cut(fuse(body, ear), cyl(x, y, P.DIV_TOP - 1, z1 + 1, P.SCREW_HOLE_D))
    return only_solid(body)


def shelf():
    x0, x1 = P.BX0 + P.SHELF_SIDE_GAP, P.BX1 - P.SHELF_SIDE_GAP
    body = box(x0, x1, P.SHELF_Y0, P.SHELF_Y1, P.SHELF_Z0, P.SHELF_Z1)
    ny = P.SHELF_Y0 + P.SHELF_NOTCH_Y
    return only_solid(cut(
        body,
        box(x0 - 1, x0 + P.SHELF_NOTCH_X, P.SHELF_Y0 - 1, ny, 0, 20),
        box(x1 - P.SHELF_NOTCH_X, x1 + 1, P.SHELF_Y0 - 1, ny, 0, 20)))


def board_dummies():
    half_b = P.BTN_SIZE / 2
    rear_y0 = P.PCB_Y0 + P.REAR_FROM_USB
    out = {
        "pcb": box(P.PCB_X0, P.PCB_X1, P.PCB_Y0, P.PCB_Y1, P.PCB_Z0, P.PCB_Z1),
        "glass": box(P.MID - P.GLASS_W / 2, P.MID + P.GLASS_W / 2,
                     P.GLASS_Y0, P.GLASS_Y1, P.PCB_Z1, P.GLASS_Z1),
        "usb": box(P.MID - P.USB_W / 2, P.MID + P.USB_W / 2,
                   P.PCB_Y0, P.PCB_Y0 + P.USB_L, P.PCB_Z1, P.PCB_Z1 + P.USB_H),
        "rear_parts": box(P.PCB_X0 + P.REAR_X_INSET, P.PCB_X1 - P.REAR_X_INSET,
                          rear_y0, rear_y0 + P.REAR_L, P.SHELF_Z1, P.PCB_Z0),
    }
    for side, x in zip(("button_left", "button_right"), P.BTN_X):
        out[side] = box(x - half_b, x + half_b, P.BTN_Y - half_b, P.BTN_Y + half_b,
                        P.PCB_Z1, P.PCB_Z1 + P.BTN_H)
    return out


def die_polygon(name):
    cx, cy = P.die_centre(name)
    return [(cx + x, cy + y) for x, y in P.DIE_OUTLINES[name]]


def die_dummies():
    """Full-height prisms of each projected outline (conservative)."""
    return {name: prism_z(die_polygon(name), P.FLOOR, P.FLOOR + P.DIE_HEIGHT[name])
            for name in P.DIE_OUTLINES}


def cell_dummy():
    y0 = P.CELL_FROM_FRONT
    return box(P.CELL_X0, P.CELL_X1, y0, y0 + P.CELL_L, P.CELL_Z0, P.CELL_Z1)


def mini_dummy():
    x0, y0 = P.LX0 + P.MINI_CLEAR, P.IY0 + P.MINI_CLEAR
    return box(x0, x0 + P.MINI_W, y0, y0 + P.MINI_L, P.FLOOR, P.FLOOR + P.MINI_H)


def felt_dummy():
    z0, z1 = P.H - P.ROOF - P.FELT, P.H - P.ROOF
    sheet = box(P.END_W, P.W - P.END_W, P.IY0, P.IY1, z0, z1)
    return only_solid(cut(sheet, *[cyl(x, y, z0 - 1, z1 + 1, P.POST_D)
                                   for x, y in P.STATIONS.values()]))


def magnets(which):
    """which: 'base' or 'lid'."""
    z0 = P.CONTACT - P.MAG_T if which == "base" else P.CONTACT
    return {f"mag_{which}_{k}": cyl(x, y, z0, z0 + P.MAG_T, P.MAG_D)
            for k, (x, y) in P.STATIONS.items()}


def switch_dummy():
    """Envelope only: no switch is chosen."""
    return box(P.SW_X0, P.SW_X0 + P.SW_W, P.IY0, P.IY0 + P.SW_D, P.FLOOR, P.FLOOR + P.SW_H)


def content_dummies():
    out = dict(die_dummies())
    out.update(board_dummies())
    out["cell"] = cell_dummy()
    out["switch"] = switch_dummy()
    out["mini"] = mini_dummy()
    out["felt"] = felt_dummy()
    return out
