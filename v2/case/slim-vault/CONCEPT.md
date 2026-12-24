# Slim Vault: Turnkeep v2 case concept

Status: design round 1, 2026-12-24. Paper design only. Nothing here is printed or measured. Every board, die and miniature dimension comes from BRIEF.md and is nominal. Numbers marked (est.) are my estimates. Drawing: `drawing.svg` in this folder, 4 px per mm.

## 1. The idea

A bar the size of a spectacle case, 153 x 66 x 29 mm, held like a TV remote. Two lanes run the full length. The narrow lane holds the seven dice in a single row. The wide lane holds, in line, the screen module at the near end, the battery behind it and the miniature at the far end. The lid is a one-piece pan 16 mm deep that drops over a tall interior lip and is held by four corner magnets that touch bare steel discs. Flipped over, the lid is a felt-lined dice alley that sits against the body's long side, so the body wall acts as a backstop. The case is a thin shell everywhere: 1.2 mm floor, 1.0 to 1.6 mm walls, no solid blocks. It is 45 percent of v1's bounding volume (293 cm3 against 657 cm3) and about 28 percent of v1's printed mass (est.).

Honest limit up front: a true single-file layout (dice, mini and screen all in one line) would be about 261 mm long and cannot print on a 180 mm bed, so this is two lanes, not one. And 29.0 mm is set by the miniature's 25 mm base standing on edge. The 26 mm stretch goal is only reachable if the base comes off the figure (section 12).

### Closed, open, in play

- **Closed.** A plain rounded bar, 153 x 66 x 29.0 mm. The lid covers the whole top, screen included, so the glass is protected in a bag. One seam runs around the body 13 mm above the table with a deliberate 0.4 mm shadow gap. USB-C is reachable at the near end through a window in the lid skirt, so the box charges while closed. A plugged cable also pins the lid on.
- **Open.** The lid lifts straight up 14 mm off the lip. The body shows a 35 mm wide lane (screen deck, battery cover, mini pocket) and a 25 mm wide dice channel. The screen glass sits 0.3 mm below the deck, level with the top of the lip, so it reads from a normal seat with no deep well.
- **In play.** Body in front of the player in portrait, USB end nearest, minus and plus paddles at the bottom of the screen falling under the two thumbs. The lid lies liner-up beside the body, long side touching, as a 150.6 x 63.6 mm dice alley with 13.8 mm walls and the 26 mm body side as a backstop. The mini is on the map. The dice live in the alley or their channel.

## 2. Overall dimensions

| Item | Value (mm) |
|---|---|
| Closed, L x W x H | 153.0 x 66.0 x 29.0 |
| Body alone, to top of magnet bosses | 153.0 x 66.0 x 26.8 |
| Lid alone | 153.0 x 66.0 x 16.0 |
| Seam height above table | 13.0 (0.4 reveal, 13.0 to 13.4) |
| Tray inside | 150.6 x 63.6, walls 13.8 above the liner |
| In-play footprint, body plus tray | 153 x 132.5 |
| Corner radius in plan | 4.0 |

Width adds up: 2.4 (skirt 1.2 + gap 0.2 + lip 1.0) + 35.0 wide lane + 1.2 divider + 25.0 dice lane + 2.4 = 66.0.

Length adds up: 2.4 + 62.5 board bay + 43.0 cell bay + 1.2 cross divider + 41.5 mini pocket + 2.4 = 153.0. The dice lane is the full 148.2 mm inside.

## 3. Z stack-up by zone

All three zones total 29.0 mm. Z is measured from the table.

**Mini zone (sets the thickness)**

| Layer | mm | Z range |
|---|---|---|
| Floor | 1.2 | 0 to 1.2 |
| Miniature on its side, 25 mm base on edge | 25.0 | 1.2 to 26.2 |
| Clearance | 0.6 | 26.2 to 26.8 |
| Lid liner (tray surface, compressible) | 1.0 | 26.8 to 27.8 |
| Lid skin | 1.2 | 27.8 to 29.0 |
| **Total** | **29.0** | |

There is no felt under the mini in Z. Padding is 1 mm EVA on the side walls only. The base edge rests on bare floor.

**Dice zone (4.1 mm of slack, filled with foam)**

