# Slab-Slide: slim slab with a sliding dovetail lid

Status: design round 1, 2026-12-24. Concept only. Nothing is built, printed or measured. Every board, die and miniature dimension is the nominal value from `v2/BRIEF.md`. Anything marked (est.) is my own estimate. Anything marked (unverified) comes from the research notes or from memory and must be checked before CAD.

Drawing: `drawing.svg` in this folder, 4 px per mm. Coordinates used below: X runs along the length from the USB end (X = 0) to the far end (X = 145). Y runs across the width (0 to 90). Z runs up from the table (0 to 30).

## 1. The idea

A 145 x 90 x 30 mm slab in two main prints. The body is a thin-walled open tray. The lid is a shallow channel (a 2 mm plate with two 13 mm skirts and one end wall) that slides on from the far end along 45 degree dovetail rails printed on the outside of the body's long walls. When shut, the lid is held on all four edges by bare plastic: two rails, a wedge hood at the USB end and its own end wall with a snap at the far end. There are no magnets anywhere, so nothing can be defeated by a covering. Pulled off and flipped, the lid is a 133 x 86 mm lined rolling tray with 12 mm walls. Its open end has an 8 mm tongue that slides under the USB end of the body, so the body's 30 mm end wall becomes the tray's fourth wall and backstop. The screen runs down the centreline of the body with four dice cells on each side, and the miniature lies in a bay at the far end. The lid costs no thickness: its skirts hang outside the cavity, so the Z stack is only floor, contents, liner and a 2 mm plate.

### Closed

A plain rectangular slab. The top is one flat lid face from X = 4.25 to 145. A 10 mm body "headband" at the USB end carries the hood and the USB-C opening. The seam is a horizontal line at Z = 15.0 on both long sides and the far end. The screen, buttons and dice are covered and protected in a bag. USB-C is open in the end wall, so it charges closed.

