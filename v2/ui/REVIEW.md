# Turnkeep v2 interface concepts: adversarial review

Status: review of design round 1, 2026-12-24. Reviewer read `v2/BRIEF.md`, the four concept folders, the three `screens.svg` sources, `v2/contract/`, the research notes and `firmware/boards/tdisplay-s3/main/button_filter.c`. Nothing was built or simulated; every finding is an argument from the specs, not a measurement.

Thesis: Ledger is the concept to build, but none of the four is safe as drawn. Each has at least one way to change the character without the player meaning to, and the winner needs four grafts from the losers before a task plan is written.

## 1. Method and what applies to all four

How the checks were done:

- Press counts were recounted from each grammar table and timing table. A "press" below is one gesture: one tap, one hold or one chord. Clutch counts a chord as two button-downs, so its figures are restated.
- SVG text was extracted by script from every frame, with frame-local coordinates, and re-measured with the real IBM Plex Sans and Plex Mono files in `firmware/tools/fonts/`. The SVGs themselves are drawn in Arial or system fonts.
- Timings were compared with the v1 filter: 20 ms poll, 100 ms pairing window (`PAIR_MS`), 600 ms long press (`LONG_MS`), 2000 ms sleep chord, 100 ms both-up guard after a chord or a suppressed press.

Findings shared by every concept:

| # | Severity | Finding | Fix |
|---|---|---|---|
| A1 | High | The wake press is consumed and the player is not told. A player who taps blind loses the first input of every entry made after the screen went off: 2 min (Clutch), 3 min (Glance), 5 min (Ledger), 10 min and a reboot (Focus Ring). Turns at a five-player table are often further apart than that. | Keep a dimmed, readable screen for the whole session on battery if the power budget allows (unmeasured). Show a 1 s "awake" cue on wake. Never let the first gesture after wake complete a rest. |
| A2 | Medium | No concept provides the link-window gesture that `TRANSFER-PROTOCOL.md` section 4.1 requires ("cannot happen by a single accidental press"). Three advertise whenever awake or after wake; Clutch says nothing. | Put "pair" on the rest sheet or hold menu as a third entry, or agree with the contract team that a physical accept on the device replaces the window. |
| A3 | Medium | Each spec invents its own rest data (operation lists, a five-operation table, a rule table) and its own prompt timeout (60 s, 30 s, 30 s). The contract fixes one rest procedure driven by `rules` plus per-resource `sr` and `lr`, and a 20 s device prompt only when play state would be discarded. | The winner adopts the contract as written. Rest preview lines are computed by running the contract procedure on a copy of the state. |
| A4 | Medium | The research floor is "nothing under 20 px cap height". All three drawn concepts use 20 px font size, about 14 px cap height, readable at 40 cm and not at 60 cm by the 16 arcminute rule. Glance says so; Ledger and Focus Ring do not. | Accept 20 px font size for hints and labels read in the hand, and state it. Anything read from a seat (HP, AC, pool counts) stays at 28 px or more. |
| A5 | Medium | The "one hold lands on the number" best cases assume releasing inside a 150 to 160 ms window. Human reaction to a changing digit is about 200 ms or more, so a watched release lands one step late. Only the windows of 280 ms and longer are credible. | Count the best case as hold to a five, then correct. See section 3. |
| A6 | Low | No frame shows three-digit HP at 90 px, a worst-case name, or more pools than fit. Plex Mono at 90 px measures 162 px for three glyphs, so it fits, but only by arithmetic. | Draw the worst-case frame for the winner before build. |
| A7 | Low | The example character differs between sheets: DC 13 (Glance, Focus Ring), DC 12 (Ledger), AC 17 and 58 HP (Clutch). The contract's Mara Vale is the 2024 preset; Glance draws "2014". | One fixture for all frames. |

## 2. Findings by concept

### 2.1 Two-Page Glance