| Layer | mm | Z range |
|---|---|---|
| Floor | 1.2 | 0 to 1.2 |
| EVA foam strip | 3.0 | 1.2 to 4.2 |
| Tallest die lying flat (d20, about 20; brief says cavity 20 to 21) | 21.0 | 4.2 to 25.2 |
| Clearance | 1.6 | 25.2 to 26.8 |
| Lid liner | 1.0 | 26.8 to 27.8 |
| Lid skin | 1.2 | 27.8 to 29.0 |
| **Total** | **29.0** | |

**Electronics zone (13.7 mm of empty void under the module)**

| Layer | mm | Z range |
|---|---|---|
| Floor | 1.2 | 0 to 1.2 |
| Void (unused) | 13.7 | 1.2 to 14.9 |
| Module back plate | 0.8 | 14.9 to 15.7 |
| Clearance to rear components | 0.4 | 15.7 to 16.1 |
| Board, rear components to glass face | 9.9 | 16.1 to 26.0 |
| Deck stands proud of glass | 0.3 | 26.0 to 26.3 |
| Clearance | 0.5 | 26.3 to 26.8 |
| Lid liner | 1.0 | 26.8 to 27.8 |
| Lid skin | 1.2 | 27.8 to 29.0 |
| **Total** | **29.0** | |

Module thickness is 14.9 to 26.3 = **11.4 mm**, inside the 14 mm target. The cell (5.0 mm, Z 15.7 to 20.7) sits on the same back plate with 4.6 mm of swell room above it.

**What sets thickness.** The mini's base on edge: 25.0 mm of the 29.0. The other 4.0 mm is floor 1.2, clearance 0.6, liner 1.0, skin 1.2. I do not think an honest design gets below about 28.5 with this mini lying whole. Dice alone would allow 26.0. Electronics alone would allow about 15.

## 4. Walls and floors

| Feature | Thickness (mm) | Note |
|---|---|---|
| Body floor | 1.2 | 6 layers at 0.2 |
| Body lower wall, Z 0 to 13 | 1.6 | 4 perimeters, the part the hand grips |
| Interior lip, Z 13 to 26.3 | 1.0 | 2 perimeters at 0.5; 13.3 mm tall; braced by dividers and four corner bosses |
| Lane divider and cross divider | 1.2 | 24 mm tall |
| Lid skin | 1.2 | Printed face down on the bed |
| Lid skirt | 1.2 | 14.4 mm tall below the skin |
| Deck plate | 1.0 | Button paddles thinned to 0.6 |
| Back plate | 0.8 | |

There is no infill anywhere. Every wall is solid perimeters, which is why the mass estimate is simple.

## 5. Closure

Lift-off lid on an interior locating lip, with magnets on bare faces. No twist, no sleeve.

- **Location.** The lid skirt slides 13 mm down the outside of the body lip. Design gap is 0.2 mm per side (coupon 2 tunes it between 0.15 and 0.30). The lip top has a 0.5 mm lead-in chamfer. The lid cannot slide sideways and cannot rock, because it is guided over 13 mm of depth on all four sides. v1's lid sat on a flat face with 0.4 mm of play.
- **Holding.** Four N42 disc magnets, 6 x 3 mm, one in a boss at each inside corner of the body, top face flush with the boss top at Z 26.8. Four mild steel discs, 8 x 1.0 mm, are bonded to the lid skin in holes punched through the liner, flush with the liner surface. Closed, nickel touches steel directly. Nothing compressible or decorative sits in the magnetic path, and nothing can be added there later without removing the liner.
- **Datum.** The four magnet contacts are the only vertical stops. The skirt edge never touches the body shoulder: there is a designed 0.4 mm reveal. A lid that is 0.2 mm out of flat changes the width of a shadow line, not whether it seats. This is the direct answer to "does not fit flush".
- **Force (est., unverified).** Load when shaken upside down: body 47 g + module 9 g + board about 10 g + cell about 12 g + dice about 30 g + mini about 5 g = about 113 g, so 1.1 N static and 3.3 N at 3 g. A 6 x 3 N42 disc is commonly rated near 1 kg on thick steel; on a 1 mm disc I assume about half, so roughly 4 to 5 N each and 16 to 20 N for four. That is 5 times the 3 g load if the assumption holds. It was never measured in v1 and is not measured here. Coupon 2 measures it with a luggage scale. If it is too strong to open comfortably, drop to 6 x 2.
- **Opening.** Pinch the lid across its 66 mm width; two 20 mm knurled bands on the skirt mark the grip. The USB and reset windows vent the lid so it does not behave as a piston.
- **Orientation.** The USB window is off-centre (the board is offset in its lane), so the lid fits both ways round but only one way leaves USB open. A raised arrow on the skin marks the USB end.

