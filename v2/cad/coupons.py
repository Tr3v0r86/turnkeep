"""Test coupons, already laid out on the print bed. No exports on import."""
import cadquery as cq

import params as P
import parts

V = cq.Vector


def to_bed(shape, flip=False, at=(0.0, 0.0)):
    """Optionally turn upside down, then put the min corner at (at, z=0)."""
    if flip:
        shape = shape.rotate(V(0, 0, 0), V(1, 0, 0), 180)
    bb = shape.BoundingBox()
    return shape.translate(V(at[0] - bb.xmin, at[1] - bb.ymin, -bb.zmin))


def _ticks(shape, count):
    """1, 2 or 3 grooves on the outer end face, beside the magnet."""
    grooves = [parts.box(P.W - 0.4, P.W + 1, 8.0 + i * 1.4, 8.7 + i * 1.4, 0, 60)
               for i in range(count)]
    return shape.cut(*grooves)


def coupon_a():
    """S3 corner of base and lid, three pocket sizes. Six solids."""
    crop = parts.box(P.W - 9, P.W, 0, 12, -1, 60)
    solids = []
    for i, step in enumerate((-1, 0, 1)):
        delta = step * P.MAG_POCKET_STEP
        base = parts.base(P.MAG_POCKET_BASE_D + delta).intersect(crop)
        lid = parts.lid(P.MAG_POCKET_LID_D + delta).intersect(crop)
        solids.append(to_bed(_ticks(parts.only_solid(base), i + 1), at=(i * 13, 0)))
        solids.append(to_bed(_ticks(parts.only_solid(lid), i + 1), flip=True, at=(i * 13, 16)))
    return cq.Compound.makeCompound(solids)


def _column(y1):
    return parts.box(P.BX0 - P.DIV, P.BX1 + P.DIV, -1, y1, -1, 60)


def coupon_b(y1=30.0):
    """Electronics column of the base and the matching length of bezel."""
    base = parts.only_solid(parts.base().intersect(_column(y1)))
    bezel = parts.only_solid(parts.bezel().intersect(_column(y1)))
    return cq.Compound.makeCompound(
        [to_bed(base), to_bed(bezel, flip=True, at=(P.BOARD_BAY_W + 6, 0))])


def coupon_b2():
    """Full-length column, so the uncropped bezel and its snap can be tried."""
    return coupon_b(P.D + 1)


def coupon_dock():
    """Right rear corner of base and lid: the two right hand dock pockets. Two solids."""
    crop = parts.box(P.W - 20, P.W + 1, P.D - 8, P.D + 1, -1, 60)
    base = parts.only_solid(parts.base().intersect(crop))
    lid = parts.only_solid(parts.lid().intersect(crop))
    return cq.Compound.makeCompound([to_bed(base), to_bed(lid, flip=True, at=(24, 0))])


def coupon_c():
    """Trial base: everything up to the rim, so dice meet the cells at their widest."""
    tray = parts.base().intersect(parts.box(-1, P.W + 1, -1, P.D + 1, -1, P.BASE_RIM))
    return to_bed(parts.only_solid(tray))
