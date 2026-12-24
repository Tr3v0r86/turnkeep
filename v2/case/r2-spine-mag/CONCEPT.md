# Turnkeep v2 case, round 2: Spine-Mag (book with a magnetic rolling spine)

Status: design round 2, 2026-12-24. Paper design only. Nothing here is printed, glued, pulled or measured. Board, die and miniature sizes are the nominal values in `v2/BRIEF.md`. Marking used throughout: **(est.)** is my own estimate or arithmetic; **[R]** is a figure taken from the round 2 magnet research, which is itself a numerical model and not a measurement; **unknown** means nobody has the number yet. Every force below is in grams-force or kilograms-force unless newtons are stated (1 kgf = 9.81 N).

Drawing: `drawing.svg` in this folder, 4 px per mm, views A to G. Axes: x across from the spine face (0) to the fore-edge face (104), y from the front, player, USB end (0) to the back (128), z up from the table (0 to 30).

## 1. The idea

Spine-Mag is the Folio book with the hinge pin, the knuckles and the latches deleted and magnets doing all three jobs. It is two 15 mm pans, 104 x 128 mm. The base holds the T-Display-S3, the cell beside it, one miniature and seven dice. The cover is an empty felt-floored pan. Along one long edge, the spine, both pans have a 3 mm wall whose outer rim corner is rounded to a 2 mm radius. Those two rounds roll on each other, so the cover turns over the spine like a book cover, 180 degrees, and lands flat on the table with its spine wall back to back against the base's spine wall at zero gap. Four strong magnet pairs in the spine rim hold it shut, four pairs in the spine walls hold it open as the tray, and because every base spine magnet shows north and every cover spine magnet shows south, the two sets attract each other through the whole swing. Three small printed teeth on the base round drop into notches in the cover round during the middle of the swing so the edge cannot slide. Six more pairs on the fore edge and the two ends pull the rest of the rim down. Nothing is pinned, so the cover also lifts straight off and clicks to the other side of the base, or sits loose anywhere on the table.

### Closed

A plain 104 x 128 x 30 mm slab with one seam at mid-height. The spine shows a 4 mm wide V groove (the two rounds), three 10 mm teeth in it like the raised bands on a book spine, four bare magnet faces low on the base wall and four high on the cover wall. The other three sides show a deliberate 0.4 mm shadow reveal. USB-C is open in the front wall of the base and the reset pinhole is in the fore-edge wall, so both work closed. Screen and buttons are covered.

### Open

A thumbnail in the scallop at the front fore-edge corner peels the cover up from that corner (section 4 explains why the corner, not the middle). The cover swings over the spine and lands flat. Open size 208 x 128 x 15 mm. Both halves are 15.0 tall, so both lie flat with no prop.

### In play

1. **Book.** Tray on the left held by the four spine wall pairs, base on the right, portrait screen at the front right with the two buttons nearest the player. Zero setup: open and it is there.
2. **Other side.** Lift the tray off (easiest at mid-swing, where the hold is lowest by design), turn it end for end and click its spine wall to the base's fore-edge wall. Two pairs by default, four once the board check in section 6 is done.
3. **Loose.** The tray anywhere on the table, passed around, with four 12 mm walls.

The miniature goes to the map. Dice lift straight out: dividers stop at Z 17, so dice stand 4 to 5 mm proud.

## 2. Dimensions and Z stack-up

| Item | Value (mm) |
|---|---|
| Closed | 104.0 x 128.0 x 30.0 |
| Closed, including proud features | 105.6 x 128.0 x 30.0 (cone pips 0.8 on both long walls; the roll teeth stand 0.49 on the spine, inside that) |
| Each pan | 15.0 tall |
| Open as a book | 208.0 x 128.0 x 15.0 |
| Tray floor | 99.0 x 124.0 = 122.8 cm2 |
| Tray wall above felt | 12.0 |
| Bounding volume | 399 cm3, 61 percent of v1 (657 cm3) |
| Largest print on the bed | 104 x 128, fits a 180 mm bed with 26 mm to spare on the long axis |

Tray arithmetic: 104 - 3.0 spine wall - 2.0 fore wall = 99.0. 128 - 2.0 - 2.0 = 124.0. Cover depth 15.0 - 2.0 skin - 1.0 felt = 12.0. The ten buttresses that carry the rim magnets overhang the tray by up to 7.2 mm at the rim and taper at 45 degrees to nothing at Z 26.7 to 24.1 (cover closed), which is 0.3 mm or more above the felt, so the felt floor is the full 99 x 124.

### Base plan

Across x: 3.0 spine wall + 0.3 clearance + 1.2 lip = 4.5. Then column A 39.9, divider 1.2, battery bay 22.0, divider 1.2, board bay 26.6, strip wall 1.0, magnet strip 4.1 to the lip line, then 1.2 lip + 0.3 + 2.0 wall = 3.5. Sum: 4.5 + 39.9 + 1.2 + 22.0 + 1.2 + 26.6 + 1.0 + 4.1 + 3.5 = 104.0.

Along y: 3.5 (wall, clearance, lip) + module zone 64.5 + wall 1.0 + dice row 27.0 + wall 1.0 + dice row 27.5 + 3.5 = 128.0.