## 6. Tray

The lid is the tray, lined on the inside only.

- Rolling surface 150.6 x 63.6 mm, 1.0 mm self-adhesive microsuede or wool felt. Walls 13.8 mm above the liner, 1.2 mm thick, inside corners filleted 3 mm.
- In play it sits beside the body with long sides touching. The body side is 26.3 mm tall at the lip, so one long side of the alley has a backstop almost twice the wall height. There is no dock, no magnet and no tolerance to hold between the two parts. v1's dock is the mechanism that failed; this design deletes it.
- The steel strike discs sit flush in the four corners of the rolling surface. A die can land on one and clack. No magnets are in the tray, so metal dice are not pulled.
- The USB window (13.5 x 7.5 mm) is a closed hole in one end wall. The smallest die dimension is about 14 mm, so a die cannot pass through it.

Honest verdict: this is a dice alley, not a tray. It is fine for one to three dice rolled along its length. A fistful of seven thrown from height will lose dice over a 13.8 mm wall or off the 64 mm width. A rival wide box will beat this on tray quality. I considered storing a roll-out mat in the void under the module (35 x 105 x 13.7 mm); a rolled 1 mm mat that fits there is only about 100 x 90 mm (est.), smaller than the lid, so I dropped it.

## 7. Why the lid stays flat

1. **Geometry.** The lid is a closed rectangular pan, not a flat L-shaped slab. Second moment of area about the long axis, by parallel-axis arithmetic: skin 66 x 1.2 plus two skirts 1.2 x 14.8, neutral axis 3.08 mm below the top, I = 495 + 1732 = about 2230 mm4. v1's slab was 110 x 3.6: I = 110 x 3.6^3 / 12 = 428 mm4. The v2 lid is about 5 times stiffer in bending with 29 percent of the cross-section (115 mm2 against 396 mm2). The end skirts close the box and resist twist.
2. **Symmetry.** Full rectangle, no notch. v1's L shape had a free inner corner.
3. **Material.** PETG (heat deflection about 70 to 75 C per the research notes, against 55 to 58 C for PLA), or ASA (about 100 C) if the printer is enclosed. No PLA.
4. **No one-sided vinyl.** Nothing is glued to the outside. The inside liner is a woven or felted textile on acrylic adhesive, not PVC, so it has no plasticiser to shrink. It is still one-sided, which I list as a risk.
5. **No load.** The lid carries nothing. The magnets pull at the four corners, directly over the bosses, so they put no bending into the span.
6. **Tolerant seam.** The 0.4 mm reveal hides small errors (section 5).

What I cannot claim: stiffness does not prevent warp, it only resists load. A stiff lid that does bow cannot be pulled flat by the magnets (about 60 N per mm of bow over the span, est., against about 20 N of magnet). So flatness has to be right as printed and stay right. Coupon 3 tests exactly that with a heat soak. If PETG fails the soak, the fallback is ASA or PETG-CF for the lid only. PETG will not survive a closed car in Bangkok sun (cabin surfaces can exceed 70 C); only ASA would.

## 8. Electronics module

A drop-in module, 105.5 x 35 x 11.4 mm, built on the bench and tested before it goes in the case.