Decision: the screen is not visible when closed. I traded this for a full-length tray, a lid with no window or notch (a plain rectangle stays flat; v1's L-shaped lid did not) and a protected screen. Sliding the lid back about 105 mm exposes the screen and all dice while the mini stays covered, held by rail friction only.

### Open

Slide the lid 143 mm toward the far end and it comes free. The body shows, from the USB end: two flexure buttons, the portrait screen and the battery cover (one deck plate, 28.6 mm wide), flanked by eight 24.75 x 25.65 mm cells (seven dice and one spare), then a 42 x 35 mm mini bay and a 36.9 x 35 mm kit pocket.

### In play

The lid is flipped, liner up, and its tongue slid under the USB end of the body. The player sits at the tray end. Reading order from the player: tray, buttons, screen (portrait, upright to the player), empty dice cells, mini bay. The mini stands on the table. Overall 279.75 x 90 mm. The tray also works loose beside the body, but then its fourth side is open.

## 2. Dimensions and Z stack-up

Overall closed: 145.0 x 90.0 x 30.0 mm. Bounding volume 391.5 cm3 against v1's 657 cm3 (166 x 110 x 36), a 40 percent cut.

In play: 279.75 x 90 x 30 mm (142.75 lid + 145 body - 8 overlap).

### Z stack per zone (all add to 30.0)

| Layer | Mini zone | Dice zone | Electronics zone |
|---|---:|---:|---:|
| Floor (PETG, 6 layers of 0.2) | 1.2 | 1.2 | 1.2 |
| Contents | mini on its side 25.0 | tallest die (d20) 20.5 | open void 14.6, then board glass-to-rear 9.9 |
| Deck plate over glass | none | none | 1.0 |
| Air gap | 0.8 | 5.3 (spare) | 0.3 |
| Lid liner | 1.0 | 1.0 | 1.0 |
| Lid plate | 2.0 | 2.0 | 2.0 |
| Total | 30.0 | 30.0 | 30.0 |

Checks: 1.2 + 25.0 + 0.8 + 1.0 + 2.0 = 30.0. 1.2 + 20.5 + 5.3 + 1.0 + 2.0 = 30.0. 1.2 + 14.6 + 9.9 + 1.0 + 0.3 + 1.0 + 2.0 = 30.0.

What sets thickness: the miniature lying on its side with its 25 mm base on edge. Everything else is 5.0 mm of structure and gap around it. The dice zone has 5.3 mm spare and the electronics zone has 14.6 mm spare. There is no liner under the mini (it rests on bare floor) and the mini has only 0.8 mm of air, so a mini that measures over 25.8 mm does not fit.

Honest route to the 26 mm stretch: only with a mini whose base detaches (about 15 mm lying down, from the research notes, unverified). Then the d20 sets the limit: 1.2 + 20.5 + 0.5 + 1.0 + 2.0 = 25.2 mm, and the whole design scales down in Z with no other change. With the mini as it is today, 30.0 is the floor for this layout unless the lid plate or liner is thinned, and I would not thin the plate.

### Walls and floors

| Feature | Thickness |
|---|---:|
| Floor | 1.2 |
| Long side wall, lower (Z 1.2 to 11.55) | 1.6 |
| Long side wall, upper inset (Z 15.0 to 26.7) | 1.8 |
| USB end wall | 2.0 |
| Far end wall | 1.6 lower, 1.8 upper |
| Internal dividers and screen strip walls | 1.0 |
| Battery floor (26.6 mm printed bridge) | 1.2 |
| Deck plate | 1.0 (button hinge web 0.6) |
| Lid plate | 2.0 |
| Lid skirts and end wall | 1.8 |

The side walls joggle inward at 45 degrees between Z 11.55 and 15.0 so that the lid skirts sit flush with the lower body. Cavity width is 86.8 mm below the joggle and 79.9 mm above it.

### Plan layout (cavity X 2.0 to 139.95, Y 5.05 to 84.95)

- Screen strip: Y 30.7 to 59.3, X 2.0 to 104.0. Two 1.0 mm walls with a 26.6 mm bay between them.
- Dice cells: four per side, each 24.75 (X) x 25.65 (Y), with 1.0 mm dividers. 4 x 24.75 + 3 x 1.0 = 102.0. Longest die dimension is about 24 mm, so the fit is close and must be checked against the real set.
- Cross wall at X 104 to 105.
- Mini bay 42.0 (Y) x 34.95 (X) for a 39 x 33 mm footprint. Kit pocket 36.9 x 34.95, 25.8 deep, for a spare die, tokens or a detached base.

## 3. Closure, flatness and the tray

### Closure: sliding dovetail, no magnets

| Fit | Nominal |
|---|---:|
| Hook and flange engagement (each side, 45 degree faces) | 1.2 |
| Side gap, skirt inner face to flange face | 0.25 per side |
| Lift gap, hook face to flange underside | 0.20 |
| Vertical rest | skirt bottom on body shelf at Z 15.0, bare plastic |
| Rail length engaged when shut | 134.75 per side |
| Body top edges to liner | 0.3 |
| Hood wedge to lid tip | 0.1 normal to the 45 degree face at the snap position |
| Far end gap, body upper wall to lid end wall | 1.45 (houses the snap) |

The research notes quote 0.12 to 0.15 mm published clearances for short sliding lids (unverified). I chose 0.25 because these rails are 135 mm long and two materials are involved. Coupon 1 tunes it in 0.05 steps.

Catch: a 12 mm wide cantilever tongue cut into the body's far end wall carries a 30 degree two-way barb that drops into a 0.55 mm groove inside the lid end wall. Target 5 to 10 N to start the slide (est., to be tuned on the coupon). Open by pushing the lid with a thumb in the scallop on its end wall.

Shaken upside down: the contents (about 35 g of dice and a mini, est.) load the lid plate, which hangs on 2 x 134.75 mm of hook. The snap only resists sliding, against the lid's own 47 g. Every holding point is plastic on plastic.

### Why the lid stays flat

1. Shape. The lid is a full rectangle with no notch or window, and a channel section: two 13 mm skirts make it a beam along its 143 mm length, where a flat plate bows most.
2. Four-edge capture. Both long edges are hooked under the body flanges for their whole length. The leading tip is wedged under the 45 degree hood. The far end has its own 13 mm wall plus the snap. The free ends of the skirts have 1.8 mm tenons that enter slots in the body cheeks, so the open end of the channel cannot splay and unhook.
3. Flush does not depend on flatness. The visible seam is the skirt bottom on the shelf at Z 15.0, set by the rails. If the plate bows 0.5 mm across its 86 mm free width, nothing unlatches and the seam does not open. v1 needed a flat face to keep 0.4 mm magnet gaps; this design has no such requirement.
4. Material. Lid in carbon-fibre PETG, roughly twice the stiffness of PLA or plain PETG and lower creep (est. from general data, unverified for any specific filament). Heat deflection for PETG is about 70 to 75 C against 55 to 58 C for PLA (research notes, unverified).
5. Nothing is glued to the outside. The only lining is 1 mm adhesive felt on the inside face.

What is not restrained: upward bow in the middle of the plate across the width. The plate's own 2.0 mm stiffness and the clamped edges resist it. A closed car in Bangkok sun can exceed PETG's limit; no printed PETG part should be left there.

### Tray

- Rolling floor: liner 132.95 x 86.4 mm. Walls 12.0 mm above the liner on three sides, with the 1.2 mm hooks forming a small inward lip on the two long walls.
- Fourth side: the body's USB end wall, 30 mm tall, when docked.
- Dock: the lid's leading 8.0 mm is a bare tongue, 83.9 wide and 2.0 thick. It slides into a rebate under the USB end of the body, 84.4 wide x 8.25 deep x 2.3 high (0.25 side clearance, 0.3 height clearance). A 0.4 mm ridge on the rebate ceiling drops into a groove on the tongue: the body rides up over it and settles, so the click comes from the body's weight. Two 2.8 mm side feet keep the body level.
- The rebate raises the floor to Z 3.5 for the first 9.45 mm. That sits under the first dice cells (depth there 23.5 mm, still above the 20.5 mm die) and under the board void, so it costs no thickness.

Tray limits, stated plainly: 12 mm walls are lower than a commercial tray. Undocked, one end is open. Docked, a charging cable would hang over the tray, so charge between sessions. The in-play footprint is 280 mm long.

## 4. Electronics module

Layout: T-Display-S3 in portrait on the centreline, USB-C at the body's USB end wall, buttons at that end as left (minus) and right (plus). The battery is beside the board in the same plane, in line behind it under the same deck. Nothing is stacked.

| Item | Position |
|---|---|
| PCB 60.8 x 25.5 | X 3.2 to 64.0, Y 32.25 to 57.75, Z 19.32 to 20.52 |
| Glass 49.9 x 26.0 | X 12.2 to 62.1 (assumes glass starts 9.0 mm from the USB edge of the PCB; unknown, to be measured), face at Z 25.7 |
| Rear components | down to Z 15.8 |
| Buttons | X 5.5, Y 35.95 and 54.05, tops at Z 23.0 |
| USB-C body | Z 20.52 to 23.68; wall opening 13.0 x 7.0 at Z 18.6 to 25.6, with a 1 mm deep 16 x 9 relief outside for plug overmoulds |
| Cell bay | X 65.0 to 103.0, 26.6 wide, floor at Z 18.5 |

Module thickness: deck top (26.7) to lowest rear component (15.8) = 10.9 mm. The battery column is 1.0 deck + 1.2 foam and gap + 6.0 cell + 1.2 bridge = 9.4 mm. Target was 14 mm or less.

Cell: 602535 Li-Po with protection board, 6.0 x 25 x 35 mm, sold as 500 to 600 mAh (unverified, sellers vary), about 12 g (est.). Bay allows 37 mm length for the protection board and leaves 3.2 mm of spare height, so an 8 mm 802535 would also fit. Unknowns: connector polarity, where the JST socket sits on the board, and lead length. The lead must reach about 70 mm from the cell to the USB end unless the socket is nearer; plan to extend or re-terminate. No power figure exists yet, so the capacity is a class choice, not a runtime promise.

Board mount, no jack screws, no preload:
- The board drops into the strip. Its two long edges rest on ledges printed into the strip walls (ledge top Z 19.2, reaching 0.75 mm under each PCB edge, corbelled at 45 degrees). This assumes a 0.75 mm component-free margin on the rear long edges, which is unverified.
- The glass sits in the strip with 0.3 mm side clearance. The USB shell locates the board endwise in the wall opening; a fence at X 64.2 stops the other end.
- The deck plate (28.6 x 102 x 1.0) lays over it. Its window overlaps the glass border by 1.0 mm. Nominal stack leaves 0.1 mm of float, so the board is not clamped or bowed. Button presses push the board down onto the ledges, which run right beside the switches.
- Fasteners: four M2 x 6 self-tapping screws into printed bosses at the two divider junctions on each side of the strip (X 27.25 and 78.75). The deck's USB end and battery end have tongues into wall slots. Total fastener count for the whole product: 4. No heat-set inserts.

Buttons without loose plungers: two flexure paddles printed as part of the deck, each 8.0 x 11.9 mm, hinged on a 0.6 mm web toward the centreline, with a 2.5 mm pip that stops 0.2 mm above the switch. Lever about 8 mm. Estimated added force 0.7 N at 0.4 mm travel and 0.6 percent hinge strain (est., simple cantilever, E = 2000 MPa). The deck is plain PETG because filled material is poor at flexing.

Reset: a 4.6 x 4 mm window through each strip wall at X 11.2 to 15.8, Z 16 to 20, opening into the first dice cell. With the lid off and that cell empty, a fingertip or pen reaches the side switch. Which long edge the switch is on is unverified, so both walls get a window. Reset is not reachable with the lid shut; USB-C is.

The space under the board (26.6 x 62 x 14.6 mm) is left open for wiring. It is dead volume, the price of keeping the screen up at the lid plane and the battery beside the board.

## 5. Mass, material and printing

### Printed mass (estimate)

Method: every wall is 2.0 mm or thinner, so I treat all of it as solid plastic and sum wall area x thickness. Density 1.27 g/cm3 for PETG and 1.30 for PETG-CF (est.).

| Part | Volume build-up | cm3 | g |
|---|---|---:|---:|
| Body floor | 145 x 90 x 1.2 | 15.7 | |
| Long walls | section 51.6 mm2 x 145 x 2 | 15.0 | |
| Cheeks, USB wall and hood | 1.0 + 5.2 | 6.2 | |
| Far end wall | 49 mm2 x 80 | 3.9 | |
| Strip walls and ledges | 2 x 102 x 25.5 x 1.0, plus 0.3 | 5.5 | |
| Cross wall, battery bridge, fence | 2.1 + 1.2 + 0.2 | 3.5 | |
| Six dice dividers, mini divider | 6 x 0.70 + 0.9 | 5.1 | |
| Bosses, rebate riser | 0.6 + 0.2 | 0.8 | |
| Body subtotal | | 55.7 | 70.7 |
| Body with 8 percent for fillets, seams, over-extrusion | | | 76 |
| Lid plate | 142.75 x 90 x 2.0 | 25.7 | |
| Skirts, hooks, end wall | 6.3 + 0.6 + 2.0 | 8.9 | |
| Lid subtotal | | 34.6 | 45.0 |
| Lid with 5 percent | | | 47 |
| Deck | 28.6 x 102 x 1.0 less window | 2.0 | 3 |
| Printed total | | | 126 |

Printed mass about 126 g, with my uncertainty at plus or minus 15 percent (107 to 145 g). That meets the 150 g target and misses the 110 g stretch. v1 was about 300 g. The lid plate alone is 33 g; dropping it to 1.6 mm saves 6.5 g and halves its bending stiffness, which I do not recommend.

Fitted mass without dice or mini, all estimates: 126 printed + 12 cell + about 10 board (unknown, not weighed) + 3 liner and foam + 1 screws = about 152 g.

### Material

- Lid: PETG-CF. Needs a hardened nozzle. If the printer cannot run it, the fallback is plain PETG with two 2 mm carbon rods laid in grooves across the inside face under the liner, which is less proven.
- Body and deck: plain PETG.
- Not PLA anywhere. ASA would be better in heat but warps on an open 180 mm printer; it is an option only with an enclosure.

### Printing

- Parts: 3 printed (body, lid, deck).
- Bed: body 145 x 90, lid 142.75 x 90, both fit a 180 mm bed flat.
- Body: floor down. Supports: one patch, 84 x 8 mm and 2.3 mm tall, under the dock rebate. Everything else is 45 degree overhangs or short bridges (longest 26.6 mm for the battery floor, 13 mm over the USB opening).
- Lid: top face down on the plate, skirts up. No supports; the hooks and the tip bevel are 45 degree overhangs.
- Deck: top face down, pips up. No supports.

### Bill of materials

| Item | Qty | Note |
|---|---:|---|
| Body print, PETG | 1 | about 76 g (est.) |
| Lid print, PETG-CF | 1 | about 47 g (est.) |
| Deck print, PETG | 1 | about 3 g (est.) |
| LilyGo T-Display-S3, non-touch | 1 | owned |
| Li-Po 602535 with protection, JST 1.25 mm 2-pin | 1 | capacity and polarity to verify |
| M2 x 6 self-tapping pan-head screws | 4 | |
| Adhesive felt, 1 mm, 133 x 86.4 mm | 1 | lid inside face only |
| Foam pad, 1 mm, 25 x 35 mm | 1 | over the cell |
| Optional foam squares, 3 mm, 24 x 24 mm | 8 | quiets dice in the 5.3 mm headroom |

## 6. Risks, coupons and self-score

### Top five risks

1. Rail fit over 135 mm. Any print warp in the lid channel or the body walls makes the slide bind or rattle, and PETG-CF and PETG shrink differently. The whole concept rests on this fit.
2. Heat. The lid can still bow across its width or the skirts can relax over months. The PETG-CF stiffness and heat figures are unverified for any real filament, and a hot car will defeat any PETG.
3. Board facts are nominal. The ledge mount needs a clear 0.75 mm PCB edge, the glass offset on the PCB is assumed, and the rear component layout, JST position, lead length and reset side are unknown. Any of these can force a strip redesign.
4. Tray compromises. Open end unless docked, 12 mm walls, 280 mm in-play length, and the dock sits on the USB port end so charging during play is awkward. The gravity click is untested.
5. Thin structure and flexures. 1.0 mm dividers, a 1.2 mm floor and 0.6 mm button hinges may crack when dropped or fatigue with use, and the pips must line up with the switches within about 0.5 mm. Close behind: 0.8 mm of air over the mini, and a screen that cannot be seen with the lid shut.

### First three coupons

1. Rail and snap coupon: a 40 mm long slice of the body's far end (both side walls, end wall with the snap tongue) and the matching 40 mm of lid, printed in the real materials at 0.20, 0.25 and 0.30 mm side gaps. Tests slide feel, rattle, snap force and the upside-down hold.
2. Electronics end coupon: the first 30 mm of the screen strip (USB wall with opening, ledges, reset windows, one boss pair) plus a short deck with both paddles. Fit the real board. Tests seating without tilt, 200 presses per button with the board watched for movement, cable fit, reset reach, pip alignment.
3. Lid flatness coupon: the full lid in PETG-CF, checked on a flat surface with feeler gauges after printing, after felt is applied, and after two hours at 60 C. Print a 20 mm slice of the hood with it to check the wedge.

Before any of these, measure the real dice and the mini against the 24.75 mm cells and the 25.8 mm depth.

### Self-score

| Criterion | Score | Reason |
|---|---:|---|
| Thinness | 7 | 30.0 mm meets the target; the mini sets it and the 26 mm stretch needs a different mini |
| Lightness | 7 | about 126 g (est.) meets 150 and misses 110 |
| Lid reliability | 8 | no magnets, four-edge capture, flush does not depend on flatness; unproven until coupon 1 |
| Tray quality | 6 | good size and backstop when docked; low walls, open end when loose |
| Build ease | 7 | 3 prints, 4 screws, no inserts, one support patch; rail tuning and CF filament add effort |
| Looks | 7 | clean flush slab with one seam; plain, and the screen is hidden when closed |
