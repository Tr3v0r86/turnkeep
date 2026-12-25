"""Base, lid, button cap, guard, dummies and magnets. No exports on import.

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


def _keep_region():
    """Volume that may rise above the base rim, chamfered at the top.

    Higher across the board bay, where the dividers stand with the raised walls.
    """
    x0, x1 = P.END_W + P.TAB_CLEAR, P.W - P.END_W - P.TAB_CLEAR
    y0, y1 = P.IY0 + P.TAB_CLEAR, P.IY1 - P.TAB_CLEAR
    regions = []
    for a, b, top in ((x0, x1, P.DIV_TOP),
                      (P.STEP_X[0] - 0.5, P.STEP_X[1] + 0.5, P.BOARD_DIV_TOP)):
        keep = box(a, b, y0, y1, P.BASE_RIM - 0.5, top)
        regions.append(cq.Workplane("XY").add(keep).faces(">Z").chamfer(P.TAB_CHAMFER).val())
    return fuse(*regions)


def _step_walls():
    """Front and back walls raised across the board bay, to BOARD_RIM."""
    footprint = outline(0, 40)
    x0, x1 = P.STEP_X
    return [box(x0, x1, a, b, P.BASE_RIM - 0.01, P.BOARD_RIM).intersect(footprint)
            for a, b in ((0, P.IY0), (P.IY1, P.D))]


def _dividers():
    z0 = P.FLOOR - 0.1
    y0, y1 = P.IY0 - 0.1, P.IY1 + 0.1
    b = P.BAYS
    walls = [box(P.AX1, P.AX1 + P.DIV, y0, y1, z0, P.DIV_TOP)]
    walls += [box(x, x + P.DIV, y0, y1, z0, P.BOARD_DIV_TOP) for x in (P.LX1, P.BX1)]
    z1 = P.DIV_TOP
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
    """Switch rail and the two floor ribs on each side of the cell."""
    z0 = P.FLOOR - 0.1
    out = [box(P.BX0 - 0.1, P.SW_X0 - 0.1, P.IY0 - 0.1, P.IY0 + P.SW_D, z0,
               P.FLOOR + P.SW_RAIL_H)]
    for y in P.CELL_SIDE_RIB_Y:
        y1 = y + P.CELL_SIDE_RIB_L
        out.append(box(P.BX0 + P.LEFT_RIB_WIRE_GAP, P.MID - P.CELL_SIDE_RIB_X, y, y1, z0,
                       P.CELL_SIDE_RIB_TOP))
        out.append(box(P.MID + P.CELL_SIDE_RIB_X, P.BX1 + 0.1, y, y1, z0, P.CELL_SIDE_RIB_TOP))
    return out


def _board_supports():
    """PCB end stops, plus end supports between the two header pin rows.

    Each end support carries the PCB at PCB_Z0 and steps down to seat the guard and
    stop the cell. The front left one is a corbel, so the switch fits under it.
    """
    z0 = P.FLOOR - 0.1
    a, b = P.SUP_X
    left = (P.MID - b, P.MID - a)
    right = (P.MID + a, P.MID + b)
    front, back = P.IY0 - 0.1, P.IY1 + 0.1
    pcb_front = P.PCB_Y0 + P.SUP_UNDER_PCB
    fa, fb = P.SUP_X_FRONT_LEFT
    front_left = (P.MID - fb, P.MID - fa)     # clear of the JST keep-out
    pcb_rear = P.PCB_Y1 - P.SUP_UNDER_PCB
    g, top = P.GUARD_Z0, P.PCB_Z0
    solids = [box(*right, front, pcb_front, z0, top),
              box(*right, front, P.SUP_SEAT_Y, z0, g)]
    drop = P.SUP_SEAT_Y - P.IY0
    low = g - P.SUP_LIP - drop
    solids.append(prism_x([(front, top), (pcb_front, top), (pcb_front, g), (P.SUP_SEAT_Y, g),
                           (P.SUP_SEAT_Y, g - P.SUP_LIP), (P.IY0, low), (front, low)], *front_left))
    solids.append(box(*right, pcb_rear, back, z0, top))
    solids.append(box(*right, P.REAR_SEAT_Y, back, z0, g))
    # rear left is a corbel too: the cell lead runs under it to the switch
    lip = g - P.SUP_LIP
    low = lip - (P.IY1 - P.REAR_SEAT_Y)
    solids.append(prism_x([(back, top), (pcb_rear, top), (pcb_rear, g), (P.REAR_SEAT_Y, g),
                           (P.REAR_SEAT_Y, lip), (P.IY1, low), (back, low)], *left))

    top, tip_low = P.PCB_Z1, P.PCB_Z1 - P.STOP_LIP
    ends = [(P.IY0, P.PCB_Y0 - P.STOP_CLEAR, -1), (P.IY1, P.PCB_Y1 + P.STOP_CLEAR, 1)]
    for wall, tip, out in ends:
        inside = wall + out * 0.1
        root_low = tip_low - abs(wall - tip)
        profile = [(inside, top), (tip, top), (tip, tip_low),
                   (wall, root_low), (inside, root_low)]
        both = [(P.BX0, P.BX0 + P.STOP_W), mirror_x(P.BX0, P.BX0 + P.STOP_W)]
        for x0, x1 in (both[1:] if out < 0 else both):     # none at the JST corner
            solids.append(prism_x(profile, x0, x1))
    return solids


def dock_bosses(which):
    """Thickened back wall behind the side dock discs. which: 'base' or 'lid'."""
    z0, z1 = (P.FLOOR - 0.1, P.DOCK_TOP) if which == "base" else (P.H - P.DOCK_TOP,
                                                                  P.H - P.ROOF + 0.1)
    footprint = outline(0, 40)
    return [box(x0, x1, P.DOCK_Y_IN, P.IY1 + 0.1, z0, z1).intersect(footprint)
            for x0, x1 in P.DOCK_BOSS_X]


def dock_pocket(x, z, up):
    """Horizontal blind pocket in the back face, teardrop roof toward `up` (print up)."""
    r = P.DOCK_R
    y0, y1 = P.D - P.DOCK_DEPTH, P.D + 0.5
    hole = cq.Solid.makeCylinder(r, y1 - y0, V(x, y0, z), V(0, 1, 0))
    s = r / 2 ** 0.5
    top = r + P.DOCK_CREST
    flat = r * 2 ** 0.5 - top
    roof = prism_y([(x - s, z + up * s), (x + s, z + up * s),
                    (x + flat, z + up * top), (x - flat, z + up * top)], y0, y1)
    return fuse(hole, roof)


def jst_keepout():
    """ASSUMED space of the JST connector; walls are relieved to it."""
    return box(*P.JST_KEEPOUT)


def button_column():
    """The left button's own footprint, from the PCB up: the connector cannot be there."""
    h = P.BTN_SIZE / 2
    return box(P.BTN_X[0] - h, P.BTN_X[0] + h, P.BTN_Y - h, P.BTN_Y + h, P.PCB_Z1, 40)


