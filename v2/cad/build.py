"""Export STEP, STL and coupons to out/. STLs are in print orientation."""
from pathlib import Path

import cadquery as cq

import coupons
import params as P
import parts

OUT = Path(__file__).resolve().parent / "out"
STL_TOL, STL_ANG = 0.01, 0.1


def lf(path):
    """Force LF line endings on a text export."""
    data = path.read_bytes()
    path.write_bytes(data.replace(b"\r\n", b"\n"))


def stl(shape, name):
    cq.exporters.export(shape, str(OUT / f"{name}.stl"), tolerance=STL_TOL,
                        angularTolerance=STL_ANG, opt={"ascii": False})


def step(shape, name):
    cq.exporters.export(shape, str(OUT / f"{name}.step"))
    lf(OUT / f"{name}.step")


def assembly():
    """Coloured closed box with contents, for viewing."""
    asm = cq.Assembly(name="turnkeep_v2_compact")
    colours = {
        "base": (0.85, 0.83, 0.76), "lid": (0.55, 0.60, 0.68), "bezel": (0.25, 0.25, 0.28),
        "guard": (0.75, 0.62, 0.20),
    }
    shapes = {"base": parts.base(), "lid": parts.lid(), "bezel": parts.bezel(),
              "guard": parts.guard()}
    for name, shape in shapes.items():
        asm.add(cq.Workplane().add(shape), name=name, color=cq.Color(*colours[name]))
    extras = parts.content_dummies()
    extras.update(parts.magnets("base"))
    extras.update(parts.magnets("lid"))
    extras.update(parts.dock_magnets("base"))
    extras.update(parts.dock_magnets("lid"))
    pins = parts.pin_dummies()
    extras.update(pins)       # replaces the full-length corridor used for checks
    for name, shape in extras.items():
        if name.startswith("mag"):
            colour = (0.15, 0.15, 0.15)
        elif name in ("pcb", "glass", "usb", "rear_parts", "button_left", "button_right", "cell",
                      "pins_left", "pins_right"):
            colour = (0.20, 0.45, 0.30)
        else:
            colour = (0.70, 0.30, 0.25)
        asm.add(cq.Workplane().add(shape), name=name, color=cq.Color(*colour))
    return asm


def main():
    OUT.mkdir(exist_ok=True)
    print(f"box {P.W} x {P.D} x {P.H}")
    base, lid, bezel = parts.base(), parts.lid(), parts.bezel()
    guard = parts.guard()
    for name, shape, flip in (("base", base, False), ("lid", lid, True), ("bezel", bezel, True),
                              ("guard", guard, True)):
        step(shape, name)
        stl(coupons.to_bed(shape, flip=flip), name)
    for name, make in (("coupon_a", coupons.coupon_a), ("coupon_b", coupons.coupon_b),
                       ("coupon_b2", coupons.coupon_b2), ("coupon_c", coupons.coupon_c),
                       ("coupon_dock", coupons.coupon_dock)):
        stl(make(), name)
        print("built", name)
    assembly().save(str(OUT / "assembly.step"))
    lf(OUT / "assembly.step")
    print("exports written to", OUT)


if __name__ == "__main__":
    main()
