"""Every number for the Strip-Box Compact case, in mm. Layout is derived from measured inputs.

X from the left end face, Y from the front (USB) face, Z up from the table.
Source: ../case/r3-compact/CONCEPT.md and PLAN.md in this folder.
Print 2. Cell thickness is the owner's figure; dice, miniature, board, header pins and
cell width and length are NOT measured. Edit them here after measuring.
"""
import math

from shapely.geometry import Point, Polygon


def up01(value):
    """Round up to the next 0.1."""
    return math.ceil(value * 10 - 1e-6) / 10


# ---------------------------------------------------------------- PRINT
MAG_POCKET_BASE_D = 6.15
MAG_POCKET_LID_D = 6.25
MAG_POCKET_STEP = 0.05      # coupon a spread
DIE_CLEAR = 0.5             # per side
TAB_CLEAR = 0.3             # divider end to lid wall
BOSS_CLEAR = 0.4            # divider to lid boss
STOP_CLEAR = 0.1
PCB_L_TOL = 0.1             # board longer than nominal
POST_CLEAR = 0.5            # die to magnet post
REVEAL = 0.4                # rim to rim
MIN_WALL = 0.65

# ---------------------------------------------------------------- shell
END_W = 1.2
SIDE_W = 1.6
DIV = 0.9
FLOOR = 1.0
ROOF = 1.6
FELT = 0.6
CORNER_R = 2.0
BOTTOM_CHAMFER = 0.4
TOP_CHAMFER = 0.6
TAB_CHAMFER = 0.4
CONTACT = 16.0              # magnet faces
BASE_RIM = CONTACT - REVEAL / 2
LID_RIM = CONTACT + REVEAL / 2
DIV_TOP = 18.0

# ---------------------------------------------------------------- DICE (upper sizes, unmeasured)
D4_EDGE, D4_H = 20.0, 16.33
D6_SIDE, D6_H = 17.0, 17.0
D8_TIPS, D8_H = 24.0, 13.9
D10_FLATS, D10_H = 14.5, 14.5
D12_FLATS, D12_H = 19.0, 19.0
D20_FLATS, D20_H = 20.5, 20.5
DPCT_FLATS, DPCT_H = 14.5, 14.5
# d10 projection at 14.5 across flats [estimate], scaled by flats / 14.5
D10_HALF = [(7.745, -6.485), (7.755, 5.095), (-2.875, 9.685)]


def _poly(radius, count, start_deg):
    return [(radius * math.cos(math.radians(start_deg + 360 / count * i)),
             radius * math.sin(math.radians(start_deg + 360 / count * i)))
            for i in range(count)]