| Zone | x range | y range | Size | Holds |
|---|---|---|---|---|
| Miniature bay | 4.5 to 44.4 | 3.5 to 48.0 | 39.9 x 44.5 | Mini on its side, 33.1 across x, 39 along y, 25 tall |
| d6 pocket | 4.5 to 44.4 | 49.0 to 68.0 | 39.9 x 19.0 | d6 (16 mm cube) |
| Battery bay | 45.6 to 67.6 | 3.5 to 68.0 | 22.0 x 64.5 | Screw boss, 20 x 50 cell, power switch |
| Board bay | 68.8 to 95.4 | 3.5 to 68.0 | 26.6 x 64.5 | T-Display-S3, USB end at the front wall |
| Magnet strip | 96.4 to 102.0 | 3.5 to 68.0 | 5.6 x 64.5 below the lip | F1 and F2 buttresses, reset tunnel, rear bezel screw |
| Dice rows | 4.5 to 100.5 | 69 to 96, 97 to 124.5 | six cells 31.33 x 27.0 or 27.5 | d20, d12, d10, d%, d8, d4 |

Row check: 3 x 31.33 + 2 x 1.0 = 96.0 = 100.5 - 4.5.

Buttress intrusions, stated because they are the price of rim magnets: spine buttresses reach x 10.2 (5.7 past the lip line), fore-edge and end buttresses reach 5.6 from the wall face (4.1 past the lip line), each 7.6 wide, at rim height and tapering at 45 degrees below. Effect: the miniature bay is 34.2 clear across x where S1 and S2 stand (mini 33.1, spare 1.1) and 40.4 clear along y past E1 (mini 39, spare 1.4). The end dice cells are 25.6 (spine side) and 27.2 (fore side) clear across x at the buttress, against a 24 mm longest die. E2 straddles a divider and clips a 3.3 x 4.1 corner off two cells.

### Z stack-up, closed (Z 0 at the table, parting plane Z 15.0)

| Layer | Mini zone | Dice zone | Electronics zone |
|---|---:|---:|---:|
| Base floor | 1.2 | 1.2 | 1.2 |
| Contents | mini 25.0 | d20 20.5 | gap 0.5 + rear parts 3.5 + PCB 1.2 + display 5.2 + gap 0.2 + bezel 1.0 = 11.6 |
| Air | 0.8 | 5.3 | 14.2 |
| Tray felt | 1.0 | 1.0 | 1.0 |
| Cover skin | 2.0 | 2.0 | 2.0 |
| Total | 30.0 | 30.0 | 30.0 |

Checks: 1.2 + 25.0 + 0.8 + 1.0 + 2.0 = 30.0. 1.2 + 20.5 + 5.3 + 1.0 + 2.0 = 30.0. 1.2 + 11.6 + 14.2 + 1.0 + 2.0 = 30.0. Module top is at Z 12.8. Board check: 3.5 + 1.2 + 5.2 = 9.9, the brief's glass face to rear components.

Magnet columns (they do not set thickness):

| Layer | Spine rim pair (S) | Fore and end pairs (F, E) |
|---|---|---|
| Base buttress web under the pocket | Z 10.5 to 12.0 (1.5) | Z 11.5 to 13.0 (1.5) |
| Base magnet | Z 12.0 to 15.0 (3.0) | Z 13.0 to 15.0 (2.0) |
| Gap between bare faces | 0 | 0 |
| Cover magnet | Z 15.0 to 18.0 (3.0) | Z 15.0 to 17.0 (2.0) |
| Cover buttress web | Z 18.0 to 19.5 (1.5) | Z 17.0 to 18.5 (1.5) |

Wall magnets: base Z 6 to 12 (centre 9) in the 3.0 spine wall, pocket 2.0 deep from the outside, 1.0 web behind. Cover Z 18 to 24 closed, which is Z 6 to 12 when the cover is rolled over (30 - 24 = 6, 30 - 18 = 12). They meet face to face.

What sets the thickness: the miniature on its 25 mm base, exactly as in round 1. Electronics, dice and magnets all have room to spare. The 14.2 mm of air over the bezel is not a wiring void; it is the tray's depth passing over a 12.8 mm module. I found no honest use for it and no way to remove it while the cover is a 12 mm walled tray over a 25 mm mini. With a detachable mini base the dice set the limit: 1.2 + 20.5 + 0.3 + 1.0 + 2.0 = 25.0. The rolling spine needs two equal pans to land flat, so a 26 mm box means two 13 mm pans and a tray wall of 13 - 3 = 10 mm, under the 12 mm requirement. That trade is Trevor's call and is not claimed here.

### Walls

| Feature | mm |
|---|---|
| Base floor | 1.2 |
| Cover skin | 2.0 |
| Spine walls, both pans | 3.0, outer rim corner r 2.0, flat rim strip 1.0 |
| Other outer walls | 2.0 |
| Locating lip | 1.2 thick, 2.5 tall, 1.0 chamfer lead-in, 45 degree corbel below |
| Dividers | 1.0 (1.2 beside the electronics), top at Z 17.0, stepped down to Z 14.6 for the last 8 mm at each outer wall |
| Bezel | 1.0 |
| Thickest solid | rim buttress, 7.2 x 7.6 x 4.5 block |

## 3. Magnets

### Schedule

All discs, axially magnetised, nickel plated. Grade N42 for the arithmetic; buy N42SH or N35H if a supplier has these sizes (N35 gives about 0.84 of the N42 force [R]). "Faces out" is the pole on the exposed, bare face. Forces are [R] model values times the 0.75 catalogue de-rate the research recommends: 6x3 pair 1190 x 0.75 = 892 gf at contact, 562 gf at 0.5 mm; 6x2 pair 910 x 0.75 = 682 gf at contact, 405 gf at 0.5 mm. All are estimates until coupon 1 puts a scale on them.

