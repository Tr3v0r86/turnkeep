# Slab-Mag: slim slab, lift-off pan lid, magnets all round

Status: design round 2, 2026-12-24. Paper design. Nothing is printed, glued, pulled or measured. Board, die and miniature sizes are the nominal values in `v2/BRIEF.md`. Marking: **[S]** a figure taken from the round 2 magnet research (itself web-derived, a lead), **[E]** my own estimate or model, **unknown** where I will not guess.

Drawing: `drawing.svg` in this folder, 4 px per mm, views A to G. Axes used everywhere below and in the drawing: X along the length from the USB end (0) to the far end (128). Y across from the back wall (0) to the front wall (92.6); the front wall is the dock side. Z up from the table (0 to 30).

## 1. The idea and how it is used

Slab-Mag is a 128.0 x 92.6 x 30.0 mm slab split into two equal 15 mm pans. The lower pan is the body: a thin floor, low dividers, the electronics module flat on the floor in the back USB corner, the miniature and seven dice standing proud of the rim. The upper pan is the lid: a plain rectangle with no window, 1.6 mm plate and 13.4 mm skirts. It drops straight down over short locating lip segments and lands on thirteen bare magnet-to-magnet pairs set flush in the rim, one at every corner and at intervals along all four edges. The rim plastic is the height datum; every lid magnet is glued while the lid is closed on its mate, so all thirteen pairs touch at zero gap by construction. To play, the lid is turned like a page over the front edge. It lands liner up beside the body and three more bare pairs in the two front faces click it on as a four-walled rolling tray, located by printed cone collars. Nothing slides, nothing pulls through a covering, and the magnets never do the locating.

### Closed

A flat slab with one seam line at Z 15.0, drawn as a 0.3 mm V reveal. USB-C is open on the USB end below the seam, so it charges closed. Three 1.0 mm cone collars stand on the lid's front face with three matching sockets below them on the body; one V thumb notch sits on the far end. The screen is not visible (decision in section 3).

### Open

Hook a thumb in the V notch at the far end and peel the lid up from that corner. Lid off shows (view B): back USB corner, the bezel with the portrait screen, two flexure buttons at the USB end and the power switch; in front of it the d6 pocket and the miniature bay; on the right a 2 x 3 block of 28 mm dice cells. Dividers stop at Z 17, so dice stand 4 to 5 mm proud and lift out.

### In play

Player at the USB end, screen upright in portrait, minus under the left thumb and plus under the right. The tray is docked on the player's right along the whole 128 mm front wall. USB-C and both buttons stay clear, a cable can stay plugged in, and the tray is beside the screen, not in front of it. Footprint in play 128.0 x 185.2 mm. The miniature goes to the map. Mirror the whole case for a left-handed tray or if the reset switch turns out to be on the other board edge.

## 2. Dimensions and stack-up

| Item | Value (mm) |
|---|---|
| Closed | 128.0 x 92.6 x 30.0, plus three 1.0 collars on the front face |
| Bounding volume | 355.6 cm3, 54 percent of v1 (657 cm3) |
| Footprint | 118.5 cm2 (round 1 Slab 130.5, Folio 125.4) |
| Each half | 15.0 tall |
| In play | 128.0 x 185.2 x 15.0 (lip to 18, dice to 21.7) |
| Tray floor | 124.8 x 89.4 = 111.6 cm2 gross, 111.5 after four 2.3 mm corner feet |
| Tray wall above the liner | 15.0 - 1.6 - 1.0 = 12.4, all four sides |
| Largest print | 128.0 x 92.6, fits a 180 mm bed with 26 mm margin each side |

### Plan chains

- X: 3.3 edge + 63.0 module + 1.2 cross wall + 28.1 cell + 1.0 + 28.1 cell + 3.3 edge = 128.0.
- Y, left block: 3.3 + 22.0 cell bay + 1.2 + 26.6 board bay + 1.2 + 35.0 front strip + 3.3 = 92.6.
- Y, right block: 3.3 + 28.0 + 1.0 + 28.0 + 1.0 + 28.0 + 3.3 = 92.6.
- Front strip X: 3.3 + 21.0 d6 pocket + 1.0 + 41.0 miniature bay = 66.3, the cross wall face.
- Edge budget, each side: lid skirt 1.6 + gap 0.3 + lip 1.4 = 3.3.