def _centred(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    return [(x - cx, y - cy) for x, y in points]


def _d10(flats):
    k = flats / 14.5
    half = [(x * k, y * k) for x, y in D10_HALF]
    return half + [(-x, -y) for x, y in half]


DIE_OUTLINES = {
    # triangle of edge 20 with one vertex toward -X
    "d4": _centred(_poly(D4_EDGE / math.sqrt(3), 3, 180)),
    "d6": [(-D6_SIDE / 2, -D6_SIDE / 2), (D6_SIDE / 2, -D6_SIDE / 2),
           (D6_SIDE / 2, D6_SIDE / 2), (-D6_SIDE / 2, D6_SIDE / 2)],
    "d10": _d10(D10_FLATS),
    "d20": _poly(0.6180 * D20_FLATS, 6, 0),
    "d8": _poly(0.4082 * D8_TIPS, 6, 0),
    "d12": _poly(0.6180 * D12_FLATS, 10, 90),
    "dpct": [(y, x) for x, y in _d10(DPCT_FLATS)],
}
DIE_HEIGHT = {"d4": D4_H, "d6": D6_H, "d8": D8_H, "d10": D10_H,
              "d12": D12_H, "d20": D20_H, "dpct": DPCT_H}


def _size(name):
    xs = [p[0] for p in DIE_OUTLINES[name]]
    ys = [p[1] for p in DIE_OUTLINES[name]]
    return max(xs) - min(xs), max(ys) - min(ys)


DIE_SIZE = {name: _size(name) for name in DIE_OUTLINES}
CELL = {name: (up01(w + 2 * DIE_CLEAR), up01(h + 2 * DIE_CLEAR))
        for name, (w, h) in DIE_SIZE.items()}

# ---------------------------------------------------------------- mini (lying on its side)
MINI_W, MINI_L, MINI_H = 33.0, 39.0, 25.0
MINI_CLEAR = 0.3
MINI_AIR = 0.6

# ---------------------------------------------------------------- board (nominal, unmeasured)
PCB_W, PCB_L, PCB_T = 25.5, 60.8, 1.2
PCB_FRONT_GAP = 1.2                 # inner front wall to PCB edge
PCB_REAR_ZONE = 1.5                 # PCB edge to inner back wall
BOARD_BAY_W = 26.6
GLASS_W, GLASS_L, GLASS_T = 26.0, 49.9, 5.2
GLASS_FROM_USB = 6.66               # behind PCB edge (v1 faceplate)
ACTIVE_W, ACTIVE_L = 22.6, 42.6
REAR_DEPTH = 3.5                    # tallest part below the PCB, JST plug fitted: MEASURE
REAR_FROM_USB, REAR_L = 6.2, 46.0
BTN_SPACING = 18.1
BTN_FROM_USB = 2.3
BTN_SIZE = 4.0
BTN_H = 2.5                         # above PCB; top 2.7 below glass face
USB_W, USB_L, USB_H = 9.0, 6.5, 3.2
USB_NOTCH_W, USB_NOTCH_H = 13.0, 7.0
BTN_TRAVEL = 0.25                   # switch travel (assumed)
# USB is taken to sit on the display side (assumed)

# ---------------------------------------------------------------- header pins (ASSUMED, not measured)
PIN_ROW_SPACING = 22.86                      # between the two rows
PIN_COUNT, PIN_PITCH = 12, 2.54
PIN_STRIP_W, PIN_STRIP_H = 2.54, 2.5         # black strip under the PCB
PIN_SQ = 0.64
PIN_TIP = 8.5                                # tips below the PCB underside
PIN_CLEAR = 0.25                             # least gap from any printed part to a pin
PIN_JOINT_H, PIN_JOINT_D = 1.5, 1.7          # solder joints on the display side
PIN_JOINT_FROM_USB = 5.0                     # no joint nearer the USB end than this (buttons are there)

# ---------------------------------------------------------------- cell and guard
CELL_W, CELL_L, CELL_H = 20.0, 50.0, 9.0     # CELL_H: owner's thickness, confirm before printing
CELL_PAD = 0.3
CELL_SWELL = 1.0
CELL_FROM_FRONT = 6.0                        # Y of cell front face, behind the switch
GUARD_T = 0.8                                # printed plate between cell and chips
GUARD_AIR = 0.4                              # guard to the parts under the PCB
GUARD_BED_CHAMFER = 0.4                      # top side edges: print spread and pin lead-in
GUARD_RAIL_T = 0.65                          # hanging side rails that cover the pin tips
GUARD_RAIL_COVER = 1.0                       # rails reach this far below the pin tips
GUARD_RAIL_R = 0.3                           # rounded rail lower edges
GUARD_NOTCH_HALF_W = 5.3                     # rear lead notch

# ---------------------------------------------------------------- board supports
SUP_X = (6.5, 9.5)                           # |x| from the board centre line, all end supports
SUP_UNDER_PCB = 1.5                          # reach under each end of the PCB
SUP_LIP = 0.6                                # front left corbel over the switch
CELL_SIDE_PLAY = 0.15                        # cell to each floor rib
LEFT_RIB_WIRE_GAP = 1.8                      # left ribs stop short of the divider: cell lead route
CELL_SIDE_RIB_Y = (18.0, 46.0)
CELL_SIDE_RIB_L, CELL_SIDE_RIB_TOP = 3.0, 5.0
STEP_GAP_X = 0.5                             # raised base wall to lid window
STOP_W, STOP_LIP = 3.0, 1.2

# ---------------------------------------------------------------- openings
SWITCH_X_OFFSET, SWITCH_W = 0.6, 5.0         # from board bay left face
SWITCH_Z = (2.0, 5.0)
SCOOP_X_OFFSET, SCOOP_W = 1.5, 14.0          # from strip B left face
SCOOP_DEPTH, SCOOP_Z0 = 0.8, 13.4
RESET_Y = (10.7, 17.4)
# RESET_Z follows the board, see the derived block

# ---------------------------------------------------------------- switch (NOT CHOSEN: envelope only)
SW_W, SW_D, SW_H = 5.0, 4.0, 4.5             # body without actuator and pins
SW_X_OFFSET = 0.9                            # from board bay left face
SW_RAIL_H = 2.5
SW_ENTRY_SHIFT = 7.4                         # lowered this far back, then slid to the front wall

# ---------------------------------------------------------------- magnets
MAG_D, MAG_T = 6.0, 3.0
POST_D = 7.6
MAG_IN = 4.0                                 # centre from outer face
S5_BEHIND_D4 = 3.0                           # S5 centre ahead of d4 bay back
EPOXY = 0.4
DIV_POST_GAP = 0.5                           # S6 post to the mini strip divider
DIV_MAG_RECESS = 0.0                         # raise to soften the pull at S6 (lid disc)

# ---------------------------------------------------------------- side dock (tray behind the base)
DOCK_Z = 4.5                                 # magnet centre above the table, base and tray
DOCK_X_IN = 12.0                             # magnet centre from each end face
DOCK_POCKET_D = 6.2
DOCK_RECESS, DOCK_GLUE = 0.1, 0.1
DOCK_SKIN = 0.8                              # plastic inward of the pocket
DOCK_BOSS_W = 8.0
DOCK_CREST = 0.3                             # teardrop flat above the circle
D8_GIVE = 1.1                                # strip B cross walls moved forward for the dock boss

# ---------------------------------------------------------------- button cap
# Two paddles on stems over the tact buttons, joined by a thin strip. A hook leg on the
# right paddle drops into a slot in the front wall and slides toward +X under a lip.
PLUNGER_LEN = 3.55          # stem under each paddle. Button height is a stand-in: MEASURE BTN_H
PLUNGER_D = 3.0
CAP_REST = 0.05             # stem to button, as modelled (the cap rests on the buttons)
CAP_T = 1.6                 # paddle thickness
CAP_Y0_GAP = 0.4            # front face behind the front wall
CAP_Y1 = 9.25               # rear edge, just ahead of the glass
CAP_PADDLE_HALF = 2.3       # paddle half width about the button, inboard side
CAP_EDGE_GAP = 0.3          # right paddle and leg to the right divider
CAP_STRIP_Y = (4.0, 8.0)
CAP_STRIP_T = 0.6           # flush with the top, so it prints on the bed
CAP_FIN_Y0, CAP_FIN_Z_DROP = 8.4, 1.85   # rear fin against the glass edge: holds the hook in
CAP_LEG_W = 1.7
CAP_LEG_Y1 = 2.98           # ahead of the button body
CAP_HOOK_Z0, CAP_HOOK_TIP_Y, CAP_HOOK_FLAT = 17.5, 0.95, 0.3   # 45 degree top face
CAP_POCKET_D = 0.8          # into the front wall
CAP_SLIDE = 2.4             # drop in this far toward -X, then slide to +X
CAP_PLAY_X, CAP_PLAY_Y = 0.15, 0.1
CAP_FLOOR_PLAY = 0.6        # under the hook: press travel
CAP_NOTCH_RISE = 0.6        # hook rises into this notch when tipped, and cannot slide back

# ---------------------------------------------------------------- JST connector keep-out: ASSUMED
# Small JST on the board by the left button corner (snapped off at first fit). NOT MEASURED.
JST_X, JST_Y = 57.7, 3.7    # centre
JST_W, JST_L = 9.0, 7.0     # along X, along Y
JST_ABOVE, JST_BELOW = 6.0, 2.0      # above the PCB top face, below the PCB underside

# ---------------------------------------------------------------- OPTIONS
RESET_SLOT = True
HANG_MIN = 1.6
SUP_X_FRONT_LEFT = (3.1, 6.0)   # front left support sits inboard of the JST keep-out

# ================================================================ derived layout
MINI_BAY_W = MINI_W + 2 * MINI_CLEAR
MINI_BAY_L = MINI_L + 2 * MINI_CLEAR

STRIP_L = max(MINI_BAY_W, CELL["d20"][0])

_NEED_A = CELL["d4"][1] + CELL["d6"][1] + CELL["d10"][1] + 2 * DIV
_NEED_L = MINI_BAY_L + DIV + CELL["d20"][1]
_NEED_B = CELL["d8"][1] + CELL["d12"][1] + CELL["dpct"][1] + 2 * DIV
_NEED_BOARD = PCB_FRONT_GAP + PCB_L + PCB_REAR_ZONE
DEPTH = up01(max(_NEED_A, _NEED_L, _NEED_B, _NEED_BOARD))
IY0 = SIDE_W
IY1 = IY0 + DEPTH
D = round(IY1 + SIDE_W, 4)


def _clear(name, cx, cy, posts):
    outline = Polygon([(cx + x, cy + y) for x, y in DIE_OUTLINES[name]])
    return all(outline.distance(Point(p)) - POST_D / 2 >= POST_CLEAR for p in posts)


def _strip_a_ok(width):
    """d4, d6 and d10 against posts S1, S5 and S2 with this strip width."""
    d4_y1 = IY0 + CELL["d4"][1]
    d6_y0 = d4_y1 + DIV
    d10_y0 = d6_y0 + CELL["d6"][1] + DIV
    posts = [(MAG_IN, MAG_IN), (MAG_IN, d4_y1 - S5_BEHIND_D4),
             (END_W + width + DIV / 2, D - MAG_IN)]
    left = END_W + DIE_CLEAR
    return (_clear("d4", left + DIE_SIZE["d4"][0] / 2,
                   IY0 + DIE_CLEAR + DIE_SIZE["d4"][1] / 2, posts)
            and _clear("d6", END_W + width / 2, d6_y0 + CELL["d6"][1] / 2, posts)
            and _clear("d10", left + DIE_SIZE["d10"][0] / 2,
                       d10_y0 + DIE_CLEAR + DIE_SIZE["d10"][1] / 2, posts))


def _strip_b_ok(width):
    """d8, d12 and d% against posts S3 and S4; x is from the strip's left face."""
    spare = (DEPTH - _NEED_B) / 2
    d8_y1 = IY0 + CELL["d8"][1] + spare - min(D8_GIVE, max(spare, 0))
    d12_y0 = d8_y1 + DIV
    dpct_y0 = d12_y0 + CELL["d12"][1] + DIV
    x = width + END_W - MAG_IN
    posts = [(x, MAG_IN), (x, D - MAG_IN)]
    return (_clear("d8", DIE_CLEAR + DIE_SIZE["d8"][0] / 2,
                   d8_y1 - DIE_CLEAR - DIE_SIZE["d8"][1] / 2, posts)
            and _clear("d12", width / 2, d12_y0 + CELL["d12"][1] / 2, posts)
            and _clear("dpct", DIE_CLEAR + DIE_SIZE["dpct"][0] / 2,
                       dpct_y0 + DIE_CLEAR + DIE_SIZE["dpct"][1] / 2, posts))


def _widen(width, ok, limit=6.0):
    """Widen a strip until its dice clear the posts; unchanged if that never happens."""
    for i in range(int(limit * 10) + 1):
        if ok(width + i / 10):
            return round(width + i / 10, 4)
    return width


STRIP_A = _widen(max(CELL["d4"][0], CELL["d6"][0], CELL["d10"][0]), _strip_a_ok)
STRIP_B = _widen(max(CELL["d8"][0], CELL["d12"][0], CELL["dpct"][0]), _strip_b_ok)

AX0 = END_W
AX1 = AX0 + STRIP_A
LX0 = AX1 + DIV
LX1 = LX0 + STRIP_L
BX0 = LX1 + DIV                              # board bay
BX1 = BX0 + BOARD_BAY_W
CX0 = BX1 + DIV                              # strip B
CX1 = CX0 + STRIP_B
W = round(CX1 + END_W, 4)
H = round(max(FLOOR + MINI_H + MINI_AIR + FELT + ROOF,
              FLOOR + max(DIE_HEIGHT.values()) + 0.5 + FELT + ROOF), 4)
MID = (BX0 + BX1) / 2                        # board centre line, mirror axis

# bays: (x0, x1, y0, y1)
_d4_y1 = IY0 + CELL["d4"][1]
_d6_y0 = _d4_y1 + DIV
_d6_y1 = _d6_y0 + CELL["d6"][1]
_spare_b = DEPTH - _NEED_B
_d8_y1 = IY0 + CELL["d8"][1] + _spare_b / 2 - min(D8_GIVE, max(_spare_b / 2, 0))
_d12_y0 = _d8_y1 + DIV
_d12_y1 = _d12_y0 + CELL["d12"][1]
_mini_y1 = IY0 + MINI_BAY_L
BAYS = {
    "d4": (AX0, AX1, IY0, _d4_y1),
    "d6": (AX0, AX1, _d6_y0, _d6_y1),
    "d10": (AX0, AX1, _d6_y1 + DIV, IY1),
    "mini": (LX0, LX0 + MINI_BAY_W, IY0, _mini_y1),
    "d20": (LX0, LX0 + CELL["d20"][0], _mini_y1 + DIV, IY1),
    "board": (BX0, BX1, IY0, IY1),
    "d8": (CX0, CX1, IY0, _d8_y1),
    "d12": (CX0, CX1, _d12_y0, _d12_y1),
    "dpct": (CX0, CX1, _d12_y1 + DIV, IY1),
}


def die_centre(name):
    """Bounding box centre of the die outline inside its bay."""
    x0, x1, y0, y1 = BAYS[name]
    w, h = DIE_SIZE[name]
    left, front = x0 + DIE_CLEAR + w / 2, y0 + DIE_CLEAR + h / 2
    back = y1 - DIE_CLEAR - h / 2
    if name in ("d4", "d10", "dpct"):
        return left, front
    if name == "d8":
        return left, back
    return (x0 + x1) / 2, (y0 + y1) / 2


# magnet stations
STATIONS = {
    "S1": (MAG_IN, MAG_IN),
    "S2": (AX1 + DIV / 2, D - MAG_IN),
    "S3": (W - MAG_IN, MAG_IN),
    "S4": (W - MAG_IN, D - MAG_IN),
    "S5": (MAG_IN, _d4_y1 - S5_BEHIND_D4),
    "S6": (LX1 - DIV_POST_GAP - POST_D / 2, D - MAG_IN),
}
DIV_STATIONS = ("S6",)

# side dock
DOCK_R = DOCK_POCKET_D / 2
DOCK_DEPTH = DOCK_RECESS + MAG_T + DOCK_GLUE
DOCK_Y_IN = D - DOCK_DEPTH - DOCK_SKIN
DOCK_TOP = DOCK_Z + DOCK_R + DOCK_CREST + DOCK_SKIN     # boss height above the table
DOCK_X = (DOCK_X_IN, W - DOCK_X_IN)
DOCK_BOSS_X = [(DOCK_X[0] - DOCK_BOSS_W / 2, AX1 + DIV / 2),      # joined to the S2 post
               (DOCK_X[1] - DOCK_BOSS_W / 2, W - MAG_IN)]         # joined to the S4 post
TRAY_H = H - LID_RIM

# electronics Z stack
CELL_Z0 = FLOOR + CELL_PAD
CELL_Z1 = CELL_Z0 + CELL_H
GUARD_Z0 = CELL_Z1 + CELL_SWELL
GUARD_Z1 = GUARD_Z0 + GUARD_T
PCB_Z0 = GUARD_Z1 + GUARD_AIR + REAR_DEPTH
PCB_Z1 = PCB_Z0 + PCB_T
GLASS_Z1 = PCB_Z1 + GLASS_T
BOARD_RIM = PCB_Z1 + 2.5                     # raised front and back walls across the board bay
BOARD_DIV_TOP = BOARD_RIM + 2.2
STEP_X = (LX1, CX0)
PIN_STRIP_Z = (PCB_Z0 - PIN_STRIP_H, PCB_Z0)
PIN_TIP_Z = PCB_Z0 - PIN_TIP
RESET_Z = (PCB_Z0 - 3.1, PCB_Z0 + 0.4)

# electronics plan
PCB_Y0 = IY0 + PCB_FRONT_GAP
PCB_Y1 = PCB_Y0 + PCB_L
PCB_X0 = MID - PCB_W / 2
PCB_X1 = MID + PCB_W / 2
GLASS_Y0 = PCB_Y0 + GLASS_FROM_USB
GLASS_Y1 = GLASS_Y0 + GLASS_L
BTN_X = (MID - BTN_SPACING / 2, MID + BTN_SPACING / 2)
BTN_Y = PCB_Y0 + BTN_FROM_USB
# guard, supports and ribs follow the measured pins and cell
GUARD_HALF_W = math.floor((PIN_ROW_SPACING / 2 - PIN_SQ / 2 - PIN_CLEAR) * 20 + 1e-6) / 20
GUARD_Y = (PCB_Y0 + SUP_UNDER_PCB + 0.3, PCB_Y1 - SUP_UNDER_PCB - 0.3)
GUARD_RAIL_H = GUARD_Z0 - (PIN_TIP_Z - GUARD_RAIL_COVER)
GUARD_NOTCH_Y = CELL_FROM_FRONT + CELL_L + 1.0
SUP_SEAT_Y = CELL_FROM_FRONT - 0.5           # front guard seat and cell stop end here
REAR_SEAT_Y = CELL_FROM_FRONT + CELL_L + 0.5    # rear guard seat and cell stop start here
CELL_SIDE_RIB_X = CELL_W / 2 + CELL_SIDE_PLAY   # |x| of the floor ribs beside the cell
# rear parts stand-in: inside the pin strips
REAR_X_INSET = up01(PCB_W / 2 - (PIN_ROW_SPACING / 2 - PIN_STRIP_W / 2)) + 0.1
CELL_X0 = MID - CELL_W / 2
CELL_X1 = CELL_X0 + CELL_W
NOTCH_X = (MID - USB_NOTCH_W / 2, MID + USB_NOTCH_W / 2)
USB_CENTRE_Z = PCB_Z1 + USB_H / 2
NOTCH_Z = (USB_CENTRE_Z - USB_NOTCH_H / 2, USB_CENTRE_Z + USB_NOTCH_H / 2)

# button cap, all from the board stack
CAP_STEM_Z0 = PCB_Z1 + BTN_H + CAP_REST
CAP_Z0 = CAP_STEM_Z0 + PLUNGER_LEN          # paddle underside
CAP_Z1 = CAP_Z0 + CAP_T
CAP_Y0 = IY0 + CAP_Y0_GAP
CAP_X_LEFT = (BTN_X[0] - CAP_PADDLE_HALF, BTN_X[0] + CAP_PADDLE_HALF)
CAP_X_RIGHT = (BTN_X[1] - CAP_PADDLE_HALF, BX1 - CAP_EDGE_GAP)
CAP_LEG_X = (BX1 - CAP_EDGE_GAP - CAP_LEG_W, BX1 - CAP_EDGE_GAP)
CAP_HOOK_Z1 = CAP_HOOK_Z0 + CAP_HOOK_FLAT + (CAP_Y0 - CAP_HOOK_TIP_Y)
CAP_FLOOR_Z = CAP_HOOK_Z0 - CAP_FLOOR_PLAY
CAP_TOOTH_Z = CAP_HOOK_Z0 + CAP_HOOK_FLAT + (IY0 - CAP_HOOK_TIP_Y) + 0.1
CAP_NOTCH_Z = CAP_TOOTH_Z + CAP_NOTCH_RISE

# JST keep-out as used: the front wall keeps MIN_WALL, the rest of the assumed box is cleared
JST_KEEPOUT = (JST_X - JST_W / 2, JST_X + JST_W / 2,
               max(JST_Y - JST_L / 2, MIN_WALL), JST_Y + JST_L / 2,
               PCB_Z0 - JST_BELOW, PCB_Z1 + JST_ABOVE)

# switch envelope
SW_X0 = BX0 + SW_X_OFFSET