| ID | Size | Grade | Qty | Position (x, y, z of the face centre) | Faces out | Mate | Purpose | Force at contact (est.) |
|---|---|---|---:|---|---|---|---|---|
| B-S1 to B-S4 | 6x3 | N42 | 4 | Base spine rim, x 6.4, y 16, 42, 82, 104, face at Z 15 | N | C-S1 to C-S4 | Closure at the spine, hinge hold for the first 31 degrees | 892 gf each, 3.57 kgf |
| C-S1 to C-S4 | 6x3 | N42 | 4 | Cover spine rim, same x and y | S | B-S | same | (pair counted above) |
| B-F1 to B-F4 | 6x2 | N42 | 4 | Base fore rim, x 100.2, y 24, 46, 86, 112, face at Z 15 | S | C-F1 to C-F4 | Closure, pulls the fore edge flat | 682 gf each, 2.73 kgf |
| C-F1 to C-F4 | 6x2 | N42 | 4 | Cover fore rim, same x and y | N | B-F | same | (pair) |
| B-E1 | 6x2 | N42 | 1 | Base front rim, x 35.3, y 3.8 | N | C-E1 | Closure, front edge | 682 gf |
| C-E1 | 6x2 | N42 | 1 | Cover front rim | S | B-E1 | same | (pair) |
| B-E2 | 6x2 | N42 | 1 | Base back rim, x 68.7, y 124.2 | S | C-E2 | Closure, back edge | 682 gf |
| C-E2 | 6x2 | N42 | 1 | Cover back rim | N | B-E2 | same | (pair) |
| B-W1 to B-W4 | 6x2 | N42 | 4 | Base spine wall, face at x 0, y 16, 42, 82, 104, centre Z 9 | N | C-W1 to C-W4 | Tray dock, book position; hinge hold for the last 31 degrees | 682 gf each, 2.73 kgf |
| C-W1 to C-W4 | 6x2 | N42 | 4 | Cover spine wall, face at x 0, same y, centre Z 21 closed | S | B-W, or R1 to R4 | Tray dock, both positions | (pair) |
| R3, R4 | 6x2 | N42 | 2 | Base fore wall, face at x 104, y 86, 112, centre Z 9 | N | C-W2, C-W1 (tray turned end for end) | Tray dock, other side | 682 gf each, 1.36 kgf |
| R1, R2 | 6x2 | N42 | 0 (pockets printed) | Base fore wall, y 24, 46 | N if fitted | C-W4, C-W3 | Brings the other-side dock to 2.73 kgf | fitted only after the board check |

### Totals

| | Count |
|---|---:|
| 6x3 | 8 |
| 6x2 | 22 (24 with R1 and R2) |
| All magnets | 30 (32) |
| Closure pairs | 10: four on the spine, four on the fore edge, one on each end |
| Closure hold, straight pull, all pairs (est.) | 4 x 892 + 6 x 682 = 7,660 gf, about 7.7 kgf or 75 N |
| Dock hold, book position (est.) | 4 x 682 = 2,728 gf |
| Magnet mass | 8 x 0.64 + 22 x 0.42 = 14.4 g (7.5 g per cm3) |

v1 had 16 magnets, five closure pairs, two sizes down to 3 mm and a designed 0.4 mm gap. This has 30, ten closure pairs, nothing under 6 mm and a designed gap of zero.

Cost class: two hobby packs, a 6x3 pack of 120 at about 22 USD and a 6x2 pack of 100 at about 10 USD [R, search extracts], about 32 USD bought and about 4 USD used. Price and availability of an SH grade in these sizes is unknown.

### Polarity logic

One rule: **the base shows north everywhere on its spine side (rim and wall) and on its walls; the base fore rim shows south; E1 follows the spine, E2 follows the fore edge. Each cover magnet is the opposite of its mate.**

- Right way round: ten rim pairs attract.
- Cover turned end for end (spine over fore edge): the map is antisymmetric under that half turn. C-S (south) lands on B-F (south), C-F (north) on B-S (north), C-E1 (south) on B-E2 (south), C-E2 (north) on B-E1 (north). All ten repel. The positions line up because the F set is the mirror of the S set: 128 - {16, 42, 82, 104} = {112, 86, 46, 24}, and E2 x = 104 - 35.3 = 68.7.
- Cover upside down (skin on the base): no pair is within 13 mm, nothing clicks.
- Through the swing: all eight cover spine magnets show south and all eight base spine magnets show north, so every cross pairing (rim to rim, rim to wall, wall to wall) attracts at every angle. There is no repelling zone to push through.
- Other-side dock: the tray is turned end for end, so C-W at y lands on base y' = 128 - y, which is where R1 to R4 are. South on north.
- Same magnets, two jobs: the cover's four wall magnets serve both dock positions. The spine rim set closes the box and is the hinge hold for the first part of the swing; the spine wall set docks the tray and is the hinge hold for the last part. Closure and dock cannot share one set because the mating faces are at 90 degrees. I looked at one diagonal magnet per station in the round and rejected it: it is strongest at mid-swing and gives no bare face contact in either rest position.
- One side effect, stated: in the other-side dock the tray's exposed spine rim magnets (south up) lie about 10 mm from the base's fore rim magnets (south up). Parallel neighbours repel sideways. I estimate this at well under 0.1 kgf in total against a 1.36 kgf dock, but it is not modelled.

### Marking and assembly procedure

