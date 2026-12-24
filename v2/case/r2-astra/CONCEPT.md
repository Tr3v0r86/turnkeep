# Astra case round 2: Switchback

## 1. The idea

**A flat magnetic cover and a removable tray wall, packed together as a slab.** The clever part is that the cover has two different sets of mating partners, selected by turning it over.

- **Closed:** A rounded rectangular slab with a flat roof. Seventeen narrow towers rise from the organiser to the roof. A continuous rectangular collar sits between the towers, forming the upper half of the case walls. The screen is protected.
- **Open:** Peel up the roof from a corner scallop. Lift out the collar. The portrait screen, seven dice and miniature are accessible.
- **In play:** Turn the roof over left-to-right. Drop the collar onto it. Seventeen magnetic contacts click home again, making a freestanding, four-sided rolling tray. Put it wherever you like, or pass it across the table.

The architectural advantage is that **the roof has no permanent deep rim**. It can flex enough for the magnets to correct a bow. The removable collar supplies the tray's stiffness and depth when needed.

## 2. Dimensions and packing

**116 × 140 × 30 mm**, approximately 487 cm³, 26% smaller by bounding volume than v1.

The perimeter consumes 11 mm per side, leaving 94 × 118 mm clear. All magnetic hardware stays outside that rectangle.

```text
             116 mm
    ┌──────────────────────┐
    │  d20   d12    d10    │
    │  d%    d8     d4     │
    ├─────────┬────┬───────┤
    │  Mini   │    │       │
    │  38×42  │Cell│Display│ 140 mm
    ├─────────┤    │       │
    │   d6    │    │  − +  │
    └─────────┴────┴──USB──┘
              Player
```

Internal length = 64 electronics + 1 divider + 26 + 1 + 26 dice rows = 118. Three dice columns give (94 − 2)/3 = 30.7 mm each. Front width = 38 miniature + 1.2 divider + 54.8 electronics.

| Closed Z stack, mm | Mini | Dice | Electronics |
|---|---:|---:|---:|
| Floor | 1.2 | 1.2 | 1.2 |
| Contents above floor | 25 | 21 | 11.6 |
| Clearance | 1.4 | 5.4 | 14.8 |
| Loose felt | 0.8 | 0.8 | 0.8 |
| Roof | 1.6 | 1.6 | 1.6 |
| **Total** | **30** | **30** | **30** |

The electronics clearance belongs to the hollow tray volume above the module. Nothing is suspended above a wiring cavity.

**Base limitation:** The documented attached 25 mm base fits. The bay accepts a detached 30 mm base. An attached 30 mm disc standing on edge requires 35 mm overall with the same allowances. Whether Trevor's 30 mm class miniature fits diagonally is unknown. I would retain the base and lengthen the towers and collar if necessary.

## 3. Magnetic architecture

**51 identical nickel-plated, axially magnetised Ø6 × 3 mm neodymium discs, assumed N48.** Seventeen in each component. No steel strikes.

Coordinates below are millimetres from the front-left corner viewed from above, USB towards the player.

| Edge | Organiser towers and closed roof | Collar feet |
|---|---|---|
| Left | x4.5, y10/40/70/100/130 | x4.5, y25/55/85/115 |
| Right | x111.5, y25/55/85/115 | x111.5, y10/40/70/100/130 |
| Front | y4.5, x28/52/76/100 | y4.5, x16/40/64/88 |
| Back | y135.5, x28/52/76/100 | y135.5, x16/40/64/88 |

All roof working faces are **north**. Tower tops and collar undersides are **south**. Flipping the roof transforms x into 116 − x, exactly matching the collar feet. During storage those feet occupy the spaces between towers. An incorrectly seated collar presents south to south over the towers.

Two asymmetric tapered locating pegs beside roof magnets engage matching tower sockets or mirrored collar sockets. One socket is elongated to accommodate shrinkage. They take shear and reject reversed assembly. The magnets set Z.

Tower faces sit at Z26.0. Local roof pads are 4 mm thick including the skin. Collar feet rest at Z13.8 during transport, with the collar extending to Z28.1. Its continuous inner wall clears the roof by 0.3 mm.