def jst_dummy():
    """Connector stand-in for the drop-in check and viewer: keep-out less PCB and button."""
    pcb = box(P.PCB_X0, P.PCB_X1, P.PCB_Y0, P.PCB_Y1, P.PCB_Z0, P.PCB_Z1)
    return cut(jst_keepout(), pcb, button_column())


def cap_pocket():
    """J slot in the front wall: entry from the top, tooth, then the notch over the hook."""
    x0, x1 = P.CAP_LEG_X
    e = P.CAP_PLAY_X
    ex0, ex1 = x0 - P.CAP_SLIDE - e, x1 - P.CAP_SLIDE + e
    y0, y1 = P.IY0 - P.CAP_POCKET_D, P.IY0 + 0.01
    return [box(ex0, ex1, y0, y1, P.CAP_FLOOR_Z, P.BOARD_RIM + 1),
            box(ex1 - 0.01, x0 - e + 0.01, y0, y1, P.CAP_FLOOR_Z, P.CAP_TOOTH_Z),
            box(x0 - e, x1 + e, y0, y1, P.CAP_FLOOR_Z, P.CAP_NOTCH_Z)]


def base(mag_d=P.MAG_POCKET_BASE_D):
    shell = outline(0, P.BASE_RIM, bottom_chamfer=P.BOTTOM_CHAMFER)
    body = cut(shell, box(P.END_W, P.W - P.END_W, P.IY0, P.IY1, P.FLOOR, 50))
    footprint = outline(0, 40)
    posts = [cyl(x, y, P.FLOOR - 0.1, P.BASE_RIM, P.POST_D).intersect(footprint)
             for x, y in P.STATIONS.values()]
    # the S6 post is joined to the divider so no sealed sliver is left
    x, y = P.STATIONS["S6"]
    posts.append(box(x, P.LX1 + 0.05, y, P.IY1 + 0.1, P.FLOOR - 0.1, P.BASE_RIM))
    body = fuse(body, *_dividers(), *posts)

    # tabs: above the rim keep only what sits inside the lid, clear of its bosses
    above = cut(box(-5, P.W + 5, -5, P.D + 5, P.BASE_RIM, 50), _keep_region())
    body = cut(body, above)
    body = fuse(body, *_step_walls())
    # close the TAB_CLEAR slot between each raised divider end and the raised wall
    body = fuse(body, *[box(x, x + P.DIV, y0, y1, P.BASE_RIM - 0.01, P.BOARD_RIM)
                        for x in (P.LX1, P.BX1)
                        for y0, y1 in ((P.IY0 - 0.1, P.IY0 + 0.8), (P.IY1 - 0.8, P.IY1 + 0.1))])
    body = cut(body, *[cyl(x, y, P.BASE_RIM, 50, P.POST_D + 2 * P.BOSS_CLEAR)
                       for x, y in P.STATIONS.values()])
    # and leave no sliver of divider between the S5 boss hole and the end wall
    x, y = P.STATIONS["S5"]
    r = P.POST_D / 2 + P.BOSS_CLEAR
    body = cut(body, box(-1, x, y - r, y + r, P.BASE_RIM, 50))

    # fill the sealed void between the S5 post, the end wall and the d4 cross wall
    y = P.BAYS["d4"][3]
    fill = box(P.END_W - 0.1, P.END_W + 0.6, y - 0.55, y + 0.05, P.FLOOR - 0.1, P.BASE_RIM)
    body = fuse(body, fill, *_board_supports(), *_stops(), *dock_bosses("base"))

    cuts = [box(P.NOTCH_X[0], P.NOTCH_X[1], -1, P.IY0, P.NOTCH_Z[0], P.BOARD_RIM + 0.01)]
    sx = P.BX0 + P.SWITCH_X_OFFSET
    cuts.append(box(sx, sx + P.SWITCH_W, -1, P.IY0, *P.SWITCH_Z))
    cuts += cap_pocket()
    cuts.append(jst_keepout())
    scoop = P.CX0 + P.SCOOP_X_OFFSET
    cuts.append(box(scoop, scoop + P.SCOOP_W, -1, P.SCOOP_DEPTH, P.SCOOP_Z0, P.BASE_RIM + 0.01))
    if P.RESET_SLOT:
        cuts.append(box(P.LX1 - 0.01, P.BX0 + 0.01, *P.RESET_Y, *P.RESET_Z))
    body = cut(body, *cuts)

    pockets = [cyl(x, y, P.CONTACT - P.MAG_T, P.CONTACT + 0.5, mag_d)
               for x, y in P.STATIONS.values()]
    pockets += [dock_pocket(x, P.DOCK_Z, 1) for x in P.DOCK_X]
    return only_solid(cut(body, *pockets))