1. Keep each size in one stack as delivered. Find north on the end of the stack with a compass or a marked reference magnet. Paint-pen a red dot on the north face of each magnet as it comes off the stack. Never separate two magnets without marking.
2. Every pocket in the base has a printed dimple beside it if red faces out. The dimples follow the one rule above, so the base can be checked at a glance: red dots all along the spine rim, both walls and E1; no dots along the fore rim and E2.
3. Scuff the back and edge of each magnet. Slow epoxy in the pocket, not CA: the pockets are a 0.05 to 0.1 mm slip fit, not a press fit, so nothing is held by creeping plastic.
4. **Rim magnets, base.** Fit all ten, turn the base rim-down onto a flat steel plate covered with one layer of packing tape. The magnets pull themselves to the plate and cure flush with the lands. Cure fully.
5. **Wall magnets, base.** Second session, wall face down on the taped plate. They sit 3 mm from the rim magnets of the same pole and would push them out of wet glue if done together.
6. **The cured base is the polarity master for the cover.** Stand each cover magnet on its mate on the base: it can only sit the right way round. Mark its upper face with a blue dot. Blue goes into the pocket. Glue the cover's rim magnets on the plate the same way, then its wall magnets.
7. Go and no-go before first use: the cover must snap on one way, float and refuse the other way; a marked magnet on a stick must be pulled to every base spine face red-to-blank.

### Retention for years

- Pocket: bore 6.15 (coupon in 0.05 steps), depth magnet + 0.10 for a glue line, four 0.3 x 0.3 glue grooves down the bore, and a 1.5 mm vent through the pocket floor so trapped air and surplus epoxy escape and form a rivet head behind the web. The vent is also the push-out hole for rework.
- Bond area for a 6x3: side 3.14 x 6 x 3 = 56.5 plus back 28.3 = 84.8 mm2. At a deliberately low 3 MPa for epoxy on scuffed nickel and PETG (est.; data sheets quote several times this) that is 254 N against an 8.75 N pull: about 29 times. A 6x2: 37.7 + 28.3 = 66.0 mm2, 198 N against 6.7 N: about 30 times.
- Nothing relies on press fit, so heat creep in the plastic does not loosen anything.
- The face is bare, so the magnet is pulled outward on every opening. That is the honest weak point of a zero-gap design. Unknown: epoxy adhesion to PETG after months at 35 to 60 C. Coupon 1 cycles it 500 times before and after a heat soak.
- Fallback if glue alone fails the coupon: swap the four spine stations to 10 mm countersunk ring magnets on M3 screws. That breaks the fastener budget only if the brief's four-fastener limit is read to cover the whole case; I read it as the board mount.

### The click

Force rises steeply over the last millimetre (6x3: 398 gf at 1.0 mm, 562 at 0.5, 720 at 0.2, 892 at contact [R] x 0.75) and stops dead on nickel against nickel plus the printed land around each magnet. No felt, no skin, no glue in the path. Ten pairs landing within a few milliseconds of each other on a hollow pan should be loud; how loud is unknown until coupon 1. The land takes part of the impact so the plating is not the only thing hitting. Energy per fore-edge pair on closing is roughly 0.2 kgf average over 5 mm, about 0.01 J (est.), small, but chipped nickel rusts [R], so the risk is listed.

## 4. Location, holding and flatness

### Location features and clearances (magnets hold, they never align)

| State | Axis | Located by | Clearance |
|---|---|---|---|
| Closed | Z | Ten buttress lands and the 1.0 mm spine rim strip, all at Z 15.0 | 0 |
| Closed | x | Interior lip inside both long walls (spine lip x 3.3 to 4.5, fore lip x 100.5 to 101.7) | 0.3 per side |
| Closed | y | Interior lip inside both end walls | 0.3 per side |
| Swinging, 31 to 149 degrees | roll and y | Three roll teeth in three notches | 0.25 flank, 0.3 per end |
| Docked | Z | The table | 0 |
| Docked | x | Spine wall flat on spine wall, 3.0 x 13 x 128 mm of plastic | 0 |
| Docked | y and z-rotation | Two cone pips (4.0 base, 0.8 tall, 90 degree cone) on the base wall at y 52 and 72, Z 4, in dimples 4.3 wide and 1.0 deep in the cover wall | 0.15 radial |
| Docked, other side | y | Same dimples on pips at y 56 and 76 on the base fore wall | 0.15 radial |

The lip is cut away at every buttress, and across the whole front of the module (x 44.4 to 100.5) so that nothing stands in front of the buttons (round 1 finding F6). The front end still has 32 mm of lip in front of the mini bay and the back end has it full width.

Datum and reveal: the cover's whole rim is one printed plane at Z 15.0 with its magnets set flush in it. The base rim is at Z 14.6 on the fore edge and both ends, with only the ten lands and the spine strip rising to 15.0. So the seam on three sides is a designed 0.4 mm reveal that reads as a line, and the cover sits on ten small pads and one strip that it can actually reach, instead of 460 mm of rim that it cannot (round 1 finding F1). The spine has no reveal; its seam is hidden in the V groove. Lateral magnet misalignment is at most the 0.3 mm lip clearance, 5 percent of a 6 mm disc.

### The spine: does not slide, does not pinch, re-seats itself

Geometry: base round centred at (x 2, z 13), cover round at (2, 17), both r 2.0, touching at (2, 15) on the inner edge of the rounds, with a 1.0 mm flat strip from x 2 to 3 behind them. Equal circles rolling without slip: the line of centres turns through 90 degrees while the cover turns through 180. The cover's centre ends at (-2, 13), which puts its wall face on x = 0 and its skin on Z 0: back to back and flat, exactly. Rolling arc is 3.14 mm on each part.

