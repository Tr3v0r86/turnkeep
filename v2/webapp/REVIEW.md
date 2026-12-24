# Turnkeep v2 web app: adversarial review

Status: design round 1, 2026-12-24. Reviewer pass over `local-first-pwa`, `native-wrapper-cloud`, `astra-box-is-the-bridge` and `v2/contract/`. Nothing was run on a phone, a browser or a board. The only things executed were the contract's hex vectors, which I re-derived with an independent scratch decoder and checksum (results in section 4). Evidence labels: **[research]** is stated in `research_ble.md`; **[unverified]** is not in the research report and not shown by the concept; **[reviewer]** is my own arithmetic or judgement.

Thesis: the three concepts are not three rivals. They are one base (the local-first web app) plus two different answers to the single open question, which is how an iPhone with no helper device reaches the box. Build the base, and let one 30-minute experiment pick the iPhone answer.

## 1. Verdict and ranking

| Rank | Concept | Verdict in one line |
|---|---|---|
| 1 | `local-first-pwa` | Build this as the base. Cheapest, no idle-pause, matches the research recommendation, and the contract fits it with a transport rewrite only. Its iPhone-alone story is the weakest of the three and rests on a third-party browser. |
| 2 | `native-wrapper-cloud` | Do not build as designed. Its web build is the same app as rank 1 with a worse back end (Supabase pause, a mail vendor). Its one real asset, the iPhone wrapper, is an optional later phase on top of rank 1, costing USD 99 a year and a Mac. |
| 3 | `astra-box-is-the-bridge` | Do not build as a whole: no screen flow, no laptop journey, no editor scope, a pack format (16 KiB JSON, SHA-256, passkey pairing) that contradicts the contract, and a nine-step iPhone table that is really about sixteen. But it holds the single best idea in the round: the box serving its own page, which gives an iPhone a path with no install, no account, no fee and no internet. |

Reasons for the order:

1. **Cost and the idle trap.** Rank 1 is USD 0 a month with nothing that pauses. Rank 2 pays USD 8.25 to 9.25 a month for ever and puts sign-in on a service that pauses after 7 idle days [research], guarded by a cron job that itself stops after 60 quiet days. Rank 3 is USD 0 with no back end at all.
2. **Research fit.** Every browser claim rank 1 leans on is either in the research table or marked unverified by its own author. Rank 2 leans on about fifteen `[memory]` store and vendor rules, none of which are in the research report. Rank 3 specifies passkey pairing, which the research report says must be tested per operating system before anyone commits to it.
3. **Contract fit.** Ranks 1 and 2 can implement the contract as written (section 4.3). Rank 3 cannot without a new carrier that the contract leaves unspecified.
4. **Reversibility.** Rank 1 commits to nothing irreversible before the iPhone experiment. Rank 2 commits USD 99 and store paperwork at phase 3. Rank 3 commits the firmware to a second radio stack before any phone has been tried.

The choice that is actually Trevor's is in section 5: which iPhone answer to add to the base, and whether sign-in may ship after the first working push.

## 2. Corrected headline numbers