def lid(mag_d=P.MAG_POCKET_LID_D):
    shell = outline(P.LID_RIM, P.H, top_chamfer=P.TOP_CHAMFER)
    body = cut(shell, box(P.END_W, P.W - P.END_W, P.IY0, P.IY1, P.LID_RIM - 0.1, P.H - P.ROOF))
    footprint = outline(0, 40)
    bosses = [cyl(x, y, P.LID_RIM, P.H - P.ROOF + 0.1, P.POST_D).intersect(footprint)
              for x, y in P.STATIONS.values()]
    body = fuse(body, *bosses, *dock_bosses("lid"))
    body = cut(body, box(P.NOTCH_X[0], P.NOTCH_X[1], -1, P.IY0, P.LID_RIM - 0.01, P.NOTCH_Z[1]))
    # windows in both walls over the raised base walls
    wx = (P.STEP_X[0] - P.STEP_GAP_X, P.STEP_X[1] + P.STEP_GAP_X)
    body = cut(body, *[box(*wx, a, b, P.LID_RIM - 0.01, P.BOARD_RIM + P.REVEAL)
                       for a, b in ((-1, P.IY0), (P.IY1, P.D + 1))])
    pockets = [cyl(x, y, P.LID_RIM - 0.01, P.CONTACT + P.MAG_T + P.EPOXY
                   + (P.DIV_MAG_RECESS if k in P.DIV_STATIONS else 0), mag_d)
               for k, (x, y) in P.STATIONS.items()]
    pockets += [dock_pocket(x, P.H - P.DOCK_Z, -1) for x in P.DOCK_X]
    pockets.append(jst_keepout())
    return only_solid(cut(body, *pockets))