| Cover angle | What holds the edge | Estimate |
|---|---|---|
| 0 to about 10 degrees | S pairs, nearly face to face. Magnet centre is 4.4 mm from the contact line, so the gap at the centre is 4.4 x sin(angle): 0.76 mm at 10 degrees | about 480 gf per pair, 1.9 kgf (est., ignores tilt) |
| 10 to 31 degrees | S pairs, opening. Gap at centre 2.3 mm at 31 degrees | about 200 gf per pair at 31 degrees, 0.8 kgf, perhaps half that once tilt is counted (est.) |
| 31 to 149 degrees | Three teeth, each 1.2 tall and 10 long, radial at 45 degrees on the base round, in the cover's notches. Tooth tip is 3.2 mm from the base round's centre and is inside the cover's 2.0 mm round whenever the line of centres is within 29.7 degrees of the tooth: cos(d) = (3.2^2 + 4^2 - 2^2) / (2 x 3.2 x 4) = 0.869 | Positive against roll-slip and against sliding along the spine |
| 90 degrees (mid) | Teeth for location; residual cross attraction of all sixteen spine magnets for hold | **Unknown.** My guess is 5 to 15 percent of contact force, 0.2 to 0.5 kgf total. Cover weighs about 70 g fitted. |
| 149 to 180 degrees | W pairs closing. W centre is 4 mm from the contact line (Z 9 against Z 13), gap 2.1 mm at 149 degrees | about 150 gf per pair, 0.6 kgf, rising to 2.7 kgf (est.) |

- **Does not slide.** The magnets hold above about 0.4 kgf until the teeth are in, the teeth hold through the middle, and the wall magnets take over before the teeth leave. Slip along the spine is blocked by the lips (closed), the tooth ends (swing) and the pips (docked). If the cover is dropped the last few degrees, both rest positions are set by things that do not depend on how it rolled: lands and lips when closed, table and wall when docked.
- **Does not pinch.** The only gap at the spine is the V groove, 4.0 wide and 2.0 deep, the same size at every angle because the surfaces roll and never scissor. No fingertip enters a 4 x 2 mm groove. The tooth tips stand 0.49 mm proud of the wall plane and of the rim plane and are clear of the other round in both rest positions (2.52 mm from its centre against a 2.0 radius). No felt comes within 3 mm of the spine.
- **Re-seats itself.** Closing, the S pairs pull from about 30 degrees and the 1.0 mm lip chamfers catch up to 1 mm of error. Docking, the W pairs pull from about 30 degrees and the cone pips catch up to 1.5 mm. Lip check during the swing: the cover's spine wall inner face (x 3.0) moves outward, away from the spine lip; the fore wall's inner edge rises 2.5 mm past the fore lip while moving inward 100 x (1 - cos 1.43 degrees) = 0.03 mm against 0.3 clearance; the end lips lie in planes square to the roll axis. Nothing in the base is swept: a mini corner at 3.5 mm in and 11.2 mm up from the contact line moves further into the cover's cavity, not toward its wall or felt.
- **Lifts off.** At mid-swing the hold is at its lowest (the unknown above). That is where the cover is meant to be lifted away, and where it will come away if knocked. It is a magnetic hinge, not a captive one.

### Holding force against the shake load

| Case | Loaded mass (est.) | x 3 g | Hold | Margin |
|---|---|---|---|---|
| Base held, box inverted: cover 57 to 61 g printed + 6.8 magnets + 3 felt, about 70, plus dice about 30 and mini about 8 | 108 g | 0.33 kgf | 7.7 kgf | 23 times |
| Cover held, base hangs: base 57 to 61 + bezel 3.6 + magnets 7.6 + cell 12 + board about 10 (not weighed) + switch 1, about 95, plus contents 38 | 133 g | 0.40 kgf | 7.7 kgf | 19 times |
| Same with a 150 g metal dice set | 253 g | 0.76 kgf | 7.7 kgf | 10 times |

Weakest single pair is 682 gf, which is more than the whole 3 g load in the first two cases. Shear (sliding the cover off sideways) is not carried by magnets at all; the lips carry it. Dice and mini masses are guesses.

### Opening it

Ten pairs make 7.7 kgf, so the box is opened by peeling, not by pulling.

- Lifting at the middle of the fore edge treats the cover as a rigid door on the spine: 4 x 682 x 0.963 + 682 x (0.326 + 0.654) + 4 x 892 x 0.043 = 2,627 + 668 + 153 = 3.4 kgf (est.). Too stiff. There is no finger hold there on purpose.
- The thumb scallop is at the front fore-edge corner, 8 mm long, in the base wall under the seam. The cover is a shallow open pan and very soft in twist (0.07 to 0.4 N lifts a corner 0.5 mm, see below), so a corner lift releases pairs one after another. First F1: taking the line through E1 and F2 as the fold, F1 is 18.4 mm from it and the corner 40.6 mm, so 682 x 18.4 / 40.6 = 309 gf. Then F2 and E1 together about the line through S1 and F3: 682 x (32.1 + 27.1) / 71.2 = 567 gf. Then F3 at about 154 gf. Add the twist spring. **Estimated peak 0.6 to 1.0 kgf at the thumb.** This is the least certain number in the design: it assumes the pan twists as freely as the plate formula says.
- Tuning without reprinting, in order: leave E1 out (the peel corner then starts at 309 gf and peaks lower); swap F1 and F2 to N35; go the other way and fit 6x3 in the F pockets if it feels weak (the pockets are printed 3.1 deep with a 1.0 mm printed spacer disc under a 6x2).

### Lid flatness

Material and geometry first, magnets second.