**Every working gap is zero.** Exposed nickel contacts exposed nickel.

### Pull and bow

Using magnetic pressure \(F=B^2A/(2\mu_0)\), area 28.3 mm² and an assumed effective contact field of 0.55 T gives **3.4 N per pair**, approximately **58 N total**. Allow ±50% for field distribution, grade and fit. Actual pull is unknown.

- Estimated loaded organiser 190 g gives 1.86 N static and 9.3 N at 5g.
- Estimated roof plus loose contents 90 g gives 0.88 N static and 4.4 N at 5g.
- Even half nominal simultaneous pull gives 29 N. Corner peeling and impact require separate tests.

Five, four, four and four contacts cover the free edges. Maximum ordinary station spacing is 30 mm.

For a 0.5 mm global bow across 107 mm, model the 140 × 1.6 mm PETG roof section as a simply supported beam. \(I=140(1.6)^3/12=47.8\text{ mm}^4\). Assuming \(E=2000\text{ MPa}\), centre correction requires \(48EI(0.5)/107^3=1.87\text{ N}\).

Three central contacts delivering even 1 N each at 0.5 mm separation should recover that bow. This is a preliminary beam calculation. Local curl, compound curvature and actual gap pull remain unknown.

### Retention

Use clearance pockets, keyed epoxy reservoirs behind each disc and abraded pocket walls. Cure against a flat release-film fixture with faces 0.1 mm proud of surrounding plastic. No interference fit or sustained hoop stress. Mask faces during bonding. Loose felt stops inside the collar. Any future covering terminates outside the landing pads.

## 4. Electronics and manufacture

Portrait T-Display-S3 beside a protected **602050 cell**, 6 × 20 × 50 mm, nominal 550–600 mAh. Short direct JST 1.25 lead through the divider. Verify connector polarity, protection-board length and socket position.

Module height = 1.2 floor + 0.5 clearance + 9.9 board assembly + 0.2 glass clearance + 1 bezel = **12.8 mm**.

PCB edge stops and ledges immediately beneath both switches resist movement. Two integral PETG flexure paddles, 18.1 mm apart, with 0.3 mm resting clearance. Two M2 screws over the battery-end margins and two locating tongues retain the bezel. Recessed USB-C opening usable closed. Side reset pinhole aligned after measuring the board.

No known direct static-field issue for the Li-Po or display. Effects on board inductors, antenna performance and nearby ferrous components are unknown. Test charging, battery operation and Bluetooth with both assemblies fitted.

**Four PETG prints:** organiser floor down, roof exterior down, collar inverted with gusseted feet, bezel face down. No planned supports. All fit a 180 mm bed.

Estimated solid-equivalent volumes in cm³:

| Feature | Volume |
|---|---:|
| Both skins, 116 × 140 × 2.8 | 45.5 |
| Lower walls and collar | 17.6 |
| Hollow towers, pads and feet, less magnet pockets | 20.9 |
| Dividers, bezel, seats and fillets | 17 |
| **Total** | **101** |

101 × 1.27 = **128 g printed**, ±15%. Magnets add approximately 32 g. Medium cost class, driven by 51 magnets and assembly labour.

Tray floor approximately 95 × 119 mm, wall approximately 16 mm above felt.

## 5. Risks, first print and scores

1. Multiple magnetic contacts may fail to seat simultaneously.
2. Fifty-one adhesive joints introduce assembly and ageing risk.
3. The extra collar makes setup slower and consumes perimeter space.

**First coupon:** Print the full roof, skeletal tower perimeter and collar. Introduce a measured 0.5 mm bow. Require all contacts seated, at least 20 N straight pull, comfortable corner peeling and successful mirrored docking. Repeat after 200 cycles, a 60°C empty-case soak and an inverted 5g loaded shake.

| Criterion | /10 |
|---|---:|
| Thinness | 7 |
| Lightness | 6 |
| Lid reliability | 7 |
| Tray quality | 8 |
| Build ease | 4 |
| Click satisfaction | 9 |

**The bet:** Separating the flexible magnetic roof from the structural tray wall solves the conflict between correcting lid warp and building a properly deep rolling tray. The price is one extra handling step and a considerable magnet installation job.