- **Parts.** A deck (top, with the glass window, button paddles and battery cover in one piece) and a back plate. The board goes into the deck glass-first, the cell sticks to the back plate with foam tape, and the back plate closes the sandwich.
- **Board position.** T-Display-S3 in portrait, USB end at the case end wall. PCB occupies 2.6 to 63.4 mm from the end; glass 13.5 to 63.4 (this assumes the glass is flush with the far end of the PCB and all 10.9 mm of bare PCB is at the USB end; unverified, measure first). The board is offset to the divider side, leaving a 4.6 to 8 mm strip along the outside wall for screws and the corner boss.
- **Battery.** Beside the board, end to end in the same lane, never under it. Named cell: **503040, 5.0 x 30 x 40 mm, 600 mAh nominal, with protection board and JST 1.25 mm lead** (about 12 g, est.). The bay is 43 x 35 x 9.6 mm, so a 603040 (about 750 mAh) also fits. Connector polarity must be checked against the board before first plug-in. Runtime is unknown because no current was ever measured; at an assumed 50 to 80 mA average, 600 mAh is very roughly 7 to 12 hours. That is an assumption, not a result.
- **Buttons, no loose parts.** Two cantilever paddles are printed as part of the deck: 7 mm wide, 0.6 mm thick (3 layers, printed on the bed), rooted at the glass edge and running 9.5 mm to the USB end, each with a 2.5 mm diameter, 2.2 mm long nub over a switch (0.2 mm rest gap). Arithmetic for PETG at E = 2000 MPa, 8 mm from root to nub, 0.45 mm deflection: I = 7 x 0.6^3 / 12 = 0.126 mm4, F = 3 x 2000 x 0.126 x 0.45 / 8^3 = 0.66 N of paddle stiffness on top of the switch force; strain = 3 x 0.6 x 0.45 / (2 x 64) = 0.63 percent. Both are comfortable (est.). The paddles are marked minus and plus. Closed, they sit 0.5 mm under the liner, so the lid cannot press them.
- **Board support against presses.** v1's board moved when pressed. Here the PCB is clamped between deck stops on its front face at the USB end and back-plate pillars on its rear face directly under each switch, so press force goes PCB to pillar to back plate to deck to body ledges. Where exactly the pillars can land on bare PCB is unknown until the rear of the board is measured.
- **USB-C.** The connector mouth sits in a 9.5 x 3.8 mm window in the lip, flush with the lip's outer face. With the lid on, the plug passes through a 13.5 x 7.5 mm window in the skirt, sized to admit a cable overmould, so the remaining recess is 1.4 mm for any cable. USB centre is at Z 22.4 (est. from brief numbers).
- **Reset.** A 2.0 mm paperclip hole through the lip and the skirt at 12.9 mm from the USB end, with a printed guide tube across the screw strip to the side switch. Reachable with the lid on or off. Which long edge carries the switch is not certain from the notes; the body can be mirrored (wide lane on the other side) so the switch faces the outside wall. If it has to face the divider, the hole goes through the divider and is reached from the empty dice channel.
- **Fasteners: four, total.** Two M2 x 6 thread-forming screws hold the back plate to the deck. Two more hold the deck to bosses in the body on the outside strip; the far end of the deck hooks under a printed lug on the cross divider and the divider side rests on a ledge. No heat-set inserts, no jack screws, no plungers.
- **Not solved here.** There is no hard power switch. The cell bay has room for a small slide switch in the lead, but I have not placed one.

## 9. Mass, material, printing

**Method.** Sum of wall area x thickness for every feature, PETG at 1.27 g/cm3, plus 10 percent for fillets, bosses I undercounted and over-extrusion. No infill exists, so there is no infill assumption.

| Part | Volume arithmetic (mm3) | Mass (g, est.) |
|---|---|---|
| Body | floor 153 x 66 x 1.2 = 12,118; lower wall 431.6 x 1.6 x 11.8 = 8,149; lip 422.8 x 1.0 x 13.3 = 5,623; shoulder 138; lane divider 148.2 x 1.2 x 24 = 4,268; cross divider 1,008; four magnet bosses 1,382; screw bosses and ledges 978. Total 33,664 | 42.8, with allowance **47** |
| Lid | skin 12,118; skirt 433.2 x 1.2 x 14.8 = 7,694. Total 19,812 | 25.2, with allowance **28** |
| Deck and back plate | 6,634 | 8.4, with allowance **9** |
| **Printed total** | | **about 84 g** |

Targets: 150 g, stretch 110 g. This is 84 g (est.), 28 percent of v1's roughly 300 g. A slicer weight will replace this number once CAD exists; I expect it within plus or minus 15 percent.

Carried mass without dice and mini (est.): printed 84 + board about 10 + cell about 12 + magnets 2.5 + steel discs 1.6 + liner about 3 + foam about 1 + screws under 1 = about 115 g. Board and cell masses are not measured.

- **Material.** PETG for all four parts. ASA for the lid if an enclosed printer is available.
- **Orientation.** Body: floor on the bed, walls up. Lid: skin on the bed, skirt up, so the outside face takes the bed texture. Deck: top face on the bed, so paddles are the first three layers. Back plate: flat.
- **Supports.** None. Magnet bosses have 45 degree undersides. The USB and reset windows are short bridges (13.5 mm at most).
- **Part count.** Four printed parts. Largest is 153 x 66 mm, inside a 180 mm bed with 13 mm to spare each end.

## 10. Bill of materials