| Zone | X range | Y range | Size | Holds |
|---|---|---|---|---|
| Cell bay | 3.3 to 66.3 | 3.3 to 25.3 | 63.0 x 22.0 | 602050 cell at X 12.4 to 62.4 |
| Board bay | 3.3 to 66.3 | 26.5 to 53.1 | 63.0 x 26.6 | T-Display-S3, PCB edge at X 3.1 |
| d6 pocket | 3.3 to 24.3 | 54.3 to 89.3 | 21.0 x 35.0 | d6 or d4; clear rectangle 21.0 x 18.1 between its three stations |
| Miniature bay | 25.3 to 66.3 | 54.3 to 89.3 | 41.0 x 35.0 | 39 x 33.1 x 25 lying; no station intrudes |
| Dice cells, 6 | 67.5 to 124.7 | 3.3 to 89.3 | 28.1 x 28.0 each | any die; d20 plan outline is 24.7 across corners [E] |

### Z stack-up per zone (all add to 30.0)

| Layer | Miniature | Dice | Electronics | Rim |
|---|---:|---:|---:|---:|
| Floor | 1.2 | 1.2 | 1.2 | body wall and floor 15.0 |
| Contents | mini 25.0 | d20 20.5 | 0.5 clearance + rear parts 3.5 + PCB 1.2 + display 5.2 + gap 0.2 + bezel 1.0 = 11.6 | |
| Air | 1.2 | 5.7 | 14.6 open cover space | |
| Liner | 1.0 | 1.0 | 1.0 | lid skirt 13.4 |
| Lid plate | 1.6 | 1.6 | 1.6 | lid plate 1.6 |
| Total | 30.0 | 30.0 | 30.0 | 30.0 |

Checks: 1.2 + 25.0 + 1.2 + 1.0 + 1.6 = 30.0. 1.2 + 20.5 + 5.7 + 1.0 + 1.6 = 30.0. 1.2 + 11.6 + 14.6 + 1.0 + 1.6 = 30.0. 3.5 + 1.2 + 5.2 = 9.9, the brief's glass to rear components. Module top is at Z 12.8, 2.2 below the rim. Rim magnets: body Z 12.0 to 15.0, lid Z 15.0 to 18.0.

What sets 30.0: the miniature's 25 mm base on edge, as in every round 1 concept. I spent the 0.4 mm saved by the thinner plate on air over the miniature (1.2, was 0.8) because the review flagged 0.6 to 1.0 as too little against felt tolerance. With a detached base the d20 sets it: 1.2 + 20.5 + 0.7 + 1.0 + 1.6 = 25.0. The lid must stay 14.6 tall to keep a 12.0 mm tray wall (12.0 + 1.0 + 1.6), so the halves become unequal: body 10.4, lid 14.6. The module top (12.8) then stands 2.4 above the body rim inside the lid, which is harmless, and the dock still works because the dock magnets sit 7.0 from each outer skin. Not drawn; it is an option for Trevor, not a claim.

| Feature | Thickness |
|---|---:|
| Floor | 1.2 |
| Body wall, Z 1.2 to 15 | 1.6 |
| Rim land (45 degree corbel under it, Z 13.3 to 15) | 3.3 wide |
| Locating lip segments | 1.4 thick, 3.0 tall (Z 15 to 18), 1.0 x 45 degree lead-in |
| Dividers | 1.0 dice, 1.2 module and cross wall, tops at Z 17 (Z 11.8 under the bezel) |
| Bezel | 1.0 |
| Lid plate | 1.6 |
| Lid skirt | 1.6, 13.4 tall |
| Station column (9) | 8.0 along the wall, 7.7 deep from the outer face |
| Corner gusset (4) | triangle, 15.45 legs from the outer corner |

## 3. Magnets, location and flatness

### Magnet schedule

