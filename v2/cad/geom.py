"""Small measuring helpers shared by verify.py and render.py."""
import cadquery as cq
from shapely.geometry import Polygon
from shapely.ops import unary_union

import parts

AXES = {"x": 0, "y": 1, "z": 2}


def section(shape, axis, pos):
    """Cross section as a shapely geometry in the two remaining coordinates."""
    k = AXES[axis]
    lo, hi = [-60.0, -60.0, -60.0], [200.0, 200.0, 200.0]
    lo[k], hi[k] = pos, pos + 0.002
    slab = parts.box(lo[0], hi[0], lo[1], hi[1], lo[2], hi[2])
    keep = [i for i in range(3) if i != k]
    triangles = []
    for face in shape.intersect(slab).Faces():
        centre = face.Center().toTuple()
        normal = face.normalAt().toTuple()
        if abs(centre[k] - pos) > 1e-4 or abs(normal[k]) < 0.99:
            continue
        verts, tris = face.tessellate(0.005, 0.1)
        points = [v.toTuple() for v in verts]
        for tri in tris:
            poly = Polygon([(points[i][keep[0]], points[i][keep[1]]) for i in tri])
            if poly.area > 1e-9:
                triangles.append(poly.buffer(1e-5, join_style=2))
    return unary_union(triangles)


def volume(a, b):
    """Common volume of two shapes, with a bounding box prefilter."""
    p, q = a.BoundingBox(), b.BoundingBox()
    if (p.xmax <= q.xmin or q.xmax <= p.xmin or p.ymax <= q.ymin or q.ymax <= p.ymin
            or p.zmax <= q.zmin or q.zmax <= p.zmin):
        return 0.0
    return sum(s.Volume() for s in a.intersect(b).Solids())


def probe(shape, start, end):
    """Pieces of the segment start-end that lie inside the shape: [(length, p0, p1)]."""
    line = cq.Edge.makeLine(cq.Vector(*start), cq.Vector(*end))
    return [(e.Length(), e.startPoint().toTuple(), e.endPoint().toTuple())
            for e in shape.intersect(line).Edges()]


def inside_length(shape, start, end):
    return sum(piece[0] for piece in probe(shape, start, end))