1. **Causes of the v1 warp are absent.** No PLA, nothing bonded to the outside, a plain rectangle, a pan and not a slab, hold-downs on all four edges (v1 had none on the front long edge or the left end).
2. **Material for Bangkok.** PETG as the baseline because it prints on any machine: softening near 70 to 75 C against 55 to 60 C for PLA (research figures, unverified for a spool). ASA if the printer is enclosed: softening near 95 C, and it is the right answer for a cover that may sit in a hot bag. Neither survives a parked car, and nor do N42 magnets, which can start losing strength near 60 C in thin discs [R]. Carbon-filled PETG is not specified: the cover has to twist to peel open and the buttons and teeth want an unfilled plastic.
3. **Geometry.** Section across the 104 mm width: skin 104 x 2.0, walls 13 x 2.0 and 13 x 3.0. Area 273 mm2, centroid 2.79 mm from the outer face, I = 69 + 664 + 915 + 2,122 = 3,770 mm4 (est.). A flat 3.6 mm slab of the same width, v1's lid section, is 404 mm4. The pan is about nine times stiffer in bow, so the same warping moment bows it about one ninth as far.
4. **What the magnets can and cannot pull flat**, taking a rim that stands 0.5 mm off the base somewhere, E = 2,000 MPa (est. for PETG):

| Warp shape | Force to close 0.5 mm (est.) | Magnet pull available at 0.5 mm (est.) | Verdict |
|---|---|---|---|
| Twist: one corner high (the usual way an open pan goes out of flat) | Plate formula P = w E t^3 / (6 (1 + v) a b) = 0.5 x 2000 x 8 / (6 x 1.38 x 104 x 128) = 0.07 N; allow 5 times for the walls and corners: 0.4 N | Nearest pair to each corner: S1 or S4 5.5 N, F1 or F4 4.0 N | Pulled flat with 10 times margin or more |
| Lengthwise bow: middle of both long edges high | 48 E I d / L^3 = 48 x 2000 x 3770 x 0.5 / 128^3 = 86 N | S2, S3, F2, F3: 2 x 5.5 + 2 x 4.0 = 19 N | **Not pulled flat.** The magnets close a bow of about 0.15 mm (need 172.6 N per mm; available at 0.15 mm is about 30.9 x 0.85 = 26 N) and no more |
| Crosswise bow: middle of both ends high | I = 3,249 mm4 over 104: 139 N | E1, E2: 7.9 N | Not pulled flat |

I am not going to claim more than the table shows. A 12 mm walled tray is a stiff beam, and no set of magnets a thumb can open will bend it 0.5 mm; the brief's bow test is met for twist and for bow up to about 0.15 mm, and failed for a 0.5 mm bow. What protects against a real bow is the nine-fold stiffness, the material, and coupon 4 (print the cover, feeler-gauge it, soak it at 60 C, gauge it again) before anything else is built. If a printed cover does bow, the fix is the Folio contingency: two 3 x 0.5 mm pultruded carbon strips bonded inside the long walls at the rim.

Pair spacing along the rim, for the record: spine 16, 26, 40, 22, 24 mm between corner, S1, S2, S3, S4, corner. Fore edge 24, 22, 40, 26, 16. Ends 35.3 and 68.7. The 40 mm gap on the fore edge and the single pair on each end are forced by the keep-outs in section 5 and by the module.

Touching tolerance: ten rigid pads cannot all touch. Because the pan twists at 0.07 to 0.4 N per half millimetre, it conforms in twist and every corner region seats. Along one edge the pads sit on a stiff beam, so a pad that is 0.1 mm low leaves a 0.1 mm gap and that pair works at about 90 percent. The steel-plate glue-up is what keeps the pads in one plane.

## 5. Electronics module

Compact, on the floor, cell beside the board, nothing behind it.

- **Board.** T-Display-S3, portrait, glass up, in the front fore-edge quarter of the base. USB end at the front wall. PCB x 69.35 to 94.85, y 5.0 to 65.8, Z 5.2 to 6.4. With USB at the bottom the buttons are left (minus) and right (plus).
- **Seat.** PCB on printed ledges at Z 5.2 along both long edges, with pads within 4 mm of each button so a press cannot rock the board. Two PCB-edge stops on the front wall either side of the USB opening set the board endwise (round 1 finding S5); a fence at y 66.5 stops the far end. Ledge positions wait for the measured rear component map.
- **Cell.** 602050 (6.0 x 20 x 50, about 550 to 600 mAh, about 12 g, catalogue figures, unverified) in a 22.0 mm bay separated from the board bay by one 1.2 mm rib. Cell at y 10 to 60, top at Z 7.7, on 0.5 mm foam tape. Lead about 40 to 60 mm depending on where the JST socket turns out to be; expect to re-terminate to JST 1.25 and verify polarity before first connection.
- **Hard power switch.** A small through-hole slide switch (8.6 x 4.4 x 4.7 body class) in a cradle at the far end of the battery bay, y 61.5 to 66, wired in the cell's positive lead. Its lever comes up through a slot in the bezel to Z 14.8, below the parting plane. Reachable whenever the cover is open, impossible to knock in a bag (round 1 finding X4).
- **Bezel.** One printed plate, 56.1 x 64.5 x 1.0, over the board bay, battery bay and magnet strip, notched round the F1 and F2 buttresses. Window on the active area. Never bears on the glass (0.2 gap). Two flexure paddles, 11 x 8 x 0.8, hinged at the front wall end, each with a post ending 0.3 mm above its switch. No loose plungers.
- **Fasteners.** Two M2 x 6 thread-forming screws: front of the battery bay (x 56.6, y 6.5) and rear of the magnet strip (x 99.2, y 64.5). The other two corners have tongues in slots. Two fasteners in the whole case. No inserts.
- **USB-C.** 13 x 7 opening in the front wall, centred x 82.1, Z 4.5 to 11.5. Usable closed, open, and in every in-play arrangement.
- **Reset.** 2.2 mm pinhole through the fore wall at y 15.3, Z 4.3, with a printed guide tunnel across the magnet strip to the side switch (about 9 mm of paperclip travel). Works closed. This assumes the switch is on the edge that faces the fore wall; which edge is unknown. If it is the other edge, build the mirrored layout.
- **Module thickness.** 12.8 mm floor to bezel top (target 14).
- **Screen hidden when closed**, as in round 1.