One part number: disc 6 x 3 mm, axially magnetised, Ni-Cu-Ni. Grade N42SH if it can be bought in this size (availability and price unknown); otherwise N42, which is the priced part. Contact force per bare magnet-to-magnet pair: 8.8 N (0.9 kgf) [E]. Basis: research table ideal 1190 g x 0.75 de-rate = 893 g; catalogue 0.9 kg to steel [S]; I re-ran a charge model and got 957, 745 and 530 g at 0.2, 0.5 and 1.0 mm gap against the table's 960, 750, 530.

"Pole out" is the pole on the bare face. Body rim faces look up; lid rim faces look down when closed (up in tray position); dock faces look out of the front wall.

| Id | Part | Position (X, Y, Z of bare face) | Pole out | Mate | Purpose | Pair force [E] |
|---|---|---|---|---|---|---:|
| C1 | body rim, back USB corner gusset | 5.0, 5.0, 15 | S | C1' | closure, corner | 8.8 N |
| C2 | body rim, back far corner | 123.0, 5.0, 15 | S | C2' | closure, corner | 8.8 |
| C3 | body rim, front USB corner | 5.0, 87.6, 15 | N | C3' | closure, corner | 8.8 |
| C4 | body rim, front far corner | 123.0, 87.6, 15 | N | C4' | closure, corner | 8.8 |
| B1, B2 | body rim, back wall | 66.9 and 96.1, 3.85, 15 | S | B1', B2' | closure, long edge | 8.8 each |
| F2, F3, F4 | body rim, front wall | 20.3, 71.5, 96.1, 88.75, 15 | N | F2' to F4' | closure, long edge | 8.8 each |
| E2 | body rim, USB end | 3.85, 21.3, 15 | S | E2' | closure, short edge | 8.8 |
| E1 | body rim, USB end | 3.85, 58.3, 15 | N | E1' | closure, short edge | 8.8 |
| R2 | body rim, far end | 124.15, 31.8, 15 | S | R2' | closure, short edge | 8.8 |
| R1 | body rim, far end | 124.15, 60.8, 15 | N | R1' | closure, short edge | 8.8 |
| C1' to R1' (13) | lid rim, same X and Y | Z 15 when closed | opposite of its mate | body rim | closure | counted above |
| D1, D2 | body front wall, socket floor 1.0 inside the face | X 20.3 and 71.5, centre Z 7.0 | N | D1', D2' | tray dock | 8.8 each |
| D3 | body front wall, socket | X 96.1, centre Z 7.0 | S | D3' | tray dock, key | 8.8 |
| D1', D2' | lid front skirt, collar tip 1.0 proud | X 20.3 and 71.5, centre 7.0 from the plate face | S | D1, D2 | tray dock | counted above |
| D3' | lid front skirt, collar | X 96.1 | N | D3 | tray dock, key | counted above |

Totals: body 13 rim + 3 dock = 16; lid 16; **32 magnets, 16 bare pairs**. Mass 32 x 0.64 g = 20.4 g (pi x 3 squared x 3 x 7.5 g/cm3). Rule of thumb for the builder: body front half shows N up, back half shows S up; the lid shows the opposite everywhere.

| Force [E] | Value |
|---|---:|
| Closure, 13 pairs at contact | 13 x 8.8 = 114 N (11.7 kgf) |
| Closure if the true pair force is half my estimate | 57 N |
| Shake load A: lid held, box inverted, loaded lid 94 g (lid 44.2 + 16 magnets 10.2 + liner 3 + dice 32 + mini 5) x 3 g | 2.8 N |
| Shake load B: box held by the lid, body hangs, 130 g (body 55.9 + bezel 3 + magnets 10.2 + board about 10 + cell 12 + switch and screws 2 + dice 32 + mini 5) x 3 g | 3.8 N |
| Margin on load B | 30 times (15 times at half force) |
| Dock, 3 collared pairs | 26 N, plus about 2 to 3 N from the five front rim pairs (below) |
| Tray peel, lifting its far edge | 26.4 x 7.0 / 92.6 = 2.0 N |

Cost class: one 120-pack of 6 x 3 N42 at 22.49 USD [S] covers the build and leaves 88 for coupons. Under 25 USD.

