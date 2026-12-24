# Turnkeep v2 case concept: Folio (hinged book clamshell)

Status: design round 1, 2026-12-24. Paper design only. Nothing here is printed or tested. Board, die and miniature sizes are the nominal values in `v2/BRIEF.md`. Every mass, force and strain figure below is a calculated estimate and is labelled as one. Example character for any screen content: Mara Vale, Elf Eldritch Knight 4, 40 HP, AC 18.

Drawing: `drawing.svg` in this folder (4 px per mm, views A to F).

## 1. The idea

Folio is a small hardback book, 96 x 122 x 30 mm. It is two equal 15 mm pans joined along one long edge by a five-knuckle printed hinge on a 2 mm steel pin. The lower pan (the base) is an egg-crate: a 1.2 mm floor with thin dividers that hold the T-Display-S3, the battery beside it, one miniature lying on its side and seven dice. The upper pan (the cover) has nothing in it except a felt floor, so when the book opens 180 degrees and lies flat it is the rolling tray. Depth is split across the parting plane: the dice and the miniature stand in shallow base pockets and reach up into the empty cover, so neither half needs a thick wall or a deep pocket, and no part of the case is a solid block. Two printed snap latches on the fore-edge hold it shut with plastic on plastic. There are no magnets and no outside covering.

### Closed

A plain rectangular book, 96 wide, 122 long, 30 thick, with a 5 mm hinge barrel down the spine and two small finger lips on the fore-edge. Overall envelope including hinge and lips: 102.8 x 122 x 30.0 mm. The screen and both buttons are inside, under the cover, so nothing can be pressed in a bag. The USB-C port is open on the front short edge of the base, so it charges while closed. The reset pinhole is on the fore-edge of the base.

### Open

Both thumbs lift the two finger lips outward and up; the cover swings over the spine and lands flat on the table beside the base. Both halves are 15 mm tall and the hinge axis is on the parting plane, so both sit flat with no prop. Open footprint 199.1 x 122 mm, 15 mm tall (17.5 at the base lip).

### In play

Spine in the middle. On the right (default build), the base: portrait screen at the front right corner with the two buttons nearest the player, battery under the same bezel, miniature bay and d6 pocket on the left of the base, six dice pockets across the back. On the left, the cover as a felt tray, 92 x 118 mm inside, 12 mm of wall above the felt. The miniature goes to the battle map; dice lift straight out because the pocket dividers are only 15.8 mm tall and the dice stand 4 to 5 mm proud of them. The layout mirrors with no penalty if Trevor wants the tray on the right.

## 2. Dimensions and stack-up

### Overall

| Item | Value (mm) |
|---|---|
| Body, closed | 96.0 x 122.0 x 30.0 |
| Envelope, closed, with hinge barrel (5.3) and finger lips (1.5) | 102.8 x 122.0 x 30.0 |
| Each half | 15.0 tall |
| Open, flat | 199.1 x 122.0 x 15.0 (lip to 17.5) |
| Base interior, lip to lip | 89.0 x 115.0 |
| Tray interior | 92.0 x 118.0, 12.0 clear above felt |
| Largest printed part on the bed | 101.3 x 122 (fits a 180 mm bed) |

Width arithmetic: 3.5 edge + 89.0 interior + 3.5 edge = 96.0. Length: 3.5 + 115.0 + 3.5 = 122.0. Open: 1.5 lip + 96.0 + 5.6 hinge gap + 96.0 = 199.1.

### Base plan (interior coordinates, u across from the spine, v from the front edge)

| Zone | u range | v range | Size | Holds |
|---|---|---|---|---|
| d6 pocket | 0 to 38 | 0 to 21 | 38 x 21 | d6 (16 mm cube) or d4 |
| Miniature bay | 0 to 38 | 22 to 63 | 38 x 41 | Mini on its side, envelope 39 x 33 x 25 |
| Battery bay | 39.2 to 61.2 | 0 to 63 | 22 x 63 | 20 x 50 cell, lead loop, two bezel screw bosses |
| Board bay | 62.4 to 89 | 0 to 63 | 26.6 x 63 | T-Display-S3, USB end at v = 0 |
| Dice row 1 | three pockets | 64 to 89 | 29 x 25 each | d20, d12, d10 |
| Dice row 2 | three pockets | 90 to 115 | 29 x 25 each | d%, d8, d4 |

