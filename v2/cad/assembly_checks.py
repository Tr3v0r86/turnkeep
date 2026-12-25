"""Can the cell, guard and switch actually be put in?"""
import params as P
import parts
from geom import volume


def lift_path(body, obstacles, lifts=(15, 12, 10, 8, 6, 4, 2, 1, 0.5, 0)):
    """Lowered straight down into the seated position. Returns worst overlap."""
    return max(volume(body.translate(parts.V(0, 0, z)), o) for z in lifts for o in obstacles)


def switch_path(base):
    """Switch lowered into the empty base behind the front corbel, then slid forward."""
    body = parts.switch_dummy()
    moves = [(P.SW_ENTRY_SHIFT, lift) for lift in (18, 15, 12, 9, 6, 3, 1, 0)]
    moves += [(P.SW_ENTRY_SHIFT * (1 - i / 10), 0) for i in range(1, 11)]
    return max(volume(body.translate(parts.V(0, dy, dz)), base) for dy, dz in moves)