Same magnets in both positions, stated honestly: the page turn leaves each front rim magnet of the lid 7.7 mm beside its body mate at the same height with its magnetisation reversed, so the five front pairs attract side by side. My model gives 0.96 N per pair at 7.7 mm; I de-rate to about 2 to 3 N in total. That path runs through 1.7 mm of plastic, so I do not count it and the dock has its own three bare pairs.

Click: the lip engages 3 mm before contact, then the lid is free. Force rises from about 68 N at 1.0 mm (13 x 5.2) to 114 N at contact, nickel lands on nickel and the rim lands on plastic at the same instant. Expect a sharp clack. It will be loud; that is the point, and the chipping risk is in section 5.

Opening force is the price. A rigid lid lifted at any edge or corner needs half the total: 54 to 60 N by my pivot calculation, which is too much. The lid is not rigid in twist: the open-pan torsion constant is 163 mm4 and the St Venant corner stiffness is 0.11 N/mm, so a corner peels and pairs release in turn. I expect 10 to 25 N at the notch; this is unknown until coupon 2. Tuning ladder if it is too strong, with no reprint: leave F2 and E2 empty (11 pairs, 97 N), then R2 and B2 as well (9 pairs, 79 N). The four corners and F3, B1 are never removed.

### Polarity marking and assembly

1. Stack all 32 magnets in one column. Paint the upper face of each as it comes off the top. Every magnet now has a marked face of the same pole; call it N.
2. Body rim, hard pockets 3.0 deep (15 layers), three 0.15 crush ribs, a 0.4 groove round the wall as a glue key and a 1.5 mm vent hole through the floor: scuff the back and edge of each magnet, wet the pocket with slow epoxy, press home. Front half paint up, back half paint down. Each seats on plastic, flush with the rim.
3. Body dock pockets the same way: D1 and D2 paint out, D3 paint in.
4. Lay one layer of kitchen film over the body rim. Drop a loose magnet on each body magnet. It turns itself the right way round; no polarity decision is made on the lid at all.
5. Butter the lid pockets (3.3 deep, so a 0.3 epoxy bed takes up every height error), close the lid on the rim, weight it, leave 24 hours. Each lid magnet cures touching its mate with the rim seated. Peel the film.
6. Repeat 4 and 5 for the three dock pairs with the lid docked on a flat table.
7. Check: turned end for end the lid must refuse to seat; the tray must not grab back to front.

Retention for years: closing loads push magnets into their pockets. Opening pulls each with at most 8.8 N across about 85 mm2 of keyed epoxy (wall 56.5 + floor 28.3), 0.1 MPa against 2 MPa or more for epoxy on scuffed PETG [E], a margin near 20. No magnet is held by press fit alone, the failure the review named. What I cannot show on paper is the epoxy to nickel bond after years of Bangkok humidity; fallback is countersunk ring magnets with an epoxy rivet through the bore.

### Location features and clearances

| Fit | Nominal (mm) |
|---|---:|
| Lid skirt to lip, per side | 0.3 |
| Lip engagement | 3.0, with 1.0 lead-in |
| Lip run | 10 segments, 213.7 total; none across the bezel front or at any station |
| Lid column to lip segment end | 1.0 |
| Rim, skirt on land | 0, bare plastic, the only Z datum |
| Rim magnet pairs | 0, bare nickel, set by curing in place |
| Seam reveal | 0.3 x 0.3 chamfer on both edges |
| Dock collar in socket, radial | 0.15 (collar 7.0 to 9.0 diameter, socket 7.3 to 9.3, 45 degrees, 1.0 deep) |
| Dock magnet faces | 0, bare, 1.0 inside the body face |

The lip segments set X and Y to within 0.3 mm; the magnets only hold. Wrong assembly: with the lid turned end for end the nine columns land on lip segments, so it cannot seat, and all four corner pairs meet like poles and push it off (35 N). The tray presented back to front finds no partner within 11 mm and does not grab; D3 is reversed so that the nearest wrong neighbours repel.

Keep-outs: no column or gusset enters the miniature bay or the board bay. Dice cell corners lose at most 8.0 x 4.4 (cell behind F3) or 3.5 x 4.4 elsewhere. A d20's plan outline is a hexagon 24.7 across corners and 21.4 across flats [E]; in a 28.1 x 28.0 cell every corner cut stays outside it except the F3 cell, where a d20 must sit 1.1 mm off centre. Put a small die there.