Across: 38 + 1.2 + 22 + 1.2 + 26.6 = 89.0. Along: 63 + 1 + 25 + 1 + 25 = 115.0. Back rows: 29 + 1 + 29 + 1 + 29 = 89.0. The board sets the 63 (1.5 USB overhang allowance + 60.8 PCB + 0.7 end clearance).

### Z stack-up, closed (Z = 0 at the table, parting plane at Z = 15)

Miniature zone. This zone sets the 30 mm.

| Layer | mm | Z from | Z to |
|---|---|---|---|
| Base floor, bare (no liner under the mini) | 1.2 | 0 | 1.2 |
| Miniature on its side (25 mm base on edge) | 25.0 | 1.2 | 26.2 |
| Clearance | 0.8 | 26.2 | 27.0 |
| Tray felt | 1.0 | 27.0 | 28.0 |
| Cover skin | 2.0 | 28.0 | 30.0 |
| Total | 30.0 | | |

Dice zone.

| Layer | mm | Z from | Z to |
|---|---|---|---|
| Base floor | 1.2 | 0 | 1.2 |
| Pocket felt (optional, for noise) | 1.0 | 1.2 | 2.2 |
| d20 on a face (tallest die) | 20.5 | 2.2 | 22.7 |
| Clearance | 4.3 | 22.7 | 27.0 |
| Tray felt | 1.0 | 27.0 | 28.0 |
| Cover skin | 2.0 | 28.0 | 30.0 |
| Total | 30.0 | | |

Electronics zone.

| Layer | mm | Z from | Z to |
|---|---|---|---|
| Base floor | 1.2 | 0 | 1.2 |
| Clearance under rear components | 0.5 | 1.2 | 1.7 |
| Rear components | 3.5 | 1.7 | 5.2 |
| PCB (rests on printed ledges at Z 5.2) | 1.2 | 5.2 | 6.4 |
| Display to glass face | 5.2 | 6.4 | 11.6 |
| Gap, glass to bezel | 0.2 | 11.6 | 11.8 |
| Bezel plate | 1.0 | 11.8 | 12.8 |
| Module subtotal | 12.8 | 0 | 12.8 |
| Air above the bezel (empty) | 14.2 | 12.8 | 27.0 |
| Tray felt | 1.0 | 27.0 | 28.0 |
| Cover skin | 2.0 | 28.0 | 30.0 |
| Total | 30.0 | | |

Check: 3.5 + 1.2 + 5.2 = 9.9, the brief's glass face to rear components. Battery column: floor 1.2, tape 0.5, cell 6.0, top at Z 7.7, 4.1 mm free under the bezel for the lead.

### What sets the thickness, stated plainly

- The miniature lying on its 25 mm base sets 30.0 mm. There is zero spare: 1.2 + 25.0 + 0.8 + 1.0 + 2.0. If the felt arrives 1.3 mm thick the clearance is 0.5 mm. A taller miniature does not fit.
- Without the miniature the dice set it: 1.2 + 1.0 + 20.5 + 0.3 + 1.0 + 2.0 = 26.0 mm. So this design reaches the 26 mm stretch goal only if the miniature's base detaches and stores flat (two 13 mm halves, same plan). That is an option for Trevor, not a claim for this concept.
- The electronics do not limit anything. The module is 12.8 mm and has 14.2 mm of empty air above it when closed. That air is the cost of a full-footprint tray over a mini-height cavity. I found no honest use for it.

### Walls and floors

