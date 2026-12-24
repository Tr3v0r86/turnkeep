"""Every number for the Strip-Box Compact case, in mm. Layout is derived from measured inputs.

X from the left end face, Y from the front (USB) face, Z up from the table.
Source: ../case/r3-compact/CONCEPT.md and PLAN.md in this folder.
Dice, miniature, board and cell are NOT measured. Edit them here after measuring.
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
PCB_REAR_ZONE = 1.5                 # PCB edge to inner back wall (snap leg)
BOARD_BAY_W = 26.6
GLASS_W, GLASS_L, GLASS_T = 26.0, 49.9, 5.2
GLASS_FROM_USB = 6.66               # behind PCB edge (v1 faceplate)
ACTIVE_W, ACTIVE_L = 22.6, 42.6
REAR_DEPTH = 3.5                    # rear components below PCB
REAR_X_INSET, REAR_FROM_USB, REAR_L = 1.95, 6.2, 46.0
BTN_SPACING = 18.1
BTN_FROM_USB = 2.3
BTN_SIZE = 4.0
BTN_H = 2.5                         # above PCB; top 2.7 below glass face
USB_W, USB_L, USB_H = 9.0, 6.5, 3.2
USB_NOTCH_W, USB_NOTCH_H = 13.0, 7.0
BTN_TRAVEL = 0.25                   # switch travel (assumed)
# USB is taken to sit on the display side (assumed)

# ---------------------------------------------------------------- cell and shelf
CELL_W, CELL_L, CELL_H = 20.0, 50.0, 6.0     # 602050
CELL_PAD = 0.3
CELL_SWELL = 0.5
CELL_FROM_FRONT = 2.0                        # Y of cell front face
CELL_SEAT_GAP = 0.1
CELL_DROP_SHIFT = 2.8                        # dropped this far left, then slid right
SHELF_T = 0.8
SHELF_SIDE_GAP = 0.1
SHELF_Y0, SHELF_Y1 = 2.9, 53.0
SHELF_NOTCH_X, SHELF_NOTCH_Y = 2.0, 6.1
SEAT_LEFT_W, SEAT_RIGHT_W = 0.8, 0.4
SEAT_LEFT_Y0, SEAT_RIGHT_Y0 = 10.0, 3.0

# ---------------------------------------------------------------- board supports
LEDGE_PROJ, LEDGE_LIP = 1.5, 0.6
LEDGE_L = 5.0                                # Y positions are derived below
STOP_W, STOP_LIP = 3.0, 1.2

# ---------------------------------------------------------------- openings
SWITCH_X_OFFSET, SWITCH_W = 0.6, 5.0         # from board bay left face
SWITCH_Z = (2.0, 5.0)
SCOOP_X_OFFSET, SCOOP_W = 1.5, 14.0          # from strip B left face
SCOOP_DEPTH, SCOOP_Z0 = 0.8, 13.4
RESET_Y = (10.7, 17.4)
RESET_Z = (9.0, 12.5)

# ---------------------------------------------------------------- switch (NOT CHOSEN: envelope only)
SW_W, SW_D, SW_H = 5.0, 4.0, 4.5             # body without actuator and pins
SW_X_OFFSET = 0.9                            # from board bay left face
SW_RAIL_H = 2.5
SW_ENTRY_SHIFT = 7.4                         # lowered this far back, then slid to the front wall

# ---------------------------------------------------------------- cell and shelf stops
CELL_RIB_GAP, CELL_RIB_H = 0.5, 3.0          # rib behind the cell
SHELF_STOP_GAP, SHELF_STOP_L = 0.1, 1.2
SHELF_STOP_W, SHELF_STOP_TOP_GAP = 2.0, 0.2
CELL_NUB_Y = (32.0, 36.0)

# ---------------------------------------------------------------- magnets
MAG_D, MAG_T = 6.0, 3.0
POST_D = 7.6
MAG_IN = 4.0                                 # centre from outer face
S5_BEHIND_D4 = 3.0                           # S5 centre ahead of d4 bay back
EPOXY = 0.4

# ---------------------------------------------------------------- bezel
BEZEL_T = 1.0
BEZEL_GAP = 0.2                              # over the glass
BEZEL_END_GAP = 0.45                         # to front and back walls; more than TAB_CLEAR
WINDOW_INSET_X, WINDOW_INSET_Y = 1.4, 1.0    # from glass edges
WINDOW_CHAMFER = 0.4
HINGE_W = 2.0                                # centre strip
PADDLE_AHEAD, PADDLE_BEHIND = 1.3, 3.3       # tongue ends from button centre
PADDLE_TIP = 1.5                             # from board bay face
PADDLE_SLOT = 0.5
PADDLE_T = 0.6
NIB_D, NIB_GAP = 2.4, 0.2                    # NIB_GAP: free travel before the switch
TOE_W, TOE_T = 1.9, 0.8                      # PLAN: 4.0 wide, which the buttons trap
TOE_GAP_X = 0.1
TOE_OVER_PCB = 0.4
NUB_Y_TIP = 1.0
NUB_FLAT = 0.1                               # both nub faces are 45 degrees
TOE_POCKET_D = 0.8
TOE_PLAY = 0.2                               # pocket over and under the nub
SNAP_W, SNAP_T = 8.0, 0.7                    # PLAN: 0.8, which the PCB edge blocks
SNAP_GAP = 0.25                              # hook end of leg to back wall
SNAP_HOOK = 0.55                             # beyond the leg
SNAP_LEN, SNAP_HOOK_H = 10.0, 1.5            # hook bottom below plate; hook height
SNAP_RELIEF = 0.2                            # lower leg thinned on the PCB side
SNAP_RELIEF_OVER = 0.6                       # relief reaches this far above the PCB
SNAP_GUSSET = 0.6                            # 45 degree root gusset
SNAP_PLAY = 0.1                              # rear lift before the hook is stopped
SNAP_POCKET_D = 0.6
SNAP_POCKET_W = 8.4
LUG_W, LUG_L, LUG_DROP, LUG_GAP = 1.2, 1.6, 2.2, 0.1

# ---------------------------------------------------------------- OPTIONS
BEZEL_SCREWS = False
RESET_SLOT = True
SCREW_BOSS_D, SCREW_PILOT_D, SCREW_PILOT_DEPTH, SCREW_HOLE_D = 4.4, 1.7, 6.0, 2.2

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
    d8_y1 = IY0 + CELL["d8"][1] + spare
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
_d8_y1 = IY0 + CELL["d8"][1] + _spare_b / 2
_d12_y0 = _d8_y1 + DIV
_d12_y1 = _d12_y0 + CELL["d12"][1]
_mini_y1 = IY0 + MINI_BAY_L
BAYS = {
    "d4": (AX0, AX1, IY0, _d4_y1),
    "d6": (AX0, AX1, _d6_y0, _d6_y1),
    "d10": (AX0, AX1, _d6_y1 + DIV, IY1),
    "mini": (LX0, LX1, IY0, _mini_y1),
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
}

# electronics Z stack
CELL_Z0 = FLOOR + CELL_PAD
CELL_Z1 = CELL_Z0 + CELL_H
SHELF_Z0 = CELL_Z1 + CELL_SWELL
SHELF_Z1 = SHELF_Z0 + SHELF_T
PCB_Z0 = SHELF_Z1 + REAR_DEPTH
PCB_Z1 = PCB_Z0 + PCB_T
GLASS_Z1 = PCB_Z1 + GLASS_T
BEZEL_Z0 = GLASS_Z1 + BEZEL_GAP
BEZEL_Z1 = BEZEL_Z0 + BEZEL_T

# electronics plan
PCB_Y0 = IY0 + PCB_FRONT_GAP
PCB_Y1 = PCB_Y0 + PCB_L
PCB_X0 = MID - PCB_W / 2
PCB_X1 = MID + PCB_W / 2
GLASS_Y0 = PCB_Y0 + GLASS_FROM_USB
GLASS_Y1 = GLASS_Y0 + GLASS_L
BTN_X = (MID - BTN_SPACING / 2, MID + BTN_SPACING / 2)
BTN_Y = PCB_Y0 + BTN_FROM_USB
PADDLE_Y = (BTN_Y - PADDLE_AHEAD, BTN_Y + PADDLE_BEHIND)
LEDGE_Y = [(PCB_Y0 + 0.7, PCB_Y0 + 0.7 + LEDGE_L), (PCB_Y1 - 2.6 - LEDGE_L, PCB_Y1 - 2.6)]
CELL_X1 = BX1 - SEAT_RIGHT_W - CELL_SEAT_GAP
CELL_X0 = CELL_X1 - CELL_W
NOTCH_X = (MID - USB_NOTCH_W / 2, MID + USB_NOTCH_W / 2)
USB_CENTRE_Z = PCB_Z1 + USB_H / 2
NOTCH_Z = (USB_CENTRE_Z - USB_NOTCH_H / 2, USB_CENTRE_Z + USB_NOTCH_H / 2)

# bezel heights, all from the board stack
NIB_Z0 = PCB_Z1 + BTN_H + NIB_GAP
TOE_Z0 = min(PCB_Z1 + TOE_OVER_PCB, BASE_RIM - 1.9)
NUB_H = IY0 - NUB_Y_TIP                     # nub engagement, also the rise of each face
NUB_WALL_TOP = TOE_Z0 + 2 * NUB_H + NUB_FLAT    # top of the nub where it crosses the wall face
TOE_POCKET_Z = (TOE_Z0 - TOE_PLAY, NUB_WALL_TOP + TOE_PLAY)
SNAP_HOOK_Z = (BEZEL_Z0 - SNAP_LEN, BEZEL_Z0 - SNAP_LEN + SNAP_HOOK_H)
SNAP_POCKET_Z = (SNAP_HOOK_Z[0] - 0.2, SNAP_HOOK_Z[1] - SNAP_GAP + SNAP_PLAY)
SNAP_RELIEF_TOP = PCB_Z1 + SNAP_RELIEF_OVER     # thin from the leg tip up to here
LUG_Z0 = BEZEL_Z0 - LUG_DROP

# switch envelope
SW_X0 = BX0 + SW_X_OFFSET