| Item | Qty | Note |
|---|---|---|
| PETG filament | about 95 g | 84 g of parts plus brim and waste (est.) |
| LilyGo T-Display-S3, non-touch | 1 | Owned |
| LiPo cell 503040, 600 mAh, with protection and JST 1.25 lead | 1 | Verify polarity |
| N42 disc magnet 6 x 3 mm | 4 | Press fit plus a drop of CA |
| Mild steel disc 8 x 1.0 mm, zinc plated | 4 | Bonded to lid skin |
| Self-adhesive microsuede or felt, 1.0 mm | 151 x 64 mm | Tray liner, four 8 mm holes punched |
| EVA foam 3 mm | 148 x 25 mm | Dice channel floor |
| EVA foam 1 mm | scraps | Mini pocket side walls |
| M2 x 6 thread-forming screw | 4 | The only fasteners |
| Thin foam tape | 1 strip | Holds the cell to the back plate |

Cost is small but not priced here; I did not look up current prices.

## 11. Top five risks

1. **The tray is narrow.** 63.6 mm wide with 13.8 mm walls. It may simply not satisfy "lid becomes rolling tray" for the way Trevor rolls. This is the archetype's weakest point and no coupon fixes it.
2. **Thickness has almost no margin and misses the stretch.** 29.0 against a 30 limit, with 0.6 mm of clearance over a mini whose 25.0 mm depth comes from one measurement file. The mini's bounding box (39 x 33.1) also overlaps one corner magnet boss in plan; I assumed the head end is narrower than the box. If it is not, that boss has to move and the lid loses a symmetric hold point.
3. **Lid flatness is argued, not proven.** PETG creep, a one-sided liner and Bangkok heat are all still in play, and the magnets cannot flatten a bowed lid. A 1.0 mm lip 13 mm tall is also easy to dent when the body is open.
4. **Board unknowns can break the module.** Glass position on the PCB, bare PCB areas for stops and pillars, reset switch side, USB height and paddle feel are all from nominal CAD. v1 needed three repair rounds in this exact area.
5. **Magnets pull out or pull too little.** Press-fit magnets are loaded in the pull-out direction on every opening. Holding force is an estimate built on a half-strength assumption for 1 mm steel. Fallback: side-loaded captive pockets.

Also true: the dice lane length (148.2 mm for an estimated 141 mm of dice and gaps) rests on unmeasured dice, and 13.7 mm under the module is dead volume this layout cannot use.

## 12. First three fit coupons

Measure before printing anything: the seven dice (three dimensions each), the mini lying down, and the board (glass offset, switch heights, reset position, USB height).

1. **Module coupon.** Deck, back plate and a 25 mm slice of the body's USB end with lip window and skirt window. Checks: board seats without tilt; each paddle clicks 50 times with no board movement and no double click; an overmoulded USB-C cable seats fully through both windows; a paperclip finds reset. About 12 g.
2. **Corner coupon.** A 40 x 40 mm corner of body and lid with one magnet, one steel disc and liner, printed at lip gaps of 0.15, 0.20 and 0.30 mm. Checks: slide feel, reveal width, pull-off force on a luggage scale, magnet stays in after 100 pulls. About 8 g for the set of three.
3. **Full lid, heat soaked.** The lid is only 28 g, so print the real thing, apply the liner, measure flatness on glass with feeler gauges, then hold at 60 C for four hours and leave a week in a hot room, and measure again. Pass is under 0.3 mm of bow or twist. Fail means ASA or PETG-CF.

## 13. Self-score and the 26 mm variant

| Criterion | Score / 10 | Why |
|---|---|---|
| Thinness | 7 | 29.0 meets 30 with little margin; 26 needs the base off the mini |
| Lightness | 9 | About 84 g printed against a 110 g stretch |
| Lid reliability | 7 | Good geometry and a tolerant seam, but unproven in heat |
| Tray quality | 4 | An alley with a backstop, not a tray |
| Build ease | 7 | Four parts, four screws, no supports; thin walls need a tuned printer |
| Looks | 7 | Clean bar, hidden screen when closed, visible shadow gap by design |

**26 mm variant (needs Trevor's yes).** If the mini's base is cut off and refitted with a 5 x 1 mm magnet pair, the figure lies in about 15 mm (research estimate) and the dice set the height: floor 1.2 + foam 1.0 + dice 21.0 + clearance 0.6 + liner 1.0 + skin 1.2 = 26.0 mm. Everything else in this design is unchanged; the void under the module shrinks to 10.7 mm and printed mass drops by about 4 g (est.).
