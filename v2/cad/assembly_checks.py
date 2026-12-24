"""Can the bezel and cell actually be put in? Searched in cross section."""
import heapq

import numpy as np
from shapely import affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely.prepared import prep

import params as P
import parts
from geom import section, volume

PIVOT = (P.NUB_Y_TIP + 0.3, P.TOE_Z0 + P.NUB_H + 0.2)     # (y, z) near the toe nubs
SLICES = [P.BX0 + d for d in (0.2, 1.0, 1.9, 3.5, 4.0)]       # through toe, stop, button, nib


def _hits(prepared, obstacle, moved):
    return prepared.intersects(moved) and obstacle.intersection(moved).area > 2e-3


def toe_insertion(base, bezel, board, start_tilt=0):
    """Best-first search for a path that takes the seated toe end up and out.

    Moves: shift in Y, lift in Z, tilt about the toe (rear up). With start_tilt
    (degrees, even) the rear is already raised and stays at least that high, so
    the snap leg is above the back wall. The leg is excluded here and checked in
    snap_swing.
    """
    front = bezel.intersect(parts.box(-5, P.W + 5, -5, 20, 0, 40))
    cases = []
    for x in SLICES:
        obstacle = unary_union([section(base, "x", x)]
                               + [section(s, "x", x) for s in board.values()]).buffer(-0.003)
        cases.append((obstacle, prep(obstacle), section(front, "x", x).buffer(-0.003)))

    def moved(shape, state):
        ty, tz, tilt = state
        turned = affinity.rotate(shape, 2 * tilt, origin=PIVOT)
        return affinity.translate(turned, ty / 10, tz / 10)

    def free(state):
        return all(not _hits(p, o, moved(m, state)) for o, p, m in cases)

    start = (0, 0, start_tilt // 2)
    if not free(start):
        return {"found": False, "reason": "seated position collides"}
    queue, parent = [(0.0, start)], {start: None}
    while queue:
        _, state = heapq.heappop(queue)
        if min(moved(m, state).bounds[1] for _, _, m in cases) > P.BASE_RIM + 0.3:
            path = []
            while state is not None:
                path.append((state[0] / 10, state[1] / 10, 2 * state[2]))
                state = parent[state]
            path.reverse()
            return {"found": True, "max_tilt_deg": max(s[2] for s in path),
                    "max_shift_y": max(s[0] for s in path),
                    "min_shift_y": min(s[0] for s in path), "steps": len(path),
                    "path_out": path}
        for delta in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            nxt = tuple(a + b for a, b in zip(state, delta))
            if not (-6 <= nxt[0] <= 20 and 0 <= nxt[1] <= 50 and start[2] <= nxt[2] <= 30):
                continue
            if nxt in parent or not free(nxt):
                continue
            parent[nxt] = state
            lowest = min(moved(m, nxt).bounds[1] for _, _, m in cases)
            heapq.heappush(queue, (0.05 * nxt[2] - lowest, nxt))
    return {"found": False, "reason": "no path found", "states": len(parent)}


def _bend(polygon, tip):
    """Deflect a leg section toward -Y as an end-loaded cantilever."""
    root, hook = P.BEZEL_Z0, sum(P.SNAP_HOOK_Z) / 2

    def shift(y, z):
        u = min(max((root - z) / (root - hook), 0.0), 1.15)
        return y - tip * (3 * u * u - u ** 3) / 2, z

    ring = np.array(polygon.exterior.coords)
    dense = []
    for a, b in zip(ring[:-1], ring[1:]):
        steps = max(int(np.linalg.norm(b - a) / 0.2), 1)
        dense += [a + (b - a) * i / steps for i in range(steps)]
    return Polygon([shift(*point) for point in dense])


def leg_region():
    return parts.box(P.MID - P.SNAP_W / 2, P.MID + P.SNAP_W / 2, P.IY1 - 1.5, P.D + 5,
                     0, P.BEZEL_Z0 - 0.3)


def snap_window(base, bezel, board, board_back=0.0, max_tilt=10.0, step=0.02):
    """Narrowest range of tip deflection that clears both wall and board, over all tilts.

    Returns (window, tilt, low, high). A window of -1 means no deflection clears.
    """
    x = P.MID
    moved = [s.translate(parts.V(0, board_back, 0)) for s in board.values()]
    obstacle = unary_union([section(base, "x", x)]
                           + [section(s, "x", x) for s in moved]).buffer(-0.003)
    prepared = prep(obstacle)
    pieces = section(bezel.intersect(leg_region()), "x", x).buffer(-0.003)
    pieces = list(getattr(pieces, "geoms", [pieces]))
    bent = {}

    def clear(tilt, n):
        if n not in bent:
            bent[n] = [_bend(p, n * step) for p in pieces]
        return all(not _hits(prepared, obstacle,
                             affinity.rotate(p, tilt, origin=PIVOT)) for p in bent[n])

    worst = (99.0, 0.0, 0.0, 0.0)
    limit = int(2.0 / step)
    for tilt in np.arange(0, max_tilt + 0.01, 0.25):
        tilt = float(tilt)
        low = next((n for n in range(limit) if clear(tilt, n)), None)
        if low is None:
            return (-1.0, tilt, 0.0, 0.0)
        high = low
        while high < limit and clear(tilt, high + 1):
            high += 1
        row = (round((high - low) * step, 3), tilt, round(low * step, 3), round(high * step, 3))
        worst = min(worst, row)
    return worst


def snap_swing(base, bezel, board, max_tilt=10.0):
    """Tip deflection the snap leg needs while the bezel swings down about the toes."""
    leg = bezel.intersect(leg_region())
    x = P.MID
    obstacle = unary_union([section(base, "x", x)]
                           + [section(s, "x", x) for s in board.values()]).buffer(-0.003)
    prepared = prep(obstacle)
    pieces = section(leg, "x", x).buffer(-0.003)
    pieces = list(getattr(pieces, "geoms", [pieces]))
    rows = []
    for tilt in np.arange(0, max_tilt + 0.01, 0.5):
        need = None
        for tip in np.arange(0, 3.01, 0.05):
            turned = [affinity.rotate(_bend(p, tip), float(tilt), origin=PIVOT) for p in pieces]
            if all(not _hits(prepared, obstacle, p) for p in turned):
                need = round(float(tip), 2)
                break
        rows.append((float(tilt), need))
    return rows


def body_swing(base, bezel, board):
    """Overlap of the bezel, without its snap leg, while swinging down about the toes."""
    body = bezel.cut(leg_region())
    axis_a = parts.V(0, *PIVOT)
    axis_b = parts.V(1, *PIVOT)
    worst = 0.0
    for tilt in (1, 2, 4, 6, 8, 10):
        turned = body.rotate(axis_a, axis_b, tilt)
        worst = max(worst, sum(volume(turned, s) for s in [base, *board.values()]))
    return worst


def cell_path(base):
    """Cell lowered left of its seat, then slid right. Returns worst overlap."""
    cell = parts.cell_dummy()
    worst = 0.0
    for lift in (15, 12, 9, 6, 3, 1, 0):
        worst = max(worst, volume(cell.translate(parts.V(-P.CELL_DROP_SHIFT, 0, lift)), base))
    for step in range(1, 8):
        dx = -P.CELL_DROP_SHIFT * (1 - step / 7)
        worst = max(worst, volume(cell.translate(parts.V(dx, 0, 0)), base))
    return worst


def switch_path(base):
    """Switch lowered behind the front ledges with the cell seated, then slid forward."""
    body = parts.switch_dummy()
    obstacles = [base, parts.cell_dummy()]
    moves = [(P.SW_ENTRY_SHIFT, lift) for lift in (18, 15, 12, 9, 6, 3, 1, 0)]
    moves += [(P.SW_ENTRY_SHIFT * (1 - i / 10), 0) for i in range(1, 11)]
    return max(volume(body.translate(parts.V(0, dy, dz)), o)
               for dy, dz in moves for o in obstacles)