### Magnet keep-outs

| From | To | Distance (surface to surface) | Basis |
|---|---|---|---|
| Any populated magnet | Either short end of the PCB | 16.9 mm or more (F1 to the USB end 16.95, F2 to the far end 17.7, F3 to the far end 18.1, R3 17.2 or more) | The research rule is 15 mm from the antenna end [R, estimate]. **Which end carries the antenna is unknown to me**, so both ends are treated as the antenna end. This is why the fore edge has a 40 mm gap between F2 and F3. |
| R1, R2 (unpopulated) | PCB long edge | 7.2 mm, level with the PCB | Left empty by default. Effect of a 6x2 at 7 mm on whatever inductors are on the board is unknown. Fit only after the bench check in coupon 3. |
| F1, F2 | Display edge, PCB | 2.1 mm sideways from the glass, 6.6 mm above the PCB | LCDs have no magnetic parts [R, weak source]. Effect on rear components unknown; coupon 3. |
| Nearest magnet (E1) | Cell | 9.8 mm | Static fields do not affect lithium cells [R, weak sources]; the cell is sealed under the bezel so no loose steel can reach its tabs. |
| Nearest magnet (E1) | USB-C shell | about 40 mm | Research rule is 8 mm [R, estimate]. |

A hall sensor for lid state is possible next to S or F pairs and is not designed in.

## 6. Mass, printing, parts and build

### Printed mass (estimate)

Method: volume of each feature as drawn, treated as solid (no section is thicker than 7.2 mm and most are 1 to 3 mm), times 1.27 g per cm3 for PETG.

| Part | Feature | cm3 |
|---|---|---:|
| Base | Floor 104 x 128 x 1.2 | 15.97 |
| Base | Walls: spine 128 x 13.8 x 3.0 = 5.30; fore 128 x 13.4 x 2.0 = 3.43; ends 2 x 99 x 13.4 x 2.0 = 5.31 | 14.04 |
| Base | Lip, 3.72 mm2 x 312 mm | 1.16 |
| Base | Ten buttresses (4 x 0.44 + 6 x 0.27) and wall magnet lands | 3.70 |
| Base | Dividers (module 2.32, others 5.43) | 7.76 |
| Base | Ledges, screw bosses, USB surround, reset tunnel, switch cradle (allowance) | 1.80 |
| Base | Teeth and pips | 0.10 |
| Base | Subtotal | 44.53 |
| Cover | Skin 104 x 128 x 2.0 | 26.62 |
| Cover | Walls: spine 128 x 13 x 3.0 = 4.99; fore 3.33; ends 5.15 | 13.47 |
| Cover | Floor cove r 3 | 0.85 |
| Cover | Ten buttresses | 3.50 |
| Cover | Subtotal | 44.44 |
| Bezel | Plate less window, plus posts and tongues | 2.86 |
| All | Total | 91.83 |

91.83 x 1.27 = 116.6 g. With 8 percent for fillets, seams and over-extrusion: 126 g. **Quote 117 to 126 g printed in PETG, 98 to 106 g in ASA (1.07).** Meets 150, misses the 110 stretch in PETG. About 12 g of this is the price of magnets: thicker spine walls 4.4 g, buttresses 9 g, less the hinge and latch material Folio carried.

Fitted, without dice or mini (est.): 126 printed + 14 magnets + 12 cell + about 10 board (not weighed) + 3 felt + 1 switch and screws = about 166 g.

### Printing

| Part | Orientation | Supports | Notes |
|---|---|---|---|
| Base | Floor on the bed | None | Buttresses grow from the wall at 45 degrees. Rim pockets open upward. Wall pockets are 6.15 mm horizontal bores. Teeth are 45 degree fins. Pips are 90 degree cones. USB opening is a 13 mm bridge. |
| Cover | Skin on the bed, rim up | None | Buttresses again 45 degrees. The whole rim, the lands and the rim pockets are the last layers printed, on one plane. Notches and dimples are open cuts. |
| Bezel | Outer face on the bed | None | Paddles print flat. |

Three printed parts. 0.2 mm layers (the 0.4 mm reveal and the 14.6 rim are whole layers), 0.4 mm nozzle. No pause-and-embed: every magnet goes in after printing.

### Bill of materials

| Item | Qty | Note |
|---|---:|---|
| Printed base, cover, bezel | 1 each | PETG, or ASA if enclosed |
| Disc magnet 6x3, N42 (SH if available) | 8 | Spine rim |
| Disc magnet 6x2, N42 (SH if available) | 22 (24) | Fore and end rim, walls |
| Slow epoxy, paint pens in two colours, taped steel plate | | Glue-up kit |
| M2 x 6 thread-forming screw | 2 | Bezel |
| Felt 1 mm with transfer tape | 99 x 124 | Tray floor only |
| Slide switch, through-hole, about 8.6 x 4.4 mm | 1 | Cell lead |
| LiPo 602050 with protection, re-terminated to JST 1.25 | 1 | Polarity to verify |
| Foam tape 0.5 mm | small | Under cell, glass edge |
| T-Display-S3 (owned) | 1 | |

No pin, no inserts, no springs, no covering.

## 7. What changed from round 1, and which findings this fixes