def cap():
    """Button cap: two paddles on stems, a thin strip, a hook leg and a rear fin."""
    z0, z1 = P.CAP_Z0, P.CAP_Z1
    plates = [box(a, b, P.CAP_Y0, P.CAP_Y1, z0, z1) for a, b in (P.CAP_X_LEFT, P.CAP_X_RIGHT)]
    strip = box(P.CAP_X_LEFT[1] - 0.01, P.CAP_X_RIGHT[0] + 0.01, *P.CAP_STRIP_Y,
                z1 - P.CAP_STRIP_T, z1)
    stems = [cyl(x, P.BTN_Y, P.CAP_STEM_Z0, z0 + 0.05, P.PLUNGER_D) for x in P.BTN_X]
    leg = box(*P.CAP_LEG_X, P.CAP_Y0, P.CAP_LEG_Y1, P.CAP_HOOK_Z0, z0 + 0.05)
    tip, flat = P.CAP_HOOK_TIP_Y, P.CAP_HOOK_Z0 + P.CAP_HOOK_FLAT
    hook = prism_x([(P.CAP_Y0 + 0.05, P.CAP_HOOK_Z0), (tip, P.CAP_HOOK_Z0), (tip, flat),
                    (P.CAP_Y0, P.CAP_HOOK_Z1), (P.CAP_Y0 + 0.05, P.CAP_HOOK_Z1)], *P.CAP_LEG_X)
    fin = box(*P.CAP_X_RIGHT, P.CAP_FIN_Y0, P.CAP_Y1, z0 - P.CAP_FIN_Z_DROP, z0 + 0.05)
    return only_solid(fuse(plates[0], plates[1], strip, *stems, leg, hook, fin))


def guard():
    """Printed plate between the cell and the chips, with rails over the pin tips."""
    x0, x1 = P.MID - P.GUARD_HALF_W, P.MID + P.GUARD_HALF_W
    plate = box(x0, x1, *P.GUARD_Y, P.GUARD_Z0, P.GUARD_Z1)
    plate = cut(plate, box(P.MID - P.GUARD_NOTCH_HALF_W, P.MID + P.GUARD_NOTCH_HALF_W,
                           P.GUARD_NOTCH_Y, P.GUARD_Y[1] + 1, P.GUARD_Z0 - 1, P.GUARD_Z1 + 1))
    y0, y1 = P.CELL_FROM_FRONT, P.CELL_FROM_FRONT + P.CELL_L
    rails = []
    for a, b in ((x0, x0 + P.GUARD_RAIL_T), (x1 - P.GUARD_RAIL_T, x1)):
        rail = box(a, b, y0, y1, P.GUARD_Z0 - P.GUARD_RAIL_H, P.GUARD_Z0 + 0.01)
        if P.GUARD_RAIL_R:
            rail = (cq.Workplane("XY").add(rail).faces("<Z").edges("|Y")
                    .fillet(P.GUARD_RAIL_R).val())
        rails.append(rail)
    body = fuse(plate, *rails)
    c = P.GUARD_BED_CHAMFER
    if c:
        tools = []
        for x, inward in ((x0, 1), (x1, -1)):
            out = x - inward * 0.1
            tools.append(prism_y([(out, P.GUARD_Z1 - c - 0.1), (x + inward * c, P.GUARD_Z1),
                                  (x + inward * c, P.GUARD_Z1 + 0.1), (out, P.GUARD_Z1 + 0.1)],
                                 P.GUARD_Y[0] - 1, P.GUARD_Y[1] + 1))
        body = cut(body, *tools)
    return only_solid(body)


def pin_x():
    """X of the two header rows."""
    return (P.MID - P.PIN_ROW_SPACING / 2, P.MID + P.PIN_ROW_SPACING / 2)


def pin_dummies():
    """Header strips and pins. Position along the board is ASSUMED centred."""
    span = P.PIN_COUNT * P.PIN_PITCH
    y0 = (P.PCB_Y0 + P.PCB_Y1 - span) / 2
    out = {}
    for side, x in zip(("pins_left", "pins_right"), pin_x()):
        parts_ = [box(x - P.PIN_STRIP_W / 2, x + P.PIN_STRIP_W / 2, y0, y0 + span,
                      *P.PIN_STRIP_Z)]
        for i in range(P.PIN_COUNT):
            y = y0 + (i + 0.5) * P.PIN_PITCH
            h = P.PIN_SQ / 2
            parts_.append(box(x - h, x + h, y - h, y + h, P.PIN_TIP_Z, P.PIN_STRIP_Z[0]))
        out[side] = cq.Compound.makeCompound(parts_)
    return out