| Feature | Thickness (mm) |
|---|---|
| Base floor | 1.2 |
| Cover skin (tray floor) | 2.0 |
| Outer walls, both halves | 2.0 |
| Base rim band (Z 12 to 15, with 45 degree chamfer below) | 3.5 total |
| Locating lip above the rim (front, back and fore-edge) | 1.2 thick, 2.5 tall |
| Pocket dividers | 1.0, up to Z 17 |
| Dividers beside the electronics | 1.2 |
| Bezel | 1.0 |
| Thickest solid section anywhere | 3.5 (rim band) |

## 3. Closure, hinge and tray

### Hinge

- Five knuckles, 20 mm each, 0.4 mm axial gaps, total 101.6 mm, centred on the 122 mm spine. Base has three (both ends and the middle), cover has two.
- Barrel 5.0 mm outside diameter, bore 2.25 mm, steel pin 2.0 x 100 mm. The pin is pressed into the two end knuckles (last 8 mm of bore at 1.9 mm) and runs free in the rest. No glue, no screws.
- Axis on the parting plane (Z 15), 2.8 mm outside the spine wall (2.5 barrel radius + 0.3 clearance). Because the halves are equal, the cover's outer face lands at Z 0 when open. An unequal split (13 and 17) was considered and rejected: it needs knuckle towers on the base and notches in the tray wall.
- No lip on the spine side, because the cover's spine wall swings inward by a fraction as it starts to open. The hinge itself locates that edge.
- Each knuckle sits on a 45 degree gusset from the wall so it prints without support. Bores are teardrop.

### Latch (mechanical, bare plastic)

Two identical snap latches on the fore-edge, centred 32 mm from each end.

- The spring is a leaf cut into the cover's rim: a strip of the fore-edge wall 44 mm long, 5.2 mm tall (Z 15 to 20.2 when closed), thinned to 1.2 mm, fixed at both ends and freed above by a 1.2 mm slot. Its print lines run along its length, which is the strong direction.
- A window 8 x 1.8 mm in the leaf (Z 16.6 to 18.4) drops over a wedge nub on the outside of the base lip (Z 16.7 to 18.3, 8 mm long). The lip is raised to Z 19.5 for 14 mm at each latch. Engagement 0.9 mm. Vertical play 0.1 mm.
- The nub has a ramp on top, so pressing the cover shut bows the leaf out 0.9 mm and it clicks. The underside of the nub is square, so a pull on the cover puts the sill in bearing and the leaf in tension. It does not cam open.
- Release: a 12 mm finger lip at the middle of each leaf, 1.5 mm proud. A thumb pulls it out and up in one motion.
- The leaf is relaxed when latched, so there is no standing load to creep.

Estimates, with method (E taken as 3500 MPa for printed carbon-filled PETG along the lines; this is unverified vendor-class data):

- Peak strain when snapping, fixed-fixed beam, centre load: 12 x deflection x thickness / length squared = 12 x 0.9 x 1.2 / 44 squared = 0.67 percent. Transient only.
- Leaf stiffness: 192 x E x I / L cubed, with I = 5.2 x 1.2 cubed / 12 = 0.749 mm4. That gives 192 x 3500 x 0.749 / 85184 = 5.9 N per mm, so about 5.3 N on each finger lip to release.
- Load when shaken upside down: dice about 32 g plus miniature about 5 g plus the cover about 50 g is roughly 0.85 N at 1 g, about 4 N at 5 g. Sill bending stress at 12 N on one latch is about 16 MPa (sill 8 x 1.6 x 1.2 mm). Margin is comfortable on paper. Not tested.

Fallback if the square nub underside prints badly (it is a 0.9 mm overhang): give it a 45 degree face. It then behaves as a detent that opens at roughly 20 N of straight pull (5.3 N / tan(45 minus 16.7 degrees) per latch, friction 0.3 assumed). That still holds the shake load but is a weaker claim.

### Seam and clearances

| Fit | Clearance (mm) |
|---|---|
| Cover wall to locating lip, per side | 0.3 |
| Cover rim on base rim | 0 (bare plastic, the flush datum) |
| Hinge barrel to spine wall | 0.3 |
| Knuckle to knuckle, axial | 0.4 |
| Pin in free bores | 0.25 on diameter |
| Latch nub to window, vertical | 0.1 |
| Miniature to tray felt | 0.8 |
| Divider top (Z 17) to tray felt (Z 27) | 10.0, less than the smallest die dimension (about 14) |