### Lid flatness: force against stiffness

Lid section across the width (92.6 x 1.6 plate, two 13.4 x 1.6 skirts): centroid 2.48 mm from the outer face, I = 2544 mm4. Across the length: 2680 mm4. E taken as 2000 MPa for PETG [E]. A bow of d needs a centre-equivalent force 48 E I d / L cubed; a magnet at fraction r of the span counts as 3r - 4r cubed of a centre load. The lid closes fully only if the contact force beats the spring force at zero gap.

| Bow mode | Stiffness | Needed for 0.5 mm | Magnets supply (equivalent, at contact) | Pulled flat up to |
|---|---:|---:|---:|---:|
| Twist, one corner high | 0.11 N/mm at the corner (St Venant; end walls stiffen it, say up to 30 times) | 0.05 to 1.6 N | 8.8 N, the corner pair alone | well over 0.5 mm |
| Lengthwise bow, 128 span | 116 N/mm | 58 N | 4.64 x 8.8 = 41 N | 0.35 mm |
| Crosswise bow, 92.6 span | 324 N/mm | 162 N | 4.55 x 8.8 = 40 N | 0.12 mm |
| For scale: v1's flat 3.6 slab | 9 N/mm | 4.5 N | the same 41 N | several mm |

So the requirement is met for twist, the mode an open pan is weak in, and only in part for bow: 13 pairs pull 0.35 of a 0.5 mm lengthwise bow out and the remaining 0.15 sits inside the 0.3 reveal. They cannot straighten a crosswise bow of a 13 mm deep pan, and no hand-openable set of magnets could. The same walls that defeat the magnets are what stop the bow forming: this lid is 6 times stiffer in bending than v1's slab, a plain rectangle, with four gusseted corners. Stored closed it is clamped to a divided body by 114 N, so creep in heat runs toward flat, not away from it.

Material and heat: lid and body in PETG (softens near 70 C against 55 to 60 for PLA [S]); ASA only if the printer is enclosed, which is unknown. Liner is loose under eight 0.8 mm nibs with one tape dot, so nothing is bonded across one face. Thin N42 discs can lose strength from about 60 C when open [S]; 6 x 3 is the stubbiest common 6 mm disc and each sits on a mate when closed. A parked car in Bangkok is outside the envelope for the plastic and for N42.

### Screen visible when closed: decided no

- Window in the lid: with the module on the floor the glass is 14.6 mm below the plate, at the bottom of a well. To see it, the module must rise 14 mm, which rebuilds the void behind the board that Trevor ruled out. The stiffness price is small (a 30 mm window cuts I from 2544 to about 2350 mm4, 8 percent); the real prices are a glazed hole in the tray floor and a bonded pane on one face.
- Shortened lid: the module is 63.0 x 49.8 in a corner, so a lid that leaves it uncovered is either L-shaped, v1's failed shape, or stops at the cross wall. That lid is 61.7 mm long, the tray floor falls to 58.5 x 89.4 = 52 cm2 (47 percent), and a lid half as long is 8.9 times stiffer, so the magnets flatten almost nothing.

A full rectangle keeps the tray, the symmetry and the protection. Trevor confirms or overrules.

## 4. Electronics, mass, printing and parts

Module, flat on the floor, 12.8 mm thick, cell beside the board, nothing behind or under either:

- **Board**: portrait, glass up, USB end against the USB wall, PCB at X 3.1 to 63.9, Y 27.05 to 52.55, resting on printed ledges at Z 5.2 beside both switches. Two stops on the wall at X 3.0 either side of the USB opening and a fence at X 64.1 fix it endwise (review S5). It goes in nose first, tilted, because the rim land overhangs the PCB edge by 0.2.
- **Cell**: 602050, 6.0 x 20 x 50, sold as about 600 mAh; expect 550 to 600 [E]. Bay 22.0 x 63.0, cell on 0.5 tape, top at Z 7.7, 4.1 free under the bezel for the lead. Lead run to a socket at the USB end is under 15 mm; the socket position and polarity are unknown and must be found before CAD. Plan to re-terminate to JST 1.25.
- **Hard power switch**: a mini slide switch in the positive cell lead, glued in a cradle under the bezel over the cell, actuator up through a 6.0 x 2.5 slot at X 47 to 53, top at Z 14.3, below the rim. Reachable with the lid off; cannot be knocked in a bag.
- **Bezel**: one print, 62.6 x 49.6 x 1.0, over both bays, notched round three stations. Window sized after the glass offset is measured (review X2; drawn at 10.9 mm). Two flexure paddles 8.0 x 7.0 with pips, no loose plungers. The body wall stands 2.2 above the bezel 3.8 mm in front of the switch centres and there is no lip there; it is a low step, not a hood.
- **Fasteners**: two M2 x 6 thread-forming screws at (64.6, 14.3) and (9.8, 13.5), both in the cell bay margins, plus two tongues into the board bay divider. Two in the whole product.
- **USB-C**: opening 13.0 x 7.0, Y 33.3 to 46.3, Z 4.5 to 11.5, receptacle mouth 1.9 inside the outer face, 3.5 of wall above it. Usable closed and in play.
- **Reset**: a 4.6 mm flexure tab in the board bay divider at X 11.1 to 15.7, pressed with a fingertip from the d6 pocket with the lid off and the d6 lifted. Not reachable closed. Which board edge carries the switch is unknown; if it is the cell side, build the mirror image.
- **Distances, edge to edge**: board far end, assumed to be the antenna end, to the nearest magnet (B1) 20 mm; to F3 34 mm. USB shell to E1 and to E2 11 mm. Cell pouch to B1 1.5 mm, to C1 4.4 mm, to E2 5.6 mm. Unknown: where the antenna really is, whether 32 nickel-plated discs within 20 to 60 mm detune it, and whether the cell tabs (nickel) feel the corner magnet. No source says a static field harms a LiPo [S, weak]. Test BLE range with and without the lid before trusting it.

### Printed mass (estimate)

Method: every section is 3.3 mm or thinner except the columns, so all is taken as solid; PETG 1.27 g/cm3.

| Part | Build-up | cm3 |
|---|---|---:|
| Body floor | 128 x 92.6 x 1.2 | 14.22 |
| Body walls | 434.8 run x 13.8 x 1.6 | 9.60 |
| Rim corbel and lip | 1.445 mm2 x 432 + 4.2 mm2 x 213.7 | 1.52 |
| Station columns | 6 x 0.42 + 3 x 0.47 | 3.93 |
| Corner gussets | 4 x 0.62 | 2.50 |
| Dividers | 1.69 + 1.23 + 0.82 + 0.55 + 1.36 + 1.81 | 7.46 |
| Ledges, bosses, USB surround, tab | allowance | 1.50 |
| Body | 40.73 cm3 = 51.7 g, plus 8 percent | **55.9 g** |
| Lid plate | 128 x 92.6 x 1.6 | 18.96 |
| Lid skirts | 434.8 x 13.4 x 1.6 | 9.32 |
| Lid columns, gussets, collars, nibs | 2.25 + 2.50 + 0.10 | 4.85 |
| Lid | 33.13 cm3 = 42.1 g, plus 5 percent | **44.2 g** |
| Bezel | 62.6 x 49.6 x 1.0 less window, plus pips | **3.0 g** |
| Printed total | | **103 g** (88 to 119 at plus or minus 15 percent) |

Assembled, empty: 103 + magnets 20.4 + cell 12 + board about 10 (never weighed) + liner 3 + switch and screws 2 = about 150 g.

### Printing and parts

| Part | Orientation | Supports |
|---|---|---|
| Body, PETG | floor down | none: rim land and column feet are 45 degree corbels, front columns stand on the floor, USB opening is a 13 mm bridge, dock sockets are 9.3 mm cones in a vertical wall |
| Lid, PETG | plate down, skirts up | none: columns and gussets corbel at 45 degrees, collars are 45 degree cones, rim pockets open upward |
| Bezel, PETG | outer face down | none |