def pin_corridor():
    """Where a row could be: full board length, since its position is unknown."""
    out = {}
    for side, x in zip(("pins_left", "pins_right"), pin_x()):
        strip = box(x - P.PIN_STRIP_W / 2, x + P.PIN_STRIP_W / 2, P.PCB_Y0, P.PCB_Y1,
                    *P.PIN_STRIP_Z)
        h = P.PIN_SQ / 2
        pins = box(x - h, x + h, P.PCB_Y0, P.PCB_Y1, P.PIN_TIP_Z, P.PIN_STRIP_Z[0])
        out[side] = cq.Compound.makeCompound([strip, pins])
    return out


def joint_dummies():
    """Solder joints on the display side, from PIN_JOINT_FROM_USB to the far end."""
    h = P.PIN_JOINT_D / 2
    return {side: box(x - h, x + h, P.PCB_Y0 + P.PIN_JOINT_FROM_USB, P.PCB_Y1,
                      P.PCB_Z1, P.PCB_Z1 + P.PIN_JOINT_H)
            for side, x in zip(("joints_left", "joints_right"), pin_x())}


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
                          rear_y0, rear_y0 + P.REAR_L, P.PCB_Z0 - P.REAR_DEPTH, P.PCB_Z0),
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


def cell_dummy(swollen=False):
    y0 = P.CELL_FROM_FRONT
    z1 = P.CELL_Z1 + (P.CELL_SWELL if swollen else 0)
    return box(P.CELL_X0, P.CELL_X1, y0, y0 + P.CELL_L, P.CELL_Z0, z1)


def mini_dummy():
    x0, y0 = P.LX0 + P.MINI_CLEAR, P.IY0 + P.MINI_CLEAR
    return box(x0, x0 + P.MINI_W, y0, y0 + P.MINI_L, P.FLOOR, P.FLOOR + P.MINI_H)


def felt_dummy():
    z0, z1 = P.H - P.ROOF - P.FELT, P.H - P.ROOF
    sheet = box(P.END_W, P.W - P.END_W, P.IY0, P.IY1, z0, z1)
    holes = [cyl(x, y, z0 - 1, z1 + 1, P.POST_D) for x, y in P.STATIONS.values()]
    holes += [box(x0, x1, P.DOCK_Y_IN, P.D, z0 - 1, z1 + 1) for x0, x1 in P.DOCK_BOSS_X]
    return only_solid(cut(sheet, *holes))


def magnets(which):
    """Closure discs. which: 'base' or 'lid'."""
    out = {}
    for k, (x, y) in P.STATIONS.items():
        z0 = P.CONTACT - P.MAG_T if which == "base" else P.CONTACT
        if which == "lid" and k in P.DIV_STATIONS:
            z0 += P.DIV_MAG_RECESS
        out[f"mag_{which}_{k}"] = cyl(x, y, z0, z0 + P.MAG_T, P.MAG_D)
    return out


def dock_magnets(which):
    """Side dock discs, axis along Y, in closed-box coordinates."""
    z = P.DOCK_Z if which == "base" else P.H - P.DOCK_Z
    y0 = P.D - P.DOCK_RECESS - P.MAG_T
    return {f"mag_dock_{which}_{side}": cq.Solid.makeCylinder(P.MAG_D / 2, P.MAG_T,
                                                              V(x, y0, z), V(0, 1, 0))
            for side, x in zip(("left", "right"), P.DOCK_X)}


def docked_tray(shape):
    """A closed-box lid shape, turned over its back edge into the side dock position."""
    return shape.rotate(V(0, P.D, P.H / 2), V(1, P.D, P.H / 2), 180)


def switch_dummy():
    """Envelope only: no switch is chosen."""
    return box(P.SW_X0, P.SW_X0 + P.SW_W, P.IY0, P.IY0 + P.SW_D, P.FLOOR, P.FLOOR + P.SW_H)


def content_dummies():
    out = dict(die_dummies())
    out.update(board_dummies())
    out.update(pin_corridor())
    out["cell"] = cell_dummy()
    out["switch"] = switch_dummy()
    out["mini"] = mini_dummy()
    out["felt"] = felt_dummy()
    return out