No felt, glue or tape crosses the seam. Felt lives only on the tray floor and, optionally, in the dice pocket floors.

### Tray

The cover is the tray, with no moving parts. Felt 1.0 mm on the floor only, 92 x 118 mm, stuck with transfer tape and not stretched. A 3 mm cove at the floor edge returns dice. Wall above felt 12.0 mm. The fore-edge wall has the two 1.2 mm latch slots 5.2 mm below the rim; no die passes through them.

## 4. Why the cover stays flat

Stated in order of how much I trust each point.

1. **The causes of the v1 warp are removed.** No PLA. No sheet glued to one outside face. No L-shaped lid with a notch. No edge without a hold-down.
2. **Material.** Carbon-filled PETG: lower print shrink than plain PETG, higher stiffness, and a softening point around 70 to 80 C against about 55 C for PLA (vendor-class figures, unverified for any specific spool). ASA is the alternative if the printer is enclosed. Neither survives a parked-car dashboard indefinitely; PETG-CF will be marginal there.
3. **Geometry.** The cover is a closed rectangular pan, not a slab. Second moment of the 96 mm cross-section (2.0 skin plus two 13 x 2.0 walls): centroid 2.60 mm from the outer face, I = 554 + 2544 = 3098 mm4. A flat 2.0 skin alone is 64 mm4 (48 times less). A flat 3.6 mm slab like v1's is 373 mm4 (8 times less).
4. **Hold-downs at seven points.** Five hinge knuckles on the spine, two latches on the fore-edge. Longest unheld rim: the 96 mm front and back edges, which are registered sideways by the lip. Closed, the two pans form a closed box, which is far stiffer in twist than either pan alone.
5. **Print orientation.** Skin flat on the bed, walls up, uniform 2.0 mm sections, nothing thicker than 3.5 mm anywhere to pull as it cools.

What I will not claim:

- The steel hinge pin does not stiffen the spine in any useful way. A 2 mm pin has a bending stiffness about one twelfth of the plastic wall beside it and it is not bonded. It keeps the knuckles in line and nothing more.
- The latches cannot pull out a lengthwise bow. Flattening a 1 mm bow over 122 mm needs roughly 48 x E x I x 1 / L cubed = 48 x 3500 x 3098 / 1,816,000 = about 290 N. The latches correct twist, which an open pan resists weakly, not bow. So the cover must come off the bed flat and stay flat; coupon 3 checks this before a full print.
- Felt on one face is still a one-sided layer. It is soft, unstretched and on a pan rather than a slab, so I expect no effect, but it is the one asymmetry left.

Contingency if a printed cover bows: two 3 x 0.5 mm pultruded carbon strips epoxied into shallow grooves inside the long walls at the rim. Bonded at the rim, far from the neutral axis, they would add real stiffness and do not creep. Not in the base design, not in the mass figure.

## 5. Electronics module

