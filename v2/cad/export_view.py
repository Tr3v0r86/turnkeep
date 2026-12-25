"""Write view/model.json for the comment viewer: meshes in assembly coordinates plus named regions."""
import base64
import json
from pathlib import Path

import numpy as np

import params as P
import parts

OUT = Path(__file__).resolve().parent / "view"

GROUPS = [
    # id, label, colour, lift when exploded (mm at full), shapes
    ("base", "Base", "#d6d0be", 0),
    ("lid", "Lid", "#8c9bb4", 46),
    ("cap", "Button cap", "#5a5a64", 30),
    ("jst", "JST connector (assumed)", "#e8e4da", 11),
    ("shelf", "Cell guard", "#c8a53c", 0),
    ("magnets_base", "Magnets, base", "#2a2a2e", 0),
    ("magnets_lid", "Magnets, lid", "#2a2a2e", 46),
    ("dock_base", "Side dock magnets, base", "#b06a20", 0),
    ("dock_lid", "Side dock magnets, lid", "#b06a20", 46),
    ("board", "LilyGo board", "#3c8250", 11),
    ("pins", "Header pins (assumed)", "#b9962e", 11),
    ("battery", "Battery", "#7d8fa3", 0),
    ("dice", "Dice (stand-ins)", "#be4b3c", 0),
    ("mini", "Mini (stand-in)", "#af73a5", 0),
]


def soup(shapes):
    out = []
    for shape in shapes:
        verts, tris = shape.tessellate(0.04, 0.25)
        pts = np.array([v.toTuple() for v in verts], dtype=np.float32)
        out.append(pts[np.array(tris, dtype=np.int64).reshape(-1)])
    return np.concatenate(out).astype("<f4")


def main():
    OUT.mkdir(exist_ok=True)
    board = parts.board_dummies()
    shapes = {
        "base": [parts.base()],
        "lid": [parts.lid()],
        "cap": [parts.cap()],
        "jst": [parts.jst_dummy()],
        "shelf": [parts.guard()],     # id kept so the viewer keeps working
        "magnets_base": list(parts.magnets("base").values()),
        "magnets_lid": list(parts.magnets("lid").values()),
        "dock_base": list(parts.dock_magnets("base").values()),
        "dock_lid": list(parts.dock_magnets("lid").values()),
        "pins": list(parts.pin_dummies().values()),
        "board": list(board.values()),
        "battery": [parts.cell_dummy()],
        "dice": list(parts.die_dummies().values()),
        "mini": [parts.mini_dummy()],
    }
    groups = []
    for gid, label, colour, lift in GROUPS:
        data = soup(shapes[gid])
        groups.append({"id": gid, "label": label, "colour": colour, "lift": lift,
                       "triangles": len(data) // 3,
                       "positions": base64.b64encode(data.tobytes()).decode("ascii")})
    names = {"d4": "d4 cell", "d6": "d6 cell", "d8": "d8 cell", "d10": "d10 cell",
             "d12": "d12 cell", "d20": "d20 cell", "dpct": "d% cell",
             "mini": "mini bay", "board": "board bay"}
    model = {
        "size": {"w": P.W, "d": P.D, "h": P.H},
        "walls": {"end": P.END_W, "side": P.SIDE_W, "divider": P.DIV, "floor": P.FLOOR,
                  "roof": P.ROOF, "contact": P.CONTACT, "base_rim": P.BASE_RIM,
                  "lid_rim": P.LID_RIM, "board_rim": P.BOARD_RIM},
        "inner": {"x0": P.END_W, "x1": P.W - P.END_W, "y0": P.IY0, "y1": P.IY1},
        "bays": [{"name": names[k], "x0": v[0], "x1": v[1], "y0": v[2], "y1": v[3]}
                 for k, v in P.BAYS.items()],
        "stations": [{"name": k, "x": x, "y": y} for k, (x, y) in P.STATIONS.items()],
        "post_d": P.POST_D,
        "usb_notch": {"x0": P.NOTCH_X[0], "x1": P.NOTCH_X[1],
                      "z0": P.NOTCH_Z[0], "z1": P.NOTCH_Z[1]},
        "buttons": [{"x": x, "y": P.BTN_Y} for x in P.BTN_X],
        "glass": {"x0": P.MID - P.GLASS_W / 2, "x1": P.MID + P.GLASS_W / 2,
                  "y0": P.GLASS_Y0, "y1": P.GLASS_Y1},
        "groups": groups,
    }
    text = json.dumps(model, separators=(",", ":"))
    (OUT / "model.json").write_bytes(text.encode("utf-8"))
    print("model.json", len(text), "bytes;",
          ", ".join(f"{g['id']} {g['triangles']}" for g in groups))
    print("size", P.W, P.D, P.H)


if __name__ == "__main__":
    main()