SVG check: 10 frames. Every in-frame text is 20 px or larger. Nothing overflows 170 px with Plex metrics; the tightest line is "old pack still safe" at 6 to 164. Frames agree with the spec except the burst note, drawn at baseline 272 where the layout table says 267.

| # | Severity | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| G1 | High | Holding from idle is "visible and harmless"; a rest cannot fire by accident. | Fails. The grammar is tap, then hold. If the first tap is lost, the hold is a rest. The tap is lost when the screen was off (A1), when the tap ran past 400 ms (spec risk 1), when the 4 s burst window closed while the player waited for the number, or when it landed on the rest summary or a transfer screen. A fives hold for 20 lasts 1650 ms by the spec's own formula; the rest completes at 1500 ms. A player counting jumps without looking finishes a short rest, or with the plus button a long rest that refills HP and every slot. | Rest completion opens a confirm that times out to cancel (R keeps, silence discards), not apply-then-undo. Ignore holds for 1 s after wake. Or move rest off the single button (this is Ledger's answer). |
| G2 | High | A 10 s undo makes the rest reversible. | Holds for 10 s only. With no input the rest is kept, and there is no history afterwards. On the summary, R means OK, so a confused player who presses plus again makes the accident permanent. A deliberate rest followed within 10 s by a minus tap for new damage undoes the whole rest. | Persistent undo log (Ledger). Summary accepts only a hold, not a tap. |
| G3 | Medium | "A sloppy chord can never corrupt a number." | Fails at boundaries. A failed chord is tap L then tap R. On page B with a pool at 0, L is a no-op and R restores one: net +1. At max the net is -1. On the dying screen it marks one fail and one pass. On page A the net is 0 but it opens a burst, which changes what a hold means. Page B has no undo window. | Adopt Clutch's rule: a second button arriving after the pairing window cancels the whole gesture. |
| G4 | Medium | Chord window 80 ms, release-stable 40 ms, tap limit 400 ms. | All three are tighter than the host-tested v1 values (100, 100, 600) with no evidence, and the buttons will be pressed through printed caps. The table's reason "100 ms caps fast tapping" misreads the filter: `RELEASE_MS` gates only chord and suppressed releases, single presses emit at once (lines 90 to 96). | Keep 100 ms pairing. Tune the tap limit in the simulator, starting at 500. |
| G5 | Medium | "At most 5 presses for any N from 5 upward." | Recount: taking the nearer five gives at most 4 (N = 22: tap, hold to 20, tap, tap). The claim is pessimistic. The time claim is the real cost: 400 ms per five, so 40 damage is about 3.7 s and 60 is about 5.5 s of holding, and any hold past 1500 ms is exposed to G1. | Speed the jumps after the fourth (Ledger's fives at 280 ms). |
| G6 | Medium | Dying screen: tap R is a pass, hold R for 600 ms is "healed". | A press of 400 to 600 ms is neither and is undefined. If the heal hold is kept down past 600 ms it is undefined whether the burst's fives start. The flip to the dying screen has no lockout, so a tap that lands just after the burst closes is a failed save. Stable: one L tap returns to dying with a fail. | Ledger's 1.5 s lockout on entering 0 HP. Require release before the heal burst accepts input. |
| G7 | Medium | Page B holds repeat every 400 ms. | A thumb left on L after an uneven chord release spends a slot every 400 ms. The spec tests "no extra tap" on uneven release but not "no hold". | Keep the v1 guard: after any chord, ignore input until both are up for 100 ms. |
| G8 | Low | Name truncated to 9 characters fits the strip. | "MARA VALE" measures 112 px and fits. Nine wide capitals measure 144 px from x 8, which runs through the Bluetooth dot (x 124) and the battery (x 134). | Budget by pixels (about 110), not characters. |
| G9 | Low | A transfer takes over the screen as soon as it starts. | A phone in range can interrupt play; hold L for 600 ms, which the player may be doing to enter damage, stops the transfer. | Focus Ring's ask-first prompt, shown only at idle. |
| G10 | Holds | HP stays the hero during a change, with the delta at 28 px beside it. | Best glance behaviour of the four: the number a neighbour reads is always current HP. The two-line hint band names tap and hold in every state. | Graft into the winner. |

Against Trevor's ask: key stats yes (HP, AC, one stat; AC hidden on page B and shrunk to 20 px at 0 HP). Minus and plus for health yes. Long press for short or long rest: the only concept that does it literally, and G1 is the price. Less clicking: yes, 1 to 4 presses.

### 2.2 Ledger

SVG check: 16 frames. Every in-frame text is 20 px or larger. Nothing overflows with Plex metrics; "-25" at 90 px spans 4 to 166, exactly the 4 px margin. Frames agree with the spec. No frame shows HP of three digits or the 64 px four-glyph case.

| # | Severity | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| L1 | High | `CHORD_JOIN` 400 ms: a second button within 400 ms of the first, while it is still down, makes a chord. | Four times the v1 window. Any overlapped "minus, no, plus" correction becomes a chord. At idle that chord is undo of the last entry, with no age limit and no redo: a rest from an hour ago can be reverted by a fumble. While pending it retargets: "-7 DAMAGE" becomes "-3 SLOT 1" (clamped) and commits by itself 1.2 s later with HP untouched. | Pairing window 100 to 150 ms. Between that and 400 ms the second button cancels the gesture (Clutch). Undo at idle only for entries younger than a set age, or show the entry and require a second chord tap. |
| L2 | High | The retarget cycle is safe because the strip names the target. | The safety depends on the player reading a 20 px word within 1.2 s. A forgotten or failed chord commits a slot spend as 1 damage (spec risk 3). The same chord means undo at idle and "next target" while pending, and the state flips on a timer. The spec calls the race "the safe side"; the player still believes a slot was spent when nothing was. | Hold the commit timer at 2.5 s while the target is not HP. Toast every commit to a non-HP target. Consider Glance's pip page for pools and keep retarget for temp HP only. |
| L3 | Medium | At 0 HP, L hold is "Repeat, clamped to 3 fails". | A 560 ms press records three failed saves, which is death, pending. | No repeat on death-save marks (Focus Ring). |
| L4 | Medium | A death-save success is R then chord tap. | If the chord is missed, +1 commits as a heal: the character stands up at 1 HP and both save rows clear. The spec's own open question 2. | At 0 HP, plus starts on SAVE and the chord moves it to HEAL. Healing at 0 is rarer than rolling a save. |
| L5 | Medium | A second button pressed after repeat has started "freezes the repeat and does nothing else". | Hold to 25, then roll onto R before L is fully up: the first correction tap is swallowed and 24 is committed for 23. | Treat a second button during repeat as a step once the first is released, or show a "release both" cue. |
| L6 | Medium | Take 7 is "1 to 3", heal 5 is "1 to 2". | The 1 needs a release inside 160 ms (A5). Typical is 2 or 3. The 23 case uses a 280 ms window and holds at 3. | Report typical figures (section 3). |
| L7 | Medium | Repeat schedule: `REPEAT_1` is "8 steps". | The table shows nine repeated singles (2 to 10) before the fives. With eight, 25 arrives at 2640 ms, not 2520. The 23 arithmetic depends on which is meant. | Fix the constant comment or the table. |
| L8 | Medium | At full HP a plus starts on TEMP, and temp entry replaces the old value. | A stray plus at full HP with 8 temp HP commits temp = 1. Undo recovers it if noticed. A negative number on TEMP is not defined (replace or subtract). | Temp entry keeps the higher value unless confirmed; define negative as subtract. |
| L9 | Medium | Chord hold 700 ms cancels a pending number. | A rest started within 1.2 s of the last damage entry cancels that damage, and the hold then does nothing more. | Commit, not cancel, if the chord hold continues to 1200 ms. |
| L10 | Low | Name up to 11 characters. | "THORNWALDER" measures 150 px from x 6 and runs under the battery at x 142. | Budget about 125 px. |
| L11 | Low | The hint bar centre reads "undo · rest". | It never says "both" or "hold", so the chord stays undiscoverable; the spec admits a first-run card is needed. At 0 HP the bar still reads "undo · rest" and nothing says minus is a failed save. AC is not drawn on the DOWN frame. | Glance's two-line hint band. |
| L12 | Holds | Rest is chord hold 1200 ms, release, 300 ms arm, then minus or plus on a sheet that lists the changes. | The only rest path in the round that is a real confirm before anything changes, and it survives an uneven release. Eight-entry undo that survives sleep, with coalescing, is the best recovery model. `DOWN_LOCKOUT` is the only answer to the tail-of-count problem. | Keep. |

Against Trevor's ask: key stats yes, with up to six pools on the one screen; HP itself is replaced by the pending number for the length of an entry. Minus and plus for health yes, with hold-repeat from cold. Long press for rest: not on one button; both buttons held, then minus or plus. Less clicking: yes, 1 to 3 presses and no navigation.

### 2.3 Focus Ring

SVG check: 10 frames. Every in-frame text is 20 px or larger; all fit with Plex metrics ("Hit dice to spend" 8 to 161). The SVG uses sans regular 20, sans bold 20, a 72 px digit and a 48 px percent, none of which is in the spec's new-font list, and the spec says both "smallest text is 20 px" and "22 as the working minimum". There is no frame for the transfer request, a focused temp HP, a scrolled row window, or low battery.

| # | Severity | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| F1 | High | Focus returns home after 4000 ms, so every action "starts from the same place". | The commonest slot spend in play is a reaction to damage (Shield, Absorb Elements, Hellish Rebuke): chord, minus, and then the damage arrives inside 4 s. The minus hold lands on the slot row, drains it to 0 and commits at 1500 ms. The only cue is a 2 px outline and a 22 px word in the hint bar. Spec risk 2 names it and sets a 2 percent pass mark without a design answer. | Return focus to HP at the commit (1500 ms), not at 4000 ms. A pool step never auto-repeats. |
| F2 | High | "A failed chord never changes state" (risk 4 pass mark). | Contradicted by the gesture table. A single step fires at 100 ms if still held; the pairing window is also 100 ms; a late second button leaves "steps already shown" pending. Thumbs 110 ms apart therefore leave a stray plus or minus 1 that commits in 1500 ms, on HP or on a pool. | Retract the step when the second button lands within 250 ms (Ledger's retraction), or draw the first step only on release. |
| F3 | High | Death-save marks are "applied and saved at once". | No lockout on entering 0 HP. Hold to 20, pause past 1500 ms, tap the last three: the commit drops HP to 0 and the three taps are three failures, which is DEAD, saved. Each mark is its own undo entry at 2 presses each. | Ledger's 1.5 s lockout, and group marks made within 3 s into one undo entry. |
| F4 | Medium | Rest in 3 presses. | Correct count, but two of them are 1.2 s chord holds with a release between: about 3.5 s of two-thumb work, and the menu closes itself after 4 s. It is the heaviest rest of the four and the furthest from "long press for short or long rest". | Confirm with a tap on a preview sheet (Ledger). |
| F5 | Medium | Transfer request: plus accepts, hold is the same as tap. | The prompt appears at idle, which is when the player's next press is likely to be a plus or minus. A stray plus loads another pack; a different character id resets play state. | Glance's 1000 ms hold to accept and a 500 ms arm delay. |
| F6 | Medium | "CON SAVE DC 11" banner in the status strip at sans bold 22. | Measures 172 px in Plex Sans Bold, wider than the panel before the battery icon (x 136) is counted. "BATTERY 15" reaches x 137 and touches the icon. | Use the hint bar or drop to "CON DC 11". The spec already lists concentration as first to cut. |
| F7 | Medium | Hold timeline: "steps of 1 for 8 steps". | Same slip as Ledger: the table shows nine repeated singles. With eight, 25 arrives at 2900 ms, not 2700. | Fix one or the other. |
| F8 | Medium | Temp HP is 5 presses on the default ring; "any pool reachable in 6 chord taps". | Counts are right. Four chords to reach temp HP breaks the brief's "nothing essential more than one step from the main screen", and each chord is exposed to F2. | Put temp HP second, or use Ledger's retarget for it. |
| F9 | Low | The chord is the whole navigation. | No on-device text mentions it on the main screen; "both: next / hold: menu" exists only in the caption under the frame. | Hint band. |
| F10 | Low | Undo after a split entry. | No coalescing: a count split by the 1500 ms commit becomes two entries and undo reverts only the tail. | Ledger's `COALESCE`. |
| F11 | Holds | Keeps the v1 filter constants (20 ms poll, 100 ms pairing, release guard, late-button suppression). | Smallest change to the host-tested filter of any concept. The three repeat walls (zero, max HP, HP plus temp) make "heal to full" and "cancel" safe single holds. | Graft the walls. |

Against Trevor's ask: key stats yes, three pools visible. Minus and plus for health yes, but only while focus is home. Long press for rest: two both-button holds and a tap between. Less clicking: yes on HP, no on temp HP and higher slot levels. The spec scores its own scope at 5 of 10.

### 2.4 Astra Clutch

No `screens.svg` was delivered. The brief asks for screen frames at 170 x 320; there is one ASCII diagram, so text sizes and overflow cannot be checked against a drawing. From the type table, with Plex metrics: "MAX 58 TEMP 3" at bold 22 is 160 px and fits; "MAX 188 TEMP 12" is 186 px and does not. The spec is 7 KB against 30 KB for the others and has no data section, power table, error table or self-score. Rest rules and the battery threshold are "unknown".

| # | Severity | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| C1 | High | "Release to apply." | There is no pending state and no way to abort. Once a hold passes 400 ms, any release commits at least 1. The count cannot be stepped down; a coarse overshoot (25 for 20) is committed and needs a second entry. Fine counting ticks every 360 ms and "either release applies", so there is no pausing to think. | A 1 s pending window after release with opposite-button step back (Ledger), keeping the two-thumb count. |
| C2 | High | Kit: tap L spends "slot", tap R spends "resource". | One slot pool and one class resource is the v1 data limit the brief lists as a failing. The contract carries slot levels, a pact pool and a resource list; Mara Vale alone has three pools. Kit can spend but not restore. No hit dice, no concentration. | Cannot be patched inside this layout; needs a pool list. |
| C3 | High | Sleep after 120,000 ms: blank the display, consume the wake press. | No dim stage. The screen is dark for most of a session, so "key stats at a glance" fails, and A1 applies to almost every interaction. The manual sleep chord is removed with nothing in its place. | Dim, then off much later. |
| C4 | Medium | Seven press-count rows. | "Add 5 temp HP" is missing. Recount: both tap, hold R (Kit to Temp HP), hold R to 5: 3 gestures, 4 button-downs. Undo is one level only ("retain the undo reducer"), and three single taps are three transactions. | State it. |
| C5 | Medium | Rest: both hold 900 ms, then a tap confirms. | The confirm is a tap on a sheet, which is sound. In the Temp HP state a tap L clears temp HP at once. At low HP, tapping damage by ones runs straight into death-save failures with no lockout. | Lockout on entering 0 HP. |
| C6 | Low | "Alternating hints" in a 30 px band. | Motion at rest in a dim room, and the hint the player needs may be the one not showing. | Two static lines. |
| C7 | Holds | A second press 100 to 400 ms after the first cancels the gesture. | The best chord-failure rule in the round: a fumbled chord does nothing, in every state. Keeps the v1 100 ms pairing window and 20 ms poll. | Graft into the winner. |
| C8 | Holds | 7 and 23 damage in one two-thumb gesture. | Recounted: 5 at 900 ms, 20 at 2400 ms, squeeze adds 1 at once and 1 per 360 ms. About 1.6 s for 7 and 3.4 s for 23, as claimed. The fastest large-number entry of the four, and the hero shows projected HP while counting. | Candidate fine-count gesture for the winner, behind a pending window. |

Against Trevor's ask: key stats yes while lit. Minus and plus for health yes. Long press for rest: both buttons, then tap. Less clicking: the best raw count, bought by removing every safety margin.

## 3. Corrected headline numbers

Presses are gestures (tap, hold or chord = 1; Clutch's hold-plus-squeeze = 2). "Typical" assumes holds are released on a five and corrected by taps (A5). Times are arithmetic from each timing table, to the last press; Ledger and Focus Ring then wait 1.2 s and 1.5 s to commit, Glance saves 4 s later, Clutch commits on release. All figures are from an awake, lit device; add 1 after a wake (A1).

| Task | v1 | Glance claimed / corrected | Ledger claimed / corrected | Focus Ring claimed / corrected | Clutch claimed / corrected |
|---|---|---|---|---|---|
| Take 7 damage | 9 | 4 / 4, about 1.4 s | 1 to 3 / 2 to 3, about 1.5 s | 3 typical / 3, about 1.5 s | 2 / 2, about 1.6 s |
| Take 23 damage | 25 | 4 to 5 / 4, about 2.8 s | 3 to 4 / 3, about 3.3 s | 3 / 3, about 3.4 s | 2 / 2, about 3.4 s |
| Heal 5 | 8 | 2 / 2 | 1 to 2 / 2 | 2 typical / 2 | 1 / 1 (500 ms window, credible) |
| Add 5 temp HP | n/a | 3 / 3 (2 chords deep) | 2 to 3 / 3 (1 to 2 at full HP) | 5 / 5 on the default ring | not stated / 3 |
| Spend a spell slot | 6 | 2 / 2, first row only; later rows 3 to 6 | 2 / 2, first pool only; k-th pool 1 + k | 2 / 2, first stop only; one more per level | 3 button-downs / 2; one pool only exists |
| Short rest | none | 1 / 1, applied without a confirm | 2 / 2, plus dice entry | 3 to 5 / 3 to 5 | 3 button-downs / 2 |
| Long rest | 8 | 1 / 1, applied without a confirm | 2 / 2 | 3 / 3, about 3.5 s | 3 button-downs / 2 |
| Undo a mistake | 4+ | 1 / 1 inside 4 s, then none (re-enter, 2 to 4) | 1 / 1, 8 deep, survives sleep | 1 or 2 / 1 before commit, 2 after | 3 button-downs / 2, one level |
| Worst unintended change found | | Full long rest from a lost first tap (G1) | Old entry undone, or damage sent to a slot pool (L1) | Slots drained by a damage hold (F1); dead in three taps (F3) | Any stray hold commits; no abort (C1) |
| Rest has a confirm before it applies | no | no (preview, then undo for 10 s) | yes | yes | yes |
| Frames drawn, all text 20 px or more, nothing past 170 px | | 10, yes | 16, yes | 10, yes; one specified banner is 172 px (F6) | 0 |

Arithmetic notes. Glance: hold time = 450 + 400 x (jumps - 1); worst case for any N of 5 or more is 4 presses, not 5. Ledger and Focus Ring: both tables show nine repeated singles where the text says eight; the figures above use the tables. Focus Ring's session sum (216 against 66 presses) is reproduced correctly from its own assumed mix. Clutch: 5 at 900 ms, then 5 per 500 ms.

## 4. Ranking

| Rank | Concept | Why |
|---|---|---|
| 1 | Ledger | Fastest safe grammar: a hold from cold always repeats, so there is no state in which a damage hold means something else. Only concept with a rest that asks before it changes anything, an undo that lasts, and a guard at 0 HP. Its faults (L1 to L5) are timing constants and two table cells, all fixable without changing the idea. Its real weakness is that it does not give Trevor a single-button long press for rest. |
| 2 | Two-Page Glance | Closest to Trevor's words and the best screen: HP never leaves the hero, hints are complete, pips are clearer than retargeting. But its core gesture puts the most destructive action (long rest) on the same hold as the most common one (fives), separated only by whether a first tap registered, and it has no lasting undo. That is structural, not a constant. |
| 3 | Focus Ring | Most capable and the smallest filter change, but three separate ways to damage state in ordinary play (F1, F2, F3), the heaviest rest, temp HP four chords away, and the largest scope by its own score. It rebuilds a milder form of the clicking v1 was faulted for. |
| 4 | Astra Clutch | The best single idea in the round (C7, C8) inside an incomplete deliverable: no frames, a one-pool data model that the brief already rejected, a dark screen after two minutes and no pending state. Not buildable as a whole. |

The ranking turns on one decision that is Trevor's. He asked for "long press for short or long rest". A single-button long press cannot also be hold-to-repeat, so either rest is a both-button hold followed by minus for short or plus for long (Ledger, 2 presses, safe), or rest stays on a single-button hold and large damage becomes tap-then-hold with the G1 fixes (Glance, 1 press plus a confirm). If he wants the literal single-button rest, ranks 1 and 2 swap and Glance takes Ledger's undo log, lockout and confirm sheet.

## 5. Best ideas to graft into the winner

1. From Glance: keep HP as the hero during an entry and show the signed pending number at 28 px beside "was 40" (G10). Removes Ledger's main glance loss.
2. From Glance: the two-line hint band that names tap and hold for the current state, including "both" (fixes L11).
3. From Glance: hold for 1000 ms to accept a pushed character, never a tap (fixes the same flaw in Ledger's OFFER state).
4. From Glance: resources as pip rows with "less" and "more" on a second page, reached by chord, as an alternative to the retarget cycle for pools. Retarget stays for temp HP. Removes L2 for casters; test both in the simulator.
5. From Clutch: a second button 100 to 400 ms after the first cancels the gesture and nothing else (C7). Replaces `CHORD_JOIN` 400 ms and fixes L1.
6. From Clutch: squeeze the other button during a hold to add ones (C8), inside Ledger's pending window so it can still be stepped back. Replaces the 160 ms singles phase that A5 says cannot be hit.
7. From Focus Ring: the three repeat walls (stop at zero, at max HP, at HP plus temp) and no repeat on death-save marks (fixes L3).
8. From Focus Ring: keep the v1 filter constants (20 ms poll, 100 ms pairing, 100 ms both-up guard) unless the simulator shows a reason to change them; ask before a transfer starts, only at idle (fixes G9 for whoever wins).
9. From Focus Ring: rest screens that state hit dice as "Roll 2d10+6" from pack data, on Ledger's sheet.
10. Ledger's own keepers, to carry if Glance wins instead: eight-entry undo with coalescing, `DOWN_LOCKOUT`, the rest sheet with a 300 ms arm.

Questions for Trevor:

1. Rest gesture: both buttons held, then minus for short or plus for long (safe, 2 presses), or a single-button long press as you wrote it (1 press, with a confirm added and big damage entered as tap-then-hold)?
2. At 0 HP should plus mean "passed a death save" (heal takes one more press) or "heal" (a save takes one more press)?
3. Pools: on the main screen with a "next target" chord, or as pips on a second page?
4. Should the screen stay dimly lit for a whole session on battery, accepting a larger cell if the bench says so, so that a glance never needs a press?