- **Board.** T-Display-S3, portrait, glass up, in the front fore-edge corner of the base. USB end against the front wall. With USB at the bottom the two buttons are left and right under the screen, as the brief describes.
- **Seat.** The PCB rests on printed ledges at Z 5.2 along both long edges, with ledge pads within 4 mm of each button so a press cannot rock the board (the v1 failure). Rear component positions are unknown, so ledge positions are to be set from the measured board. Side location is the bay walls (0.55 mm per side on the PCB, 0.3 on the glass).
- **Bezel.** One printed plate, 49.8 x 63 x 1.0 mm, covers the board bay and the battery bay. It has a window for the active area, two posts that press the PCB down at the USB-end corners, and a 0.5 mm foam strip at the far glass edge. It never bears on the glass (0.2 mm nominal gap).
- **Buttons.** Two flexure paddles cut into the bezel, 11 x 7 x 0.8 mm, each with a 2.6 mm post ending 0.3 mm above its switch. No loose plungers. Estimated paddle strain at 0.55 mm travel: 3 x 0.55 x 0.8 / (2 x 11 squared) = 0.55 percent.
- **Fasteners.** Two M2 x 6 thread-forming screws into printed bosses at the two ends of the battery bay (the cell sits at v 6.5 to 56.5, the bosses use the 6.5 mm left at each end). The other bezel edge has two tongues that tuck into slots in the fore-edge rim band. Total fasteners in the whole case: two. No inserts, no jack screws.
- **Battery.** Beside the board in its own 22 x 63 x 10.6 mm bay. Named cell: 602050 (6.0 x 20 x 50 mm, about 600 mAh, about 12 g; capacity and mass are typical catalogue figures, unverified). Fallback: 502050, about 500 mAh. Held by foam tape. JST 1.25 lead through a notch in the divider. Polarity to be verified before first connection.
- **USB-C.** Opening 13.0 x 7.0 mm through the front wall of the base, Z 4.5 to 11.5, centred 79.2 mm from the spine face. The receptacle mouth sits about 3.2 mm inside the outer face. Usable closed or open. A cable boot wider than 13 mm will not seat.
- **Reset.** A 2.5 mm pinhole through the fore-edge wall of the base at Z 4.3, 15.3 mm from the front face, lined up on the side switch. Paperclip or stylus tip. This assumes the switch is on the edge facing the outer wall; which edge it is on is unknown. If it is the other edge, build the mirrored layout.
- **Module thickness.** 12.8 mm, floor to bezel top (target 14).
- **Screen hidden when closed.** This is deliberate (protection, no stray presses), but it means stats cannot be read without opening the book.

Unknowns that need the real board on the bench before CAD: active-area offset inside the glass, rear component map, reset switch edge and height, JST position and exit direction, USB boot clearance.

## 6. Mass, material, printing, parts

### Printed mass (estimate)

Method: volume of each feature as drawn, treated as solid (every section is 3.5 mm or thinner, so it prints as solid perimeters), times 1.29 g per cm3 for carbon-filled PETG (typical figure, unverified for a specific spool).

| Part | Feature | cm3 |
|---|---|---|
| Base | Floor 96 x 122 x 1.2 | 14.05 |
| Base | Walls 428 mm run x 13.8 x 2.0 | 11.81 |
| Base | Rim band and lip, 293 mm run x 6.4 mm2, plus latch towers | 1.98 |
| Base | Dividers (1194 + 794 + 2812 + 1580 + 600 mm3) | 6.98 |
| Base | Board ledges, screw bosses, USB surround (allowance) | 1.50 |
| Base | Three knuckles with gussets | 1.80 |
| Base | Subtotal | 38.12 |
| Cover | Skin 96 x 122 x 2.0 | 23.42 |
| Cover | Walls 428 x 13 x 2.0, less latch slots and thinning | 10.93 |
| Cover | Floor cove | 0.81 |
| Cover | Two knuckles with gussets | 1.19 |
| Cover | Subtotal | 36.35 |
| Bezel | Plate less window, plus posts and tongues | 2.40 |
| All | Total | 76.87 |

76.87 x 1.29 = 99 g nominal. Allowing 8 percent for fillets, seams and features not modelled: about 107 g. I would quote **99 to 107 g printed**, against the 150 g target and 110 g stretch. In plain PETG (1.27) it is about the same; in ASA (1.07) about 82 to 89 g.

Not printed (estimates): pin 2.7 g, felt 2.7 g, screws 0.3 g, cell about 12 g, board mass unknown.

### Printing

| Part | Orientation | Supports | Notes |
|---|---|---|---|
| Base | Floor on the bed | None | Lip band chamfered 45 degrees; knuckles gusseted; USB opening is a 13 mm bridge; latch nub has a 0.9 mm overhang (coupon 1) |
| Cover | Skin on the bed, walls up | None | Each latch leaf is a 44 mm bridge over a 1.2 mm slot (coupon 1) |
| Bezel | Outer face on the bed | None | Paddles print flat, the strong direction |