One counting rule for every concept: one deliberate tap, gesture or operating-system prompt is one step; filling the editor is one step; no account; first run on that phone; the box holds no previous character (if it does, the contract's device prompt adds one press on the box in every concept); reading the success screen is not a step.

| Number | local-first-pwa | native-wrapper-cloud | astra-box-is-the-bridge |
|---|---|---|---|
| Android first run, claimed | 7 | 8 | 8 (includes sign-in) |
| Android first run, recounted | 9 | 10 | 12 as guest, 13 with the passkey it specifies, about 15 with sign-in |
| iPhone first run, claimed | 9 (helper device) or 7 plus an install (Bluefy) | 9 on the App Store, 10 in beta | 9 |
| iPhone first run, recounted | 10 with a helper device; 9 plus an App Store install with Bluefy; **no route at all** with neither | 10 on the App Store, 12 in beta (TestFlight install and invite link) | about 16 by its own tabled route (sign-in, download, file picker); 8 or 9 by the embedded-editor route it mentions in one sentence |
| Laptop first run, claimed | 7 | 8 | not given |
| Laptop first run, recounted | 8 Bluetooth, 9 USB (USB needs the cable and the button window, the concept counted one of them) | 9 Bluetooth, 10 USB | no journey written; cannot be counted |
| Dead ends found | 4 | 4 | 5 |
| Installs needed on iPhone | 0 with helper, 1 third-party browser alone | 1 (2 in beta) | 0 |
| Running cost per month | USD 0; about USD 1 with a domain. Holds. | USD 8.25 claimed. USD 9.25 is the honest floor: a mail vendor needs a sending domain [unverified], so the domain is not optional | USD 0 claimed, quotas "unknown" by its own text. Plausible, no back end exists to bill. |
| One-off cost | 0 | USD 99 in year one, USD 25 if Play is ever used, and access to a Mac | 0 |
| Idle-pause exposure | None (D1 has no idle pause [research]) | Yes. Supabase 7-day pause [research]; mitigation chain has two silent failure points | None (no back end) |
| Sign-in | Google only, shipped last (phase 4) | Email code, shipped at phase 2, needs Supabase and a mail vendor | Google plus Drive app-folder consent |
| Build effort stated | None given | 19 to 30 evenings to TestFlight | None given |
| Build effort [reviewer], from the native concept's own phase figures | 11 to 17 evenings to a working web push (its phases 0 and 1), about 20 to 30 with fallbacks and sync | Same web work, plus 3 to 5 evenings and review waits for iPhone, plus about one evening a quarter for ever | Not estimable. Web editor plus a second, flash-embedded editor build plus Wi-Fi and HTTP firmware |
| Play card size used in drawings | 612 bytes of a 2048 budget, 180-byte chunks | 842 bytes of a 2048 budget, 180-byte chunks | 16,384-byte JSON pack, 2,048-byte state |
| Contract's actual figures | Mara Vale 392 bytes (reproduced), worst case 1242 ASCII, hard cap 4096; 16 data bytes per frame at the minimum, up to 240 | same | same |
| Self-score for iPhone support | 5 claimed. 4 is fairer until Bluefy is tested | 9 claimed. 7 is fairer: nothing about it is tested and the store gate is real | not scored |

Push time at the contract's real sizes [reviewer, arithmetic only]: Mara Vale is 25 frames at the 20-byte minimum and 2 frames at 244. Every concept's "about 1 second" survives; the minimum-frame worst case is section 4.

## 3. Findings per concept

### 3.1 local-first-pwa

| # | Severity | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| L1 | High | Three iPhone routes cover the iPhone | Fails for an iPhone owner alone. Route A needs someone else's Chrome device, route C needs the player's laptop, route B needs Bluefy, a third-party app whose price, upkeep and behaviour with write-with-response and notifications are all [unverified]. The research report says only that it exists and must be installed. Trevor's answer on phones was "both, and others too". | Run the concept's own phase 0 iPhone rows before anything else. Add the iOSWebBLE Safari extension from the research report as a second candidate. Pre-agree the fallback (section 5) so a failed test does not stall the build. |
| L2 | High | "Bring it across by sign-in, link or file" into Bluefy | Sign-in may not work there. Google refuses sign-in from embedded web views, and Bluefy is a wrapped web view [unverified, reviewer]. If so, the only iPhone-alone route cannot reach the player's synced characters. | Test Google sign-in inside Bluefy in the same 30-minute session. Make the link route (card in the URL fragment) the documented way into Bluefy, not sign-in. |
| L3 | Medium | Installing to the home screen protects local data on iPhone | Half true at best. A home-screen web app on iPhone has historically had storage separate from Safari [unverified], so the "Install" button on screen 1 can open an empty app after the player has already typed a character in Safari. The concept flags eviction after 7 days but not this split. | On iPhone, offer install before the first character, or carry the character across in the link fragment when install is tapped. Add the case to risk 4's experiment. |
| L4 | Medium | "If the server is gone, a player can still edit, push and pull" | Holds only for devices that already cached the app. A new phone, and every hand-off helper that has never opened Turnkeep, needs the static host. Browser Bluetooth also needs an HTTPS origin [research], so there is no offline first load. | Reword the thesis to "no back end is needed to push". Keep the repo deployable to any static host. |
| L5 | Medium | 7 steps on Android and laptop | Recount is 9 and 8 to 9 (section 2). The concept merged "fill editor" with "tap send", merged "pick" with "Pair", left out Chrome's first-run Nearby devices prompt, and counted cable or button where USB needs both under the contract. | Use the recount. Open Chrome's chooser first and tell the player to hold the buttons while it scans; that removes the 60-second race (finding C6). |
| L6 | Medium | Editor scope is "two screens" | The scope list is larger than two screens and larger than the device needs: multiclass, 18 skills with expertise, slot derivation from SRD class tables, prepared spells. The pack has no skills field at all; only passive perception reaches the box. Resource names in `flow.svg` ("Second Wind", "Action Surge") break the pack's 10-character label limit, and the pack allows only 12 resources and 12 quick lines. | Cut the first editor to exactly the pack's fields plus the derivations that feed them: single class, six scores, saves, typed HP and AC, slots typed or from one table, resources, up to 12 quick lines. Add a short-label field with a live character count. Skills, multiclass and spell pick lists come later. |
| L7 | Medium | Sign-in adds exactly one thing, sync | Holds, and it is the right amount. But it is Google-only and scheduled last, while the brief lists "sign in" first. On iPhone it is also what makes route C work, so it is worth more to iPhone players than the text says. | Keep it optional. Put the order to Trevor (section 5). Do not add a second provider before the group has used the first. |
| L8 | Low | Hand-off QR holds a small card; 2 kB is unreliable | Better than claimed at the contract's sizes [reviewer]: Mara Vale is 392 bytes, about 563 characters with the address, a 81-module code. The 1242-byte ASCII worst case is about 1,700 characters, near 137 modules, dense but plausible. A pack near the 4096 cap cannot be a code at all. QR capacities are from the author's memory and mine, not the research report. | Keep the link fallback. Decide the cut-over by measured scan success, not by byte count. |
| L9 | Low | USD 0 a month | Holds. D1 and Pages limits are in the research table. The Functions request allowance and Google's sign-in terms are [unverified] but nowhere near binding. The origin lock-in trap (trap 1) is the best catch in any concept. | Pick the final address before the first real user. |
| L10 | Low | `flow.svg` agrees with the text | Mostly. Checked: 15 typed fields on screen 1, 612 bytes in 4 chunks of 180, 540 of 612 at chunk 3, HP hint 36, save DC 12, saves +5 and +4, ten screens. Disagreements are with the contract, not within the concept: three characteristics against one pipe, 180-byte chunks against device-announced frames, 2048 against 4096, "card hash" against `cid` plus `rev`, `.tkcard` against `.tkpack`, and a Mara Vale whose scores differ from the contract's (STR 16 and DC 12 against STR 18 and DC 13). | Redraw screens 4, 6 and 7 against the contract. Use the contract's Mara Vale everywhere. |
| L11 | Low | After-game review "writes nothing to the box", with a "keep, then apply a long rest" button | Contradiction. A long rest applied only in the app leaves the box unrested. | Either drop the button (rest on the box, which is what the box is for) or make it a PLAY push with the contract's base sequence and device prompt. |

Dead ends: (1) iPhone alone with no Bluefy and no helper; (2) Safari or Firefox on a laptop, where a card file leads nowhere without a Chrome device; (3) a character typed in Safari is absent in Bluefy or the home-screen app; (4) Google sign-in inside Bluefy [unverified].

### 3.2 native-wrapper-cloud

| # | Severity | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| N1 | High | A weekly scheduled job keeps Supabase awake | The trap is real [research] and the mitigation is a chain of two free services that each fail silently: the job stops after 60 days without a commit (the author's own trap 2). A paused project needs the owner to restore it by hand; a long-paused one may not be restorable [unverified]. The first thing a friend sees at the table is then a failed sign-in, on the one feature the brief names first. | Drop Supabase. Use the rank 1 back end (one function, one D1 table, no pause). If email codes are kept, the mail vendor remains a second dependency. |
| N2 | High | USD 8.25 a month buys a first-class iPhone path | The fee is one of four costs. Also needed: a Mac with Xcode for the first signed build, a beta review before any friend can install by link, a rebuild at least every 90 days while in TestFlight, and a forced update a year. Every one of these is `[memory]`; none is in the research report, which marks even the USD 99 as unverified. A hobby project that misses one deadline loses every iPhone user at once. | Treat the wrapper as an optional phase after the web app works, entered only if the cheaper iPhone answers fail. Verify each store rule on the vendor's page before paying. |
| N3 | High | Risk 2: Apple may reject a thin web wrapper for an accessory the reviewer does not have | Correctly identified and not solved. A demo box and a video are a hope, not evidence. | The concept's own cheap experiment is right: submit a thin build for beta review straight after phase 0. Do not start phase 2 or 3 work until it passes. |
| N4 | Medium | "The only approach that gives an iPhone a first-class Bluetooth path" | True for Bluetooth, false for "path". The box-hosted page in the Astra concept reaches an iPhone with no install and no fee. The comparison the concept should have made is wrapper against Wi-Fi page, not wrapper against Bluefy. | Section 5 puts that comparison to Trevor. |
| N5 | Medium | Email code sign-in avoids Apple's third-party-login rule and avoids deep links | The reasoning is sound [unverified]. The cost is two vendors (auth and mail), a sending domain, spam-folder delays at the table, and typing a code on first use. Value delivered is the same as rank 1: sync, plus session logs. | If the wrapper is ever built, consider passkeys on the rank 1 back end instead: no mail, no third-party login [unverified in an iPhone web view; test first]. |
| N6 | Medium | Native builds read a "window open" flag from the advertisement and grey out closed boxes; screen 5 shows "Turnkeep-19F0, window closed" | Cannot happen under the contract. The radio is off outside a window, so a closed box does not advertise and is never listed. The requested flag is unnecessary. | Delete the closed-box row from screen 5 and request 1 from section 7.5. |
| N7 | Medium | 8 steps on Android and laptop, 9 on iPhone | Recount is 10, 9 to 10 and 10 (12 in beta). Same merges as rank 1, plus the account choice screen, which is one extra tap for every player on every platform, including those who never sign in. | Use the recount. Move the account choice off the first screen, as rank 1 does. |
| N8 | Low | Second and later pushes are 5 steps and native builds "remember the last box" | Holds roughly. Remembering buys nothing: the box only advertises in a window, so the player holds the buttons either way. The browser-flag claim about remembered devices is `[memory]`. | None needed. |
| N9 | Low | `flow.svg` agrees with the text | Mostly. Checked: HP hint 10 + 18 + 12 = 40, DC 12, saves +5 and +5, 842 bytes in 5 chunks, 540 at chunk 3, review rows. Disagreements: the component table says "six screens", the drawing has eight; "about 14 typed fields", the drawing has 15; the same contract mismatches as L10; and this Mara Vale (DEX 12, CON 16) differs from both the other concept's and the contract's. | Same as L10. |
| N10 | Low | Phase 0 pass criteria: 20 pushes, 3 deliberate interruptions, per named pair | Holds, and is the best test plan in the round. | Graft into rank 1 (section 5). |

Dead ends: (1) an iPhone friend before review passes or after a 90-day build expires; (2) a rejection loop with the fee already paid; (3) sign-in while the database is paused or the code email is late; (4) no Mac available on the day a build is needed.

### 3.3 astra-box-is-the-bridge

| # | Severity | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| A1 | High | "Android takes eight steps. iPhone takes nine." | Fails on a recount. Each row hides several actions: Google sign-in with Drive consent is about three, "hold both buttons and choose Wi-Fi" is two, joining from a QR code is two, the download is two, the file picker is two or three. The tabled iPhone route is about 16 actions and crosses three apps (Safari, Camera, Files) and two networks. | Stop routing the iPhone through sign-in and a downloaded file. The concept's own one-sentence guest route (join the box, type the character into the box's page) is 8 or 9 actions and is the route worth testing. |
| A2 | High | Safari will stay on a Wi-Fi network with no internet long enough to upload | Unproven, and the concept says so. iPhones warn about, and can leave, networks with no internet; a captive-network sheet may open in place of Safari and that sheet handles files poorly [unverified, reviewer]. The research report confirms only that the route works on every phone and that the user must switch networks. | The concept's first experiment (five iPhone owners, unaided, two minutes) is the right gate. Run it with a bare upload form before any other firmware work. |
| A3 | High | Bluetooth "requests authenticated pairing with a displayed passkey" | Contradicts the research report, which says the prompt behaviour is unverified per operating system and recommends the button window first, and contradicts the contract, where passkey pairing is an optional level that stays off. It also adds a step to the Android path that the other two concepts do not have. | Adopt the contract's level 0 (button window, device-side prompt for destructive commits). |
| A4 | High | A 16,384-byte JSON pack, SHA-256, expected-revision checks and HTTP chunk endpoints | None of this is the contract. The contract is 4096 bytes of deterministic CBOR with CRC32 over one frame protocol, and it leaves any Wi-Fi carrier unspecified. The 12,800 bytes of reference text is 31 times the whole of Mara Vale's real pack. As written the concept cannot implement the contract; the contract would have to grow a carrier for it. | If the box page is adopted, it posts a whole PACK with the contract's BEGIN fields (length, CRC32, flags), encoded to CBOR in the page. No JSON parser on the device. |
| A5 | Medium | Deliverables | Missing against the brief: no screen flow drawing (there is no SVG in the folder, so nothing to cross-check), no laptop journey, no editor scope, no build phases, no cost table. "Current quotas and pricing are unknown" is honest and is also not a costing. | Not worth completing as a rival. Lift the ideas in section 5. |
| A6 | Medium | Google sign-in with files in the player's own Drive app folder means no Turnkeep database | Holds on cost and on privacy: no server, nothing to pause. But the consent screen asks for Drive access, which reads as a bigger ask than "sign in"; browser-only tokens are short-lived, so expect repeat prompts [unverified]; and the app-verification status needed for that scope is unknown by the concept's own text. More friction than rank 1's sign-in for the same benefit. | Keep rank 1's sign-in. Note "your data in your own Drive" as a possible later backup target, not a launch feature. |
| A7 | Medium | Firmware budget: 600 to 1,200 KiB flash and 80 to 180 KiB RAM for both radios | Honestly labelled as estimates. The real issue is power and scope, not flash: a Wi-Fi access point on the 500 to 700 mAh cell the brief wants, a second radio stack, an HTTP server and a second editor build embedded in flash, all owned by the firmware team. The 5 MiB factory partition also disagrees with the contract's two 4 MiB slots. | If adopted, adopt the smallest form: one radio at a time, a one-field upload form first, the editor only if the form passes its experiment. Measure peak current before the case team fixes the cell. |
| A8 | Low | The box accepts a character "even if Turnkeep's public website disappears" | Holds, and it is the only concept for which this is fully true. It is also the only route that works for a friend with no internet at the table. | Graft (section 5). |
| A9 | Low | Identity: immutable id, explicit pack revision, separate state revision | Holds and is already in the contract (`cid`, `rev`, `seq`). The "expected active revision" check in BEGIN is not in the contract and should be (finding C3). | Graft. |

Dead ends: (1) the iPhone leaves the box's network or opens the captive sheet; (2) the downloaded file cannot be found in Files; (3) the passkey prompt never appears on some Android or desktop browser; (4) Drive consent refused or shown as an unverified app; (5) laptop users have no written route.

## 4. Contract findings (`CHARACTER-PACK-V2.md`, `TRANSFER-PROTOCOL.md`)

### 4.1 What holds

Re-derived independently, all matching the documents:

- The 392-byte Mara Vale PACK decodes to the stated fields under the deterministic profile; CRC32 `0x079CC3CE`. Fresh and mid-session play states are 22 and 41 bytes with the stated CRCs. BUNDLE is 434 bytes, CRC32 `0xE5AE039B`.
- Checksum vectors K2 to K4 and serial wraps S1 to S3 reproduce byte for byte. Frames F2, F3, F4, F8 and F9 parse to the stated fields.
- **Byte budgets add up.** The worst-case column sums to 1242 (5 + 10 + 6 + 71 + 21 + 22 + 14 + 14 + 3 + 33 + 242 + 18 + 782 + 1). I rebuilt the `ident`, `core`, `cast`, `res`, `hd`, `rules` and `quick` rows from the field bounds and each matches. The all-middle-dot figure of 2108 also reproduces (852 text characters each costing one more byte, plus 14 longer length heads). A BUNDLE at both hard caps is 4353 bytes, inside `obj_max` 4608.
- **Chunking works at a 20-byte payload.** Every fixed frame is 20 bytes or less (largest is STAT_ACK at 19). DATA carries 16 bytes: 392 gives 25 frames (24 x 16 + 8), 1242 gives 78, 4096 gives 256, and the 16-bit chunk counter has room. The host never needs the negotiated size, because the device announces it.
- **A failed transfer cannot corrupt the stored character**, by design: staging is in memory, the write goes to the inactive slot, and one single-byte pointer write is the commit. This rests on the storage library's power-loss behaviour, which the author marks unverified and gates on vectors T11 and T12. Accept on that condition.
- **Play state survives a re-push** in the normal case: KEEP is the default, spent counts are keyed by stable ids, and reconciliation is specified with vectors R1 to R4.

### 4.2 What breaks or is not shown

| # | Severity | Claim | Why it fails | Fix |
|---|---|---|---|---|
| C1 | High | "`seq` never goes down for a given `cid`" (pack 3.2) | The contract breaks its own rule three ways. RESET creates a fresh state with `seq` 0 (vector T18). Pushing character B and then A again gives A a fresh state at `seq` 0. ROLLBACK restores the previous slot's older `seq`. In each case the app's "nothing changed since last sync" test and the base-sequence guard on a PLAY push can both pass on stale data once the counter climbs back to the remembered value. | A fresh state for a `cid` the device has seen starts at the last `seq` plus 1, and ROLLBACK sets `seq` to the higher of the two slots plus 1. Or add a random epoch to the play state and compare the pair. Add vectors for all three cases. |
| C2 | High | Reconciliation under KEEP keeps play state safe (pack 3.3) | It is lossy in one direction and generous in the other. A typo is enough: Mara Vale at 27 of 40, max HP saved as 400 and pushed, then corrected to 40 and pushed, ends at 40 of 40, a full heal. Slots likewise: 2 of 3 spent, maximum mistyped as 1 then restored to 3, ends with 1 spent. No prompt is shown, because a same-character KEEP push "needs no button". | Reconcile on damage taken, not on current HP: new `hp` = new max minus (old max minus old `hp`), floored at 0, which is reversible (27 of 40, 387 of 400, 27 of 40) and leaves vector R1 at 35. Where a push would clamp any spent count or HP, show the device prompt. Vector R2 changes and needs a decision. |
| C3 | Medium | A same-character KEEP push needs no confirmation | Nothing checks the revision. A laptop holding revision 5 silently replaces revision 7 pushed from the phone last week. BEGIN carries no expected revision for a PACK. | Device prompts when the incoming `rev` is lower than the active one. Better, take the Astra idea: BEGIN carries the revision the host believes is active, and a mismatch is a named error the app can explain. |
| C4 | Medium | Rollback slot holds "the previous character" | Vector T1 re-pushes identical bytes and still writes the inactive slot and raises `seq`. A double tap on "Send" therefore replaces the real previous character in the rollback slot with a copy of the current one. | If the incoming CRC32 and length equal the active pack's, answer COMMIT_ACK without writing. |
| C5 | Medium | "A new session needs a new gesture"; the window closes on any disconnect | Android browsers drop a fresh Bluetooth connection often enough that an automatic retry is normal practice [unverified, reviewer]. Under this rule every drop sends the player back to the box to hold the buttons again. | Keep the window open for its full 60 seconds across disconnects, until a COMMIT succeeds or BYE is sent. |
| C6 | Medium | 60 seconds from gesture to HELLO is enough | Not shown for a first run. Inside that minute the player must return to the phone, tap connect, answer a first-time permission prompt, wait for the chooser to list the box, pick it, and wait for service discovery. | Tell the apps to open the chooser first and the player to hold the buttons while it scans. Pause the window timer while a central is connected. Tune on real phones, as the author already says. |
| C7 | Medium | Advertise the 128-bit service identifier and the name `Turnkeep-XXXX` | They do not fit together in one legacy advertisement [reviewer arithmetic]: flags 3 bytes, the identifier 18 bytes, leaving 10 of 31, and the 13-character name needs 15. | State that the identifier goes in the advertisement and the name in the scan response, and put the check on the phase 0 list (the browser chooser must show the name). |
| C8 | Medium | Transfer total of 60 seconds | A hard-cap pack at the minimum frame is 256 acknowledged writes. At the author's 60 ms that is 15 s; at 150 to 200 ms a write, which is plausible on a slow desktop link [unverified], it is 40 to 50 s, with no margin. | Scale the limit with the announced length, or raise it to 120 s. Low urgency: real packs are under 1.3 kB. |
| C9 | Low | Button presses during a read "apply afterwards" | The same question is not answered for a push. A press between reconciliation and the pointer flip would be lost. | Freeze input from COMMIT to COMMIT_ACK and say so on screen. |
| C10 | Low | "A receiver ignores extra bytes, so later versions can extend a body" | STAT_ACK is 19 bytes, one short of the minimum frame. It cannot grow, for example to carry the active pack's CRC32. | Note the limit. An app that needs to compare content can GET the PACK, which is small. |
| C11 | Low | Hosts subscribe to TX | Not stated when. A host that sends HELLO before enabling notifications loses HELLO_ACK. | One sentence: subscribe before the first write, and take `frame_max` from HELLO_ACK, not from an early INFO read that may predate the size negotiation. |
| C12 | Low | Opening the USB port is harmless | Opening a serial port can toggle the control lines that reset this chip family [unverified]. A reset mid-game on plugging in a laptop would be unwelcome. | Add to the bench list next to the "native USB, no bridge chip" check. |
| C13 | Low | `rev` is "raised on every saved edit" | Rank 1 autosaves on every change, so `rev` would count keystrokes. | Raise `rev` when a pack with different bytes is first pushed or exported. |
| C14 | Low | Rest presets and the Second Wind counts | From the author's memory, flagged as such. Not in the research report. | Check against both SRD texts before release, as the author says. |

### 4.3 Can both web concepts implement it?

Yes for `local-first-pwa` and `native-wrapper-cloud`, with the change both authors already promised ("the contract wins, only the transport module changes"). Neither was written against it; `v2/contract/` was empty at the time. The rewrite list is the same for both:

1. One RX and one TX characteristic in place of control, data and status.
2. Frame size read from the device, not a fixed 180.
3. Deterministic CBOR with integer keys, and COBS plus CRC32 framing for USB. Both are small, hand-writable encoders.
4. `cid`, `rev` and `seq` in place of "card hash" and "change counter"; success taken from COMMIT_ACK.
5. Budget meter against 4096 bytes and the per-field limits (20-character name, 10-character resource label, 40-character quick line, 12 of each list).
6. The contract's Mara Vale as the only example character. Today there are three different ones across the two concepts and the contract.

Native-specific: its five requests to the contract are met except the advertisement flag, which finding N6 shows is unnecessary. The community Bluetooth plugin's support for acknowledged writes and notifications on iPhone is [research] by version only, not by test.

`astra-box-is-the-bridge` cannot implement it as written (finding A4).

## 5. Best ideas to graft into the winner, and what Trevor must decide

### Grafts into `local-first-pwa`

1. **From Astra: the box serves its own page as the iPhone-alone and no-internet route.** Smallest form first: one radio at a time, opened by the same button gesture, a Wi-Fi join code on the box screen, a one-field form that takes a `.tkpack` file. The local-first concept already names this as its reserve and already exports the file. Gate it on Astra's five-iPhone experiment.
2. **From Astra: expected revision in BEGIN**, so a stale device cannot silently overwrite a newer sheet (finding C3).
3. **From Astra: shared acceptance fixtures across the web app, the Python tools and the firmware**, with malformed, oversized and level-up cases and power cuts during activation. The contract's section 6 is the start of this.
4. **From Astra: never truncate silently.** Show overages against the pack limits before any radio is used. Rank 1's size meter becomes a per-field meter.
5. **From native: the phase 0 pass criteria.** Twenty pushes in a row per named pair and three deliberate interruptions, and a free Bluetooth inspector app against the receiver before any web code exists, to separate firmware faults from app faults.
6. **From native: the demo box.** A simulated receive side in the app lets the editor and the push flow be built and tested before the firmware exists, and lets a friend try the app with no hardware.
7. **From native: the success screen that tells the player what the box should now read** ("Mara Vale, HP 40, AC 18"), and the per-character line "revision 7 here, revision 6 on the box".
8. **From native: missing values are unknown, never zero**, and an overridden derived value is stored as an override so a later level change does not erase it. The contract already requires the first.
9. **From native: the smallest-cut editor** (single class, no skills grid, no spell list), which is also the fix for finding L6.
10. **From native, held in reserve: the wrapper as a later optional phase** over the same web bundle, entered only if the Bluefy, Safari-extension and box-page answers all fail, or if Trevor wants a store presence for its own sake.
11. **From the research report, missed by all three: the iOSWebBLE Safari extension** as a second iPhone candidate. It would keep the player in Safari with the same stored characters, which removes finding L3 and half of L2. Its abilities are the developer's own claims [research] and need the same 30-minute test.

### Recommended order of experiments

1. Minimal receiver on the board plus a one-button page. Push from an Android phone and a laptop over Bluetooth and USB.
2. Same page on an iPhone in Bluefy and with the Safari extension. Record whether acknowledged writes, notifications and Google sign-in work.
3. Only if step 2 fails: the box-page upload form with five iPhone owners.
4. Only if step 3 fails: a thin wrapped build submitted for Apple's beta review.

### Questions for Trevor

1. **Must an iPhone owner be able to push alone, with no other device at the table and no laptop?** If not, the base as designed is enough. If so, the answer is one of three, in rising cost: a third-party browser or extension on the iPhone (free, not ours), the box serving its own Wi-Fi page (free to run, more firmware, more battery), or a real iPhone app (USD 99 a year, a Mac, store review, a rebuild every quarter). Recommendation: test the first, pre-approve the second as the fallback, keep the third in reserve.
2. **May sign-in arrive after the first working push?** The brief lists it first. All three designs make it optional, and the winner builds it last. Recommendation: yes, build it last, and keep it Google-only until the group has used it.
3. **Which phones and laptops are actually at the table?** Every test plan in this round has blank rows where model names should be.
