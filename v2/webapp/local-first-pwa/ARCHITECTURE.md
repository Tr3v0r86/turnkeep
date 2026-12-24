# Turnkeep v2 web app: local-first PWA

Status: design round 1, 2026-12-24. Nothing here is built or tested. Web facts taken from `research_ble.md` are leads; each one this design leans on is marked "unverified" where it has not been proven on a device. Screens are in `flow.svg` in this folder.

## 1. Approach and components

**Approach in one paragraph.** Turnkeep is a static web app that installs to the home screen and works with no network and no account. A player types a character into a two-screen editor, the app stores it in the browser's own database on that phone, and one button sends a compact play card to the box over browser Bluetooth, or over a USB cable from a laptop. Sign-in is optional and does one job: it copies characters between that player's devices. The whole back end is one small function and one database table. An iPhone cannot use Bluetooth from Safari, so the app detects that and offers three honest routes: hand the card to any Bluetooth-capable phone or laptop by QR code or link, use the Bluefy browser on the iPhone, or use the player's own laptop.

**Thesis.** The transfer must not depend on anything Turnkeep runs. If the server is gone, a player can still edit, push and pull.

| Component | Choice | Why |
|---|---|---|
| Front end | Single-page app, TypeScript, Preact with Vite | The editor has many derived values that must update as you type. Preact is about 4 kB gzipped (maintainer figure, unverified here). v1's site was plain JS with no build; the derived-value logic is the reason to add a build step. |
| Installability | Web app manifest plus a service worker that precaches the app shell and SRD data | Offline at the table. Installed iOS home-screen apps are also treated more kindly by storage eviction (unverified, see risk 4). |
| Hosting | Cloudflare Pages, static, HTTPS | Free static hosting with no idle pause. HTTPS is required for Web Bluetooth. GitHub Pages (v1's host) would serve the static part equally well but cannot run the sync function. |
| Auth | Sign in with Google only, at launch of the sync phase. The browser gets a Google ID token; one Pages Function verifies it and sets a session cookie. | No passwords stored, no email to send, no auth vendor that pauses. One provider is a real limit, see section 3. |
| Storage, local | IndexedDB, one record per character, plus `navigator.storage.persist()` request | Primary copy. Works offline. |
| Storage, file | Export and import of a `.turnkeep.json` file (full sheet plus play state) and a `.tkcard` file (the binary play card only) | Backup with no account, and a transfer route of last resort. |
| Storage, cloud | Cloudflare D1, two tables: `users`, `characters` | Only used when signed in. |
| Device transport, primary | Web Bluetooth (GATT) | Chrome and Edge on Android, Windows, macOS, ChromeOS; Samsung Internet. |
| Device transport, secondary | Web Serial over USB-C | Chrome and Edge desktop. Same frames as Bluetooth. Chrome on Android is claimed from version 148 (unverified). |
| Fallbacks | Hand-off QR or link, Bluefy on iPhone, card file | For Safari and Firefox, which have neither API. |

**Transport capability check.** On load the app tests `navigator.bluetooth` and `navigator.serial` and shows only the routes that exist. It never shows a Bluetooth button that cannot work.

## 2. First-run journeys

A step is one deliberate user action. Typing the character counts as one step, though it is the longest: about 15 typed fields on screen 1 and 6 to 10 on screen 2 for Mara Vale. Counts assume the device-side contract in section 5.

### Android phone, Chrome (the best case)

| # | Step | Failure point |
|---|---|---|
| 1 | Open the app URL | None beyond having a connection once. |
| 2 | Tap "New character" | |
| 3 | Fill the editor (2 screens), tap "Send to box" | Card over the size budget: the meter on screen 2 warns before sending. |
| 4 | On the box, hold both buttons 2 s until RECEIVE shows | Window expires (60 s assumed). App says so and asks to repeat. |
| 5 | Tap "Connect with Bluetooth" | Chrome lacks the Nearby devices permission, or Bluetooth is off. Some older Android versions also need Location switched on for scanning (unverified per version). |
| 6 | Pick "Turnkeep 7F3A" in Chrome's chooser, tap Pair | Box not listed: out of window, or already connected to another phone. |
| 7 | Watch progress, read the success screen | Link drops mid-push: old character stays active, app offers retry. |

**7 steps, 0 installs, 0 accounts.** If the firmware team adds a confirm press on the box after staging, it becomes 8.

### iPhone

Safari has no Web Bluetooth and no Web Serial (research table; no change found through iOS 26.x and 27.x, unverified by test). There are three routes. None is as short as Android, and this document does not pretend otherwise.

**Route A: hand-off to any Chrome device (no install on the iPhone).**

| # | Step | Failure point |
|---|---|---|
| 1 to 3 | Open URL in Safari, new character, fill editor, tap "Send to box" | |
| 4 | App shows "Hand off" (screen 9) with a QR code | Card too large for a scannable code, see arithmetic below. Falls back to "Share as a link". |
| 5 | A friend's Android phone, or any laptop with Chrome, scans the code or opens the link | The helper needs a connection once, unless it has opened Turnkeep before (then it works offline). |
| 6 | Helper shows "Send Mara Vale to a box", no sign-in, nothing saved on the helper | |
| 7 | Hold both buttons on the box | Window expiry. |
| 8 | Helper taps Connect, picks the box | Same as Android step 5 and 6. |
| 9 | Success shows on the helper | |

**9 steps, needs a second device.** At a D&D table with one Android phone or one laptop present, this works. Alone with only an iPhone, it does not.

QR arithmetic (all estimates): Mara Vale's play card is about 600 bytes of CBOR. Base64url adds one third: 800 characters. Plus about 40 characters of URL, about 840. A version 25 QR code at low error correction holds 1273 bytes (figure from memory of the QR standard, unverified) and is 117 modules wide. On a 360-point-wide phone screen that is about 2.7 points per module, dense but normally scannable at arm's length. A 2 kB card would need 2.7 kB of characters, which is close to the version 40 limit of 2953 bytes at 177 modules, about 1.8 points per module. That is likely unreliable. So the QR route is good for small cards and the link route covers large ones. The card travels in the URL fragment (after `#`), which browsers do not send to the server.

**Route B: Bluefy browser on the iPhone (no second device).**

| # | Step | Failure point |
|---|---|---|
| 1 | Install Bluefy from the App Store | Third-party app outside our control. Price, upkeep and iOS compatibility are unverified. If it is withdrawn this route dies. |
| 2 | Open the app URL in Bluefy | |
| 3 to 4 | New character, fill editor, "Send to box" | Bluefy has its own storage. A character made in Safari is not there. Bring it across by sign-in, link or file. |
| 5 | Hold both buttons on the box | |
| 6 | Tap Connect, allow Bluetooth for Bluefy, pick the box | First-use iOS Bluetooth permission prompt. |
| 7 | Success | Whether Bluefy handles write-with-response chunks and notifications exactly as Chrome does is unverified. |

**7 steps plus 1 app install.** This is the only iPhone-alone route in this design, and it rests on someone else's app. Experiment 1 in section 8 tests it before anything else is built.

**Route C: the player's own laptop.** Sign in on the iPhone and the laptop (sync), or save the file and move it by AirDrop or email, then follow the laptop journey. About 9 steps.

**Reserve, not in this design's scope.** If Route B fails its experiment, the only zero-install iPhone-alone path left is a device-hosted Wi-Fi page: the box opens an access point, the iPhone joins it and uploads the `.tkcard` file through a one-field page served by the box. It works on every phone. It costs firmware work, radio power while open and a network switch for the user. The `.tkcard` export exists partly so this reserve can be added later without changing the web app.

### Laptop, Chrome or Edge (Windows, macOS, ChromeOS)

| # | Step | Failure point |
|---|---|---|
| 1 | Open the app URL | Firefox and Safari on a laptop have neither API: the app says "open this page in Chrome or Edge". |
| 2 to 3 | New character, fill editor, "Send to box" | |
| 4 | Plug in the USB-C cable, or hold both buttons for Bluetooth | A charge-only cable. The app says "no box found on USB, try another cable". |
| 5 | Tap "Use a USB cable" or "Connect with Bluetooth" | Bluetooth: some desktops have no adapter or a poor one. |
| 6 | Pick the port or the box in the browser's chooser | Serial port list may show other devices; the app filters to Espressif's USB vendor ID. |
| 7 | Success | Whether USB transfer needs the button window is the contract's call. Assumed yes, for one rule everywhere. |

**7 steps.** USB is the most reliable route in the whole design and should be the documented "it always works" path.

## 3. Sign-in, editor and data

### Sign-in and what works without it

Everything works with no account: create, edit, store, export, import, push over Bluetooth or USB, hand off, and pull play state back. Sign-in adds exactly one thing, the same characters on a second device.

- **Flow.** "Continue with Google" opens Google's own sign-in. The page receives an ID token and posts it to `/api/session`. The function checks the token signature against Google's published keys, checks audience and expiry, then sets a 30-day HttpOnly, Secure, SameSite=Strict cookie. Same origin, so no cross-site cookie problems.
- **What the server stores.** A salted hash of the Google subject ID. No email, no name, no password. Then one row per character: id, revision number, updated time, the sheet JSON, a deleted flag. Limits: 50 characters per user, 64 kB per character.
- **Sync rule.** Each character has a revision counter. On sync the newer revision wins. If both sides changed since the last sync, both are kept and the older is renamed "Mara Vale (conflict copy)". Simple, never loses data, occasionally makes a duplicate.
- **Honest limits.** One provider only. A player with no Google account cannot sync and must use files. Sign in with Apple needs the paid Apple Developer Program (about USD 99 a year, unverified) and is left out. Email magic links need a mail-sending service, which is a second vendor and a deliverability problem. Passkeys can be added later in the same function. Sign-in on iPhone does not make Bluetooth work; it only moves the character to a device that can push.

### Character editor scope

Manual entry is the primary and only supported input at launch. D&D Beyond is not relied on: there is no public API, the terms restrict automated extraction, and browser fetches are blocked without a proxy (v1 research). File import of Turnkeep's own format is supported. Nothing else.

| The player types | The app derives (every derived value can be overridden) |
|---|---|
| Name, species, class and level (one or more classes), subclass as free text | Proficiency bonus from total level |
| Ruleset flag: 2014 or 2024 | Ability modifiers |
| Six ability scores | Saving throws, from class save proficiencies for SRD classes |
| Max HP, armor class, speed | Skills and passive Perception, from ticked proficiencies |
| Save and skill proficiencies (pre-ticked from the SRD class, editable) | Initiative |
| Spellcasting ability, if any | Spell save DC and spell attack bonus |
| Spell slots, when the app cannot derive them | Spell slots for SRD classes, from the SRD class tables |
| Resources: name, uses, comes back on short rest, long rest or manually | Hit dice from class levels |
| Attacks: name, bonus, damage | Play card size in bytes |
| Prepared spells: picked from SRD names or typed | |
| Free notes | |

- **Max HP and AC are typed, not computed.** Rolled HP, feats, magic items, fighting styles and shields make a correct calculator a large project. The editor shows a hint only: Mara Vale at fixed average would be 10 + 2 + 3 x (6 + 2) = 36, she has 40 typed, and 40 is kept.
- **Worked example of the SRD boundary.** Mara Vale is an Eldritch Knight. That subclass is not in SRD 5.1 or SRD 5.2.1 (both give Fighter only the Champion). So the app holds no Eldritch Knight slot table, the subclass is free text, and her three 1st-level slots are typed by hand. Her spell DC is derived: 8 + 2 (proficiency) + 2 (INT) = 12. Saves: STR 3 + 2 = +5, CON 2 + 2 = +4. The app does this arithmetic; it does not know the subclass.
- **SRD content.** Only material from SRD 5.1 and SRD 5.2.1 under CC-BY-4.0 is bundled: class names, save proficiencies, hit die, slot tables, spell names with level and concentration flag. The exact attribution text from each SRD preamble goes on an About page and in the repository (text not yet captured, per research). Anything else is user-typed and stays in the user's own data.
- **2014 and 2024 flag.** The flag is stored per character and selects which SRD table set seeds the defaults (5.1 or 5.2.1). It is also sent in the play card so the box can label rests correctly. It does not convert a character between rulesets.
- **Not in scope:** level-up wizards, inventory, a spell text reader, dice rolling, party or DM views, homebrew libraries.

### Privacy

- With no account, nothing a player types leaves the phone. The static host sees ordinary page requests only.
- No analytics, no third-party scripts, no fonts loaded from other hosts. Google's sign-in script loads only when the player taps the sign-in button.
- The hand-off card rides in the URL fragment and is not sent to the server.
- Signed in: the server holds character sheets in readable form (not end-to-end encrypted) against a hashed ID. A character sheet is low-sensitivity, but free-text notes could hold anything, so the About page says plainly that synced notes are readable by the operator. "Delete my synced copies" removes the rows.
- Bluetooth: the box advertises a short name only during the receive window. No pairing or bonding is stored on either side.

## 4. Device contract, transfer and after-game sync

`v2/contract/` was empty when this was written (checked 2026-12-24). The app is designed against these assumptions, taken from the brief and `research_ble.md`. Where the published contract differs, the contract wins and only the transport module changes.

**Two data shapes.**
- **CharacterPack v2** is the full sheet. It lives in the app, in files and in sync. It never goes to the box.
- **Play card** is what the box needs at the table: identity line, ruleset, max HP, AC, saves, slots per level, resources with reset rule, hit dice, a few attack and spell names. Compact binary (CBOR assumed), target 2048 bytes or less. The app builds it from the pack with one pure function, so the same sheet always gives the same bytes and the same check value.
- **PlayState** (current HP, temp HP, spent slots and resources, hit dice spent, conditions, a change counter) is owned by the box during play. A push never overwrites it unless the player ticks "start fresh", or the box has no state for that character.

**Push sequence as the app sees it.**

| # | App does | Box does (assumed) |
|---|---|---|
| 0 | Shows "hold both buttons" | Player opens a 60 s receive window; box advertises "Turnkeep 7F3A" |
| 1 | `requestDevice` filtered on the Turnkeep service ID; connect; subscribe to status | |
| 2 | Reads info: protocol version, max card size, active card hash, change counter | |
| 3 | Writes BEGIN: card length, CRC32, card format version | Allocates a staging buffer, replies ready or a refusal code |
| 4 | Writes chunks of 180 bytes or less, each with a sequence number, write-with-response | Appends to staging; rejects a wrong sequence number |
| 5 | Writes COMMIT | Verifies length and CRC32, parses the card, then atomically makes it active; old card kept until that moment |
| 6 | Waits for status "active" with the matching hash, then shows success | Notifies status |

- **Size and time arithmetic.** Mara Vale's card is estimated at 600 bytes; the wireframes use 612. 612 / 180 = 3.4, so 4 chunks. Budget ceiling 2048 / 180 = 11.4, so 12 chunks. Each acknowledged write costs one or two connection intervals; at an assumed 30 to 50 ms interval that is roughly 0.1 s a chunk, so about 0.5 s for Mara and under 2 s at the ceiling, plus 1 to 3 s to connect. All estimates until measured.
- **Chunk size does not rely on a negotiated MTU.** If the contract allows, the app can drop to 20-byte chunks as a compatibility mode: 2048 / 20 = 103 chunks, roughly 10 s (estimate).
- **Failure rules.** Any error before "active" means the old character is still in use; the app says so in those words. The app sends ABORT on cancel. It never reports success from its own writes, only from the box's status.
- **Authorisation.** The physical button window is the whole security model. No passkey, no bonding, so no operating system pairing dialogs to fail. Consequence, stated plainly: anyone within radio range during those 60 seconds could push a character. The stakes are a wrong character sheet on a dice box. The success screen on the box showing the character name is the check.
- **USB serial.** The same BEGIN, chunk, COMMIT and status messages, wrapped in a simple byte framing with a length and CRC per frame (framing is the contract's to define). One protocol module in the app, two thin transports under it.
- **Shared test vectors.** The repo should hold sample packs with their expected card bytes and CRC32, used by both the app's tests and the firmware's host tests. v1 already had schema drift between two validators; this is the cheap guard.

**After-game sync back.**

1. Player taps "Sync back from box" and opens the receive window on the box (same gesture, so one rule to learn).
2. The app reads the active card hash and the PlayState.
3. If the hash matches a local character, the app shows the review table (`flow.svg` screen 8): before and now for HP, temp HP, each slot level, each resource, hit dice, conditions. Example: Mara Vale HP 40 to 23, 1st-level slots 3 to 1, Second Wind 1 to 0, hit dice 4 to 3.
4. The player picks one of: keep this state; keep and apply a long rest; discard. Nothing is written to the box in this flow.
5. If the hash matches nothing local (a friend's box, or an edited sheet), the app says "this box holds a character this phone does not have" and offers to save the state as a file. It does not guess.

The change counter stops an older reading replacing a newer one. Whether the box keeps a per-event log (each hit, each heal) is unknown and not assumed.

## 5. Running cost

| Item | Free allowance (from research, vendor pages) | Expected use by a hobby project | Cost per month |
|---|---|---|---|
| Cloudflare Pages static hosting | Static requests not metered on the free plan (unverified detail); 500 builds a month | A few builds a week | USD 0 |
| Pages Functions (sync and session) | 100,000 requests a day on the Workers free plan (unverified this session) | Tens a day | USD 0 |
| D1 database | 5 GB, 5 million rows read a day, 100,000 rows written a day | 100 users x 5 characters x 5 kB = 2.5 MB (estimate) | USD 0 |
| Google sign-in | No charge for basic sign-in (unverified) | | USD 0 |
| Domain name | Optional | One `.com` or similar | About USD 1 (USD 10 to 15 a year, estimate) |
| **Total** | | | **USD 0, or about USD 1 with a domain** |

**Free-tier and setup traps.**
1. **Origin lock-in.** Browser storage and Bluetooth permissions belong to the exact web address. Launching on a `pages.dev` or `github.io` address and later moving to a custom domain strands every local character. Pick the final address before the first real user, or ship an export prompt before any move. This is the trap most likely to bite.
2. **D1 daily caps fail hard.** Queries error until 00:00 UTC once a cap is passed. The app treats sync as optional and queues changes locally, so a cap is a delay and not data loss.
3. **Supabase pause, avoided on purpose.** Its free projects pause after 7 days idle. A group that plays fortnightly would hit that every time. This is why auth is one function and not a hosted auth product.
4. **Google sign-in app status.** An OAuth client left in testing mode is limited to a short list of named test users (commonly cited as 100, unverified). It must be moved to production status, which for basic sign-in should need no review (unverified).
5. **Service worker staleness.** A cached app can outlive a protocol change. The app reads the box's protocol version on connect and tells the player to reload if they do not match.

## 6. Build phases, risks and self-score

Implementation follows the repo's model ladder; this document only sets order and gates.

**Phase 0: transfer spike (the first vertical slice).** One static page with one button and a fixed, built-in Mara Vale card. It connects, pushes the card in chunks, waits for the box's status and prints a pass or fail with timing. The firmware side is the smallest receiver the contract allows, printing the received CRC on screen. No editor, no storage, no sign-in. Gate: run it on each pair below, 10 pushes each, and record success count and time.

| Pair | Route | Expectation |
|---|---|---|
| Trevor's Android phone (model to be named), Chrome | Bluetooth | Must pass. This is the primary route. |
| A Samsung Galaxy, Samsung Internet | Bluetooth | Should pass (research claim). |
| iPhone, Bluefy | Bluetooth | Unknown. Decides iPhone Route B. |
| iPhone, Safari | Hand-off QR to the Android phone above | Must pass. Decides iPhone Route A and the QR size limit. |
| iPhone, Safari | Direct | Expected to fail. Record the failure so the claim is tested, not assumed. |
| Windows 11 laptop, Chrome or Edge | USB serial | Must pass. |
| Windows 11 laptop, Chrome or Edge | Bluetooth | Should pass. |
| MacBook, Chrome | Bluetooth and USB serial | Should pass. |
| Android phone, Chrome 148 or later, USB-C cable | USB serial | Unknown (new in 2026 per research). Nice to have. |

Which exact phone models Trevor and his group own is not recorded anywhere I could read; the table needs those names filled in before the spike is run.

**Phase 1: local-first app.** Editor (both screens), IndexedDB storage, file export and import, pack-to-card builder with shared test vectors, service worker, install prompt. Gate: create Mara Vale offline in airplane mode, reload, still there; export, wipe, import, identical.

**Phase 2: real push and pull.** Protocol module with both transports, connect and progress screens, success from box status only, after-game review. Gate: push, play on the box, pull, numbers match the box screen.

**Phase 3: fallbacks.** Capability detection, hand-off QR and link, `.tkcard` export, Bluefy guidance page. Gate: the iPhone rows of the phase 0 table pass end to end with a real edited character.

**Phase 4: sign-in and sync.** Session function, D1 tables, sync with conflict copies, account screen, delete. Gate: edit on phone, appears on laptop; edit both offline, both survive.

Sign-in is deliberately last. Trevor's brief lists sign-in as a web app feature, and this plan delivers it, but after transfer works. If he wants sign-in visible from day one, phase 4 can move ahead of phase 3 with no redesign.

**Top five risks and the cheapest experiment for each.**

| # | Risk | Cheapest experiment |
|---|---|---|
| 1 | No acceptable iPhone-alone route: Bluefy fails, costs money or disappears. | Phase 0 page on one iPhone with Bluefy. Thirty minutes once the spike firmware exists. If it fails, decide on the device Wi-Fi reserve before phase 1. |
| 2 | Browser Bluetooth is flaky across Android makers, permissions and desktop adapters. | Phase 0 table, 10 pushes per pair, on every phone at one game night. Count failures and note the permission prompts seen. |
| 3 | The play card does not fit the budget, or app and firmware disagree on bytes. | Hand-encode Mara Vale and one heavy case (a level 10 caster with 20 spell names and 6 resources) as cards on paper or in a throwaway script and measure. Then freeze test vectors in `v2/contract/`. |
| 4 | Local data loss: iOS Safari clearing storage for sites not on the home screen after about 7 days unused (known behaviour, current state unverified), a cleared browser, or an address change. | Create a character in Safari on an iPhone, leave it 8 days untouched, check. Repeat installed to the home screen. Mitigation is already designed: backup banner, export, sync. |
| 5 | Sign-in grows beyond its box: more providers, account recovery, abuse handling. | Before building, write the one-page list of what sign-in will never do. Build Google only, measure how many of the group actually sign in, and only then consider a second provider. |

Also worth one early check, though outside the top five: that the T-Display-S3's native USB appears as a serial port in Chrome while the firmware also uses USB for its console (unverified).

**Self-score (10 is best for the user or the builder).**

| Criterion | Score | Reason |
|---|---|---|
| iPhone support | 5 | No route as good as Android. Works at a table with one Chrome device present, or with a third-party browser installed. No native Safari path, and this design cannot create one. |
| Build effort | 7 | One static app, one function, one table. The two-transport protocol module and the editor's derived values are the real work. No app stores. |
| Running cost | 10 | USD 0 a month, about USD 1 with a domain, and nothing that pauses or bills on idle. |
| Offline use | 9 | Edit, push and pull with no network after first load. One point off because first load and hand-off to a fresh helper device need a connection. |
| Sign-in quality | 6 | Safe and cheap, but one provider, no end-to-end encryption, and conflict handling by duplicate copy. |

**Where a rival should beat this design:** a native-wrapped app gives iPhone real Bluetooth, and a device-hosted Wi-Fi page reaches every phone with no helper. This design's case is that it costs nothing to run, has no store review, keeps working if the server dies, and puts the hardest unknown (iPhone) into a thirty-minute test before any real build.