Three printed parts. 0.2 mm layers, 0.4 mm nozzle. Carbon-filled filament needs a hardened nozzle.

### Bill of materials

| Item | Qty | Note |
|---|---|---|
| Printed base, cover, bezel | 1 each | PETG-CF, about 100 g |
| Steel pin 2.0 x 100 mm (stainless or music wire) | 1 | Hinge |
| M2 x 6 thread-forming screw | 2 | Bezel |
| Felt 1 mm, self-adhesive or with transfer tape | about 92 x 118 plus six pocket pieces | Tray and pockets |
| Foam strip 0.5 mm, foam tape 0.5 mm | small | Glass edge, battery |
| LiPo 602050 with JST 1.25 two-pin | 1 | Polarity to be verified |
| T-Display-S3 (owned) | 1 | |

No magnets, no inserts, no covering.

## 7. Risks, coupons, scores

### Top five risks

1. **The tray is small and shallow.** 92 x 118 mm with 12 mm walls. Fine for one to three dice dropped in, poor for a full-set throw; a d20 can hop a 12 mm wall. This is the direct price of the small footprint and the equal halves. A 110 x 136 footprint would give a 106 x 132 tray for roughly 25 g more (estimate).
2. **Latch printability.** A 44 mm bridge, a 1.2 mm slot that must not fuse, a 0.9 mm square overhang, and about 0.7 percent snap strain in a carbon-filled material that is less forgiving than plain PETG. Coupon 1 exists for this. Fallbacks: detent nub, or print the cover in plain PETG.
3. **Zero thickness margin at the miniature.** 0.8 mm clearance against a felt tolerance of about 0.3 mm and an unmeasured print. Any other miniature taller than 25 mm on its side does not fit.
4. **Unmeasured board details.** Reset edge, active-area offset, rear component map and JST exit are all assumed. A wrong guess moves the pinhole, the window or the ledges, or forces the mirrored layout.
5. **Heat and long-term flatness are argued, not proven.** PETG-CF softens around 70 to 80 C. The cover's flatness rests on it printing flat, because the latches cannot correct a bow.

Smaller points: the screen lies flat on the table in play, so it is read at an angle; the USB cable exits toward the player; the screen is hidden when closed; dice have 4 to 10 mm of headroom and will rattle unless a foam pad is added.

### First three fit coupons

1. **Latch coupon.** A 60 mm length of cover wall with one leaf, and the matching 60 mm of base rim with lip, tower and nub, printed with nub engagement at 0.7, 0.9 and 1.1 mm. Checks: bridge quality, slot stays open, click, release feel, straight-pull force on a luggage scale, 200 cycles.
2. **Electronics corner.** The front fore-edge corner of the base (board bay, battery bay, USB opening, reset pinhole, ledges, screw bosses) with the bezel. Checks with the real board: seat flatness, glass to bezel gap, both buttons click independently with no board movement, USB cable seats, pinhole hits the reset switch, cell and lead fit.
3. **Hinge and height slice.** A 45 mm slice across both halves at the spine with three knuckles and a pin, full 30 mm height, felt fitted. Checks: opens 180 degrees and both halves lie flat, rim meets rim with no gap, pin press fit, the real miniature and d20 close under the felt, and the 45 mm of cover skin stays flat off the bed and after a day at 60 C.

### Self-score

| Criterion | Score | Why |
|---|---|---|
| Thinness | 7 | 30.0 mm meets the target with no margin; 26 only with a detachable mini base |
| Lightness | 8 | 99 to 107 g estimated; under the stretch goal on paper, unproven |
| Lid reliability | 7 | Causes of v1 warp removed, seven hold-downs, creep-free latch; flatness still depends on the print |
| Tray quality | 5 | Felt, coved, zero setup, but 92 x 118 x 12 is small |
| Build ease | 7 | Three prints, no supports, two screws, one pin; the latch needs a coupon |
| Looks | 7 | Clean book form with a visible spine barrel; matte carbon surface; no ornament yet |