Three printed parts. Bill of materials: 32 discs 6 x 3; slow epoxy; T-Display-S3 (owned); 602050 cell with protection; mini slide switch; 2 screws M2 x 6; 1.0 mm felt 124.4 x 89.0 with chamfered corners; 0.5 mm tape and foam.

## 5. Changes, risks, coupons and scores

### What changed from round 1, and which findings are fixed

- Slide rails, hood and barb are gone (Trevor's steer; removes S1, S2, S6). Closure is lift-off on bare magnets.
- V4 (magnets again): bare at zero gap by curing in place, 13 pairs not 4 or 5, no press-fit-only retention, pull measured on a coupon before any full print.
- F1 (over-constrained seam): one Z datum, the rim; magnets are set to it, not it to them. Graft 4: the seam is a designed reveal.
- S3 and graft 1: dock moved to a long side; USB and buttons stay free.
- Graft 6, X3: module on the floor against the USB wall with the cell alongside; the 14.6 mm void under the board is gone.
- X4: hard power switch. S5: PCB edge stops. S7: screws out of the dice cells. S8: cell capacity stated honestly. S9 and graft 7: 1.6 plate, dividers to Z 17. X1: 1.2 mm air over the miniature. X5: 28 mm cells. Graft 10: loose liner. Graft 12: coupon 2 is cycle, soak, shake.
- Not fixed: S10 (reset needs the lid off), X6 (screen hidden when closed), S4 in part (buttons sit 2.2 below a rim 3.8 mm away).

### Top five risks

1. Opening force. 114 N of closure [E] is strong; the peel force is unknown and release may be sudden enough to jump dice. Mitigation is the population ladder, decided on coupon 2.
2. Bare magnets. Nickel on nickel chips, chipped plating rusts [S], and the epoxy to nickel bond is unproven over years of humidity. Six of the faces are outside the case and will collect steel grit; steel dice will stick to the rim.
3. Bow the magnets cannot fix. More than 0.35 mm lengthwise or 0.12 mm crosswise leaves a visible gap. Flatness still rests on the print and on PETG in heat.
4. Stations pinch the pockets. Dice and miniature are unmeasured; the miniature bay has 0.95 mm per side in Y; the F3 cell is notched.
5. Unmeasured board and radio. Antenna end, socket position, reset edge and glass offset are assumed, and the effect of 32 plated magnets on Bluetooth is unknown.

Also: all force figures rest on one model and a 0.75 de-rate; building needs 32 glue joints and one day of cure.

### First three coupons

Before any of them, measure the dice, the miniature and the board.

1. **Station coupon**: 40 mm of body rim and lid skirt with one column pair and one collared dock pair, at pocket diameters 6.10, 6.20, 6.30. Glue as in the procedure. Measure straight pull with a luggage scale against 0.9 kgf; 200 cycles; 2 hours at 60 C; pull again; inspect plating.
2. **Rim ring coupon**: the full lid and only the top 8 mm of the body (rim, lip, columns, gussets), all 13 pairs. Feeler-gauge the seam; measure peel force at the notch and decide the population; soak assembled at 60 C; shake inverted with a 40 g payload; dock it and roll dice at the wall.
3. **Electronics corner**: board bay, cell bay, USB wall, bezel, switch cradle and reset tab with the real board. Seat without tilt, 200 presses per button, cable in, reset reached, BLE range with the lid ring from coupon 2 on and off.

### Self-score

| Criterion | Score | Reason |
|---|---:|---|
| Thinness | 7 | 30.0 with 1.2 mm of honest air; the miniature sets it |
| Lightness | 8 | 103 g printed [E], under the 110 stretch; magnets add 20 g |
| Lid reliability | 7 | 13 bare pairs, positive location, clamped flat in storage; bow limits stated, bond life unproven |
| Tray quality | 7 | 111.5 cm2, four 12.4 walls, positive dock beside the screen; pilasters at rim height |
| Build ease | 6 | 3 prints, no supports, 2 screws, but 32 magnets and a day of cure |
| Click satisfaction | 9 | 114 N landing on bare nickel all round, and a second click at the dock; may be too strong |
| Looks | 7 | plain slab, one reveal line, six visible magnet faces and three collars on the front |