| Round 1 item | What Spine-Mag does |
|---|---|
| Steer: magnets are the closure, more of them, bare faces at zero gap | Ten closure pairs and six dock pairs, all bare nickel on bare nickel, set flush on a steel plate |
| Steer: no slides | None. Nothing in the design depends on a running fit |
| Steer: compact electronics, no wiring void | Folio's floor module kept, cell one rib from the board, switch in the cell bay |
| F1, hinge over-constrains the seam | No hinge parts. Z is set by lands and one spine strip; three sides carry a designed 0.4 reveal |
| F2, fragile knuckles and a pressed pin | Deleted. The spine is two solid 3 mm walls with rounded corners |
| F3, F4, F5, latch bridges, two-thumb release, slotted fore wall | No latches. Fore wall is solid; one thumb at one corner |
| F6, lip in front of the buttons | Lip removed across the module front |
| F7, tray tied to the base and small | Tray detaches, docks either side or sits loose; floor 122.8 cm2 against 109 |
| F9, section drawn wrong way round | Section C puts the mini's 33.1 across the 39.9 bay, as in the plan |
| V4, magnets pulled out of press fits; three of four contacts touch | Epoxied slip-fit pockets with a stated bond margin; a twist-soft cover on a steel-plate datum |
| S5, board not located endwise | Two PCB-edge stops beside the USB opening |
| X3, long cell lead | Cell alongside, lead 40 to 60 mm |
| X4, no hard power switch | Slide switch in the cell lead |
| X5, tight dice cells | Cells 31.3 x 27.0 or 27.5 against 24 |
| Graft 4, reveal as the visible seam | Used on three sides |
| Graft 7, low dividers | Dividers to Z 17, stepped at the walls |

Not fixed: X1 (30.0 mm, set by the mini), X2 (glass offset on the PCB still assumed at 10.9 mm), X6 (screen hidden closed). Not taken: graft 5 (bench-built drop-in module); the bezel still assembles in the case.

## 8. Risks, coupons, scores

### Top five risks

1. **Opening force is a guess.** 0.6 to 1.0 kgf by corner peel on paper, 3.4 kgf if the pan turns out too stiff to peel. The tuning steps in section 4 exist because I do not trust the estimate.
2. **Magnets cannot flatten a real bow.** They fix twist with a wide margin and bow only to about 0.15 mm. If a PETG cover bows 0.5 mm in heat, it will show at the 40 mm gaps and at the ends, and only stiffness, ASA or carbon strips answer it.
3. **Thirty glued magnets with bare faces.** Each is pulled on at every opening. Glue life in heat is unknown, nickel can chip, and one magnet fitted the wrong way round turns a click into a shove. The base-as-master procedure is there to make that hard to do, not impossible. Exposed faces on the tray rim and both long walls will also pick up steel dice, paperclips and grit.
4. **The magnetic hinge is loose in the middle.** Hold at 90 degrees is unknown and probably a few hundred grams. The teeth are 1.2 mm features on a 2 mm radius: a printer that rounds them off leaves friction and magnets only. A cover knocked at mid-swing comes off. Some people will read that as a feature and some as a fault.
5. **Board facts are still nominal.** Antenna end, reset edge, JST position, rear component map and any magnetic sensitivity are all unknown. The keep-outs cost the fore edge a 40 mm gap on the assumption that either end could be the antenna.

Close behind: 1.1 mm spare beside the mini and 0.8 mm over it; neodymium and PETG both dislike a parked car; buttresses in the tray will deflect a rolled die.

### First three coupons

1. **Pull and pocket coupon.** Two 60 mm rim strips, one with a spine buttress and one with a fore buttress, each with its mating strip, bores at 6.05 to 6.25. Glue on the taped plate. Measure with a luggage scale: pull at contact and through 0.2 and 0.5 mm shims, for 6x3 and 6x2. Listen to the click. Pull each pair 500 times, soak at 60 C for two hours, pull 500 more, look for lifted magnets and chipped nickel. This replaces every [R] and (est.) force in this document with a number.
2. **Spine slice.** 45 mm of both spine walls with one S pair, one W pair, one tooth and notch, one pip and dimple, and 30 mm of pan each side, full height. Roll it 200 times. Checks: does it slide, does the tooth carry the middle, hold at 90 degrees on the scale, does it re-seat closed and docked without help, is the V groove safe, do the walls meet at zero gap.
3. **Electronics corner with magnets.** The front fore-edge quarter of the base with the bezel, the real board and cell, F1, F2 and both R1 and R2 fitted. Checks: seat, glass gap, both buttons, USB cable, reset pin reaches the switch, switch fits; then Bluetooth signal strength and charge current with and without the magnets in place, which settles the antenna keep-out and whether R1 and R2 may be populated.

Then, before a full build: print the cover alone, gauge it, heat-soak it, gauge it again, and measure the real peel force on a full rim.

### Self-scores

| Criterion | Score | Why |
|---|---:|---|
| Thinness | 7 | 30.0, on target with no margin; the mini sets it |
| Lightness | 7 | 117 to 126 g printed in PETG (est.); magnets cost about 12 g of plastic and 14 g of metal |
| Lid reliability | 7 | Ten bare pairs on a flush datum, 19 times the shake load, no part that can creep loose; but bow is not correctable and the glue is unproven |
| Tray quality | 7 | 122.8 cm2, four 12 mm walls, zero setup or detached; buttresses at the rim and bare magnets in it |
| Build ease | 5 | Three prints, no supports, two screws; then thirty magnets in four glue sessions with polarity to get right |
| Click satisfaction | 9 | Zero gap, steep force rise, hard stop, ten pairs closing and four more docking; unheard until coupon 1 |
| Looks | 8 | A plain book with a grooved spine, banded with three teeth and dotted with magnet faces; shadow line on the other three sides |
