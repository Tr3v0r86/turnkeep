# Turnkeep v2 web app: native wrapper plus cloud

Concept folder: `v2/webapp/native-wrapper-cloud`. Design round 1, 2026-12-24. Nothing here is built or tested. This is a specification, not code.

Evidence labels used below:

- **[brief]** comes from `v2/BRIEF.md` or the v1 review reports.
- **[lead]** comes from the outside research reports (web-derived, not re-checked by me).
- **[memory]** is my own recollection of a vendor rule or price, not checked this session. Treat as unverified.
- **[estimate]** is my arithmetic or judgement. The working is shown.
- **[assumed]** is something the shared contract must settle. `v2/contract/` was empty when this was written.

## 1. The approach in one paragraph

One TypeScript front end is built three ways: as a web app (Chrome and Edge on Android and laptops), as an iPhone app and as an Android app, the two native ones wrapped with Capacitor. All three talk to the box through one Bluetooth plugin interface, which uses the phone's native Bluetooth stack inside the apps and Web Bluetooth in the browser. Characters are stored on the device first and synced to a hosted Postgres database (Supabase) behind real accounts that exist from day one but are never required to push a character. The honest summary: this is the only approach that gives an iPhone a first-class Bluetooth path, and the price is an Apple developer account, store review, a yearly maintenance duty and the largest build of the rival set. The native wrapper earns its keep on iPhone only. Android and laptops already work from the plain web build.

## 2. Components

| Part | Choice | Why, and what it costs |
|---|---|---|
| Language and build | TypeScript, Vite | One build produces the web bundle that Capacitor also wraps. |
| UI framework | Preact (about 4 kB) with plain CSS | The app is six screens and a form. A small framework keeps the bundle small and the dependency churn low. Svelte would do equally well; pick one and do not mix. |
| Native wrapper | Capacitor 8 | Wraps the same web bundle in a WKWebView (iPhone) or Android WebView with a plugin bridge. [lead] |
| Device transport | `@capacitor-community/bluetooth-le` 8.2.0 behind our own `BoxTransport` interface | Central role on iOS, Android and web. On web it calls Web Bluetooth, so one code path serves all three. No iOS simulator support, so iPhone testing needs a real phone. [lead] |
| Transport fallback 1 | Web Serial over USB-C | Laptop Chrome and Edge. Same framing as Bluetooth. [lead] says Chrome Android 148 also supports it; unverified on a device. |
| Transport fallback 2 | File export and import (`.turnkeep.json`) | Always works. Lets a friend on an unsupported browser send the sheet to someone who can push it. |
| Transport fallback 3 | Demo box (in-app simulator of the receive side) | No hardware needed. Required anyway so a store reviewer with no box can exercise the app (section 12, risk 2). |
| Web hosting | GitHub Pages (v1 already deploys there) | Free, HTTPS, static. Cloudflare Pages is an equal substitute. |
| Offline shell (web) | Service worker, installable PWA | Web build opens and edits with no network after first load. Native builds bundle all assets, so they are offline by construction. |
| Local storage | IndexedDB (one small wrapper library, for example `idb`) | Source of truth on each device. Holds characters, session logs and a sync outbox. |
| Cloud database | Supabase Postgres, row-level security, region Singapore | Two tables plus auth. Free tier: 50,000 monthly users, 500 MB database, pauses after 7 days idle. [lead] |
| Auth | Supabase Auth, email with 6-digit code | See section 5. |
| Outbound email | Custom SMTP provider on its free tier (for example Resend) | Supabase's built-in mailer is rate-limited to a handful of emails per hour and is meant for testing only. [memory] |
| CI | GitHub Actions: Linux runner for web and Android, macOS runner for the iPhone build | Free for public repositories. [memory] |
| Rules data | Bundled SRD 5.1 and SRD 5.2.1 name lists and tables, CC-BY-4.0 | Shipped inside the bundle so the editor works offline. Attribution text copied exactly from each SRD preamble (not captured yet). |

Not in the design: analytics, ads, push notifications, a custom server, D&D Beyond access, Wi-Fi on the box.

## 3. How the three builds differ

| | Web build | iPhone app | Android app |
|---|---|---|---|
| Bluetooth | Web Bluetooth via the plugin. Browser shows its own chooser. | CoreBluetooth via the plugin. In-app list of boxes. | Android BLE via the plugin. In-app list of boxes. |
| Works in | Chrome, Edge, Samsung Internet on Android; Chrome, Edge on Windows, macOS, Linux, ChromeOS. Not Safari, not Firefox. [lead] | iPhone and iPad | Android phones |
| Needed because | Covers Android and laptops with zero install | Safari has no Web Bluetooth. This is the whole reason for the wrapper. [lead] | Optional. Gives an in-app device list and works when the default browser is Firefox. |
| Distribution | A URL | TestFlight first, App Store later | Signed APK on GitHub Releases first, Play Store later or never |

## 4. First-run journeys

Shared assumption [assumed]: the user opens the receive window on the box with a deliberate gesture (drawn as "hold both buttons for 2 seconds"), the box shows READY with a countdown, and it advertises a "window open" flag while the countdown runs. The interface team owns the real gesture.

Step counts treat "fill in the editor" as one step. For Mara Vale the quick form is about 14 typed fields on screen 1 and about 8 choices on screen 2 [estimate, counted from `flow.svg`].

### 4.1 Android user (web build, nothing to install)

| # | Step | Can fail because |
|---|---|---|
| 1 | Open the app URL in Chrome | Default browser is Firefox: no Web Bluetooth. The page detects this and offers "Open in Chrome" or the APK. |
| 2 | Tap "Continue without an account" (or sign in: +2 steps, email then code) | Code email lands in spam or is delayed. |
| 3 | Tap "+ New character" | |
| 4 | Fill both editor screens | Player does not know a value. Every field accepts blank, which the card carries as unknown, not zero. |
| 5 | Tap "Save and push to box" | |
| 6 | On the box, hold both buttons for 2 seconds | Box asleep or battery flat. Gesture missed. |
| 7 | Tap "Connect and push", pick `Turnkeep-7C2A` in Chrome's chooser, tap Pair | Bluetooth off. On Android 11 and older, Chrome also needs location switched on to scan [memory]. Chooser lists a neighbour's box: the window flag is not visible in Chrome's own chooser, so the app checks it after connecting and refuses a closed box. |
| 8 | Watch progress, see "On the box", check the box screen | Window expired mid-way: the push aborts cleanly and the old character stays. |

**8 steps without an account, 10 with.** No store, no install.

### 4.2 iPhone user (native app)

| # | Step | Can fail because |
|---|---|---|
| 1 | Install TestFlight from the App Store (beta period only) | Friend does not want a second app. Goes away once the app is on the App Store. |
| 2 | Open the invite link, install Turnkeep | TestFlight builds expire after 90 days [memory]; a stale build refuses to open until a new one is uploaded. |
| 3 | Open the app, "Continue without an account" (or sign in: +2) | Same email risk as above. |
| 4 | "+ New character" | |
| 5 | Fill both editor screens | |
| 6 | "Save and push to box" | |
| 7 | Hold both buttons on the box | Same as Android. |
| 8 | Allow the one-time Bluetooth permission prompt | User taps "Don't Allow". The app must explain and deep-link to Settings; it cannot ask twice. |
| 9 | Tap the box in the in-app list (only boxes with an open window are selectable), "Connect and push" | iOS caches GATT tables; after a firmware change the app may see stale characteristics until Bluetooth is toggled [memory]. |
| 10 | See "On the box", check the box screen | |

**10 steps in beta (12 with sign-in). 9 once on the App Store (11 with sign-in).** That is one or two steps more than Android, all of them install friction, none of them Bluetooth friction.

### 4.3 Laptop user (web build)

| # | Step | Can fail because |
|---|---|---|
| 1 | Open the app URL in Chrome or Edge | Safari or Firefox: page says so and offers file export. |
| 2 | Sign in with email and code (2 steps) or skip | A laptop is where sync is most useful, since typing a sheet is easier on a keyboard. |
| 3 | "+ New character" or open one synced from the phone | |
| 4 | Fill the editor | |
| 5 | "Save and push to box" | |
| 6 | Hold both buttons on the box | |
| 7 | "Connect and push", pick the box in the browser chooser | Desktop has no Bluetooth radio, or Windows Bluetooth is off. Then: plug in USB-C, choose "USB cable", pick the serial port (same step count). |
| 8 | See "On the box" | USB route: a cable that only carries power. |

**8 steps without an account, 10 with.**

### 4.4 Second and later pushes

Open app, tap the character, "Push", hold buttons, confirm box: **5 steps** on every platform. The native apps remember the last box, so there is no list to pick from. The web build cannot skip the browser chooser reliably ([memory]: `getDevices()` for remembered devices is still behind a flag in Chrome), so the web build stays at 5 with one extra tap inside step 5.

## 5. Sign-in design

**Method at first release: email plus a 6-digit one-time code.** No password. The reasons are practical:

- A code typed into the app works identically in a browser tab and inside a native wrapper. A magic link needs universal links on iPhone and app links on Android to land back inside the app, which is extra store configuration and a common source of "the link opened Safari instead" bugs.
- Apple's review guideline 4.8 [memory] requires an app that offers a third-party login such as Google to also offer an equivalent privacy-preserving option, in practice Sign in with Apple. Email-only sign-in does not trigger that rule. Adding Google therefore means adding Apple too, which is why both wait for a later phase.
- Any app that lets a user create an account must also let them delete it inside the app (guideline 5.1.1(v)) [memory]. "Delete account and all cloud data" is in Settings from the first release.

**What works with no account (all of it, on one device):** create and edit characters, push to the box by Bluetooth or USB, read play state back after a game, keep session logs, export and import files, use the demo box.

**What an account adds:** the same characters on phone and laptop, a cloud copy if the phone is lost, and nothing else. No feature is held hostage to push people into signing in.

**Moving from no account to an account:** local characters are uploaded on first sign-in. If the account already holds characters, both sets are kept; nothing is merged silently.

**Sync rule:** each character has an integer `revision` that goes up on every save. A device uploads when its revision is higher than the server's and downloads when lower. If both sides changed since the last sync, the app keeps the server version and saves the local one as "Mara Vale (copy from this phone)". Crude, but it cannot lose work, and a single-player hobby tool will rarely hit it.

**Session length:** refresh tokens are kept in the platform's secure store in the native apps and in IndexedDB on the web. A player should sign in once per device, not once per game night.

## 6. Character editor scope

Manual entry is the primary and only supported input. D&D Beyond is not read, scraped or relied on [lead: no public API, terms prohibit automation]. A player with a D&D Beyond sheet open in another tab copies about 22 values across by hand.

### 6.1 What the player types

| Group | Fields |
|---|---|
| Identity | Name, species (SRD pick list or free text), class and level (one or more rows), subclass (free text) |
| Ruleset | 2014 or 2024, chosen per character |
| Abilities | Six scores |
| Proficiencies | Tick boxes for six saves and eighteen skills, with a second tick for expertise |
| Combat | Max HP, Armor Class, speed |
| Spellcasting | Casting ability, slot progression (full, half, third, pact, none, manual) |
| Resources | Any number of rows: name, max uses, comes back on short rest, long rest or manually |
| Attacks | Rows of name, attack bonus, damage text. Free text. |
| Spells and notes | Optional rows of name plus short detail, from the SRD list or typed |

### 6.2 What is derived (and always overridable)

| Derived value | Rule | Mara Vale |
|---|---|---|
| Ability modifier | floor((score - 10) / 2) | STR 16 gives +3, DEX 12 +1, CON 16 +3, INT 14 +2, WIS 10 +0, CHA 8 -1 |
| Proficiency bonus | 2 + floor((total level - 1) / 4) | Level 4 gives +2 |
| Saves | modifier, plus proficiency if ticked | STR +5, CON +5 |
| Skills, passive Perception | modifier, plus proficiency or double for expertise; passive is 10 plus | Perception ticked: 10 + 0 + 2 = 12 |
| Initiative | DEX modifier | +1 |
| Spell save DC, spell attack | 8 + proficiency + casting modifier; proficiency + casting modifier | 8 + 2 + 2 = 12; +4 |
| Spell slots | Table lookup from class levels and progression | Third caster at fighter 4: three level-1 slots |
| Hit dice | One per level, die size from class | 4 d10 |
| Max HP hint | First level maximum, then average per level, plus CON modifier per level. A hint only. | 10 + 3 x 6 + 4 x 3 = 40 |

An overridden value is stored as an override and shown with a marker, so a later level change does not silently overwrite it.

**Never derived:** Armor Class. Armour, shields, magic items, fighting styles and class features make an honest AC calculator a large project. The player types 18 and may add a note ("chain mail 16 + shield 2").

**Missing values are stored as unknown, never zero.** [brief: v1 review recommendation]

### 6.3 Content boundary

- Bundled: SRD 5.1 and SRD 5.2.1 class names, species names, spell names, slot tables, hit die sizes, skill list. CC-BY-4.0 with the required attribution statement on the About screen and in the repository. [lead]
- Not bundled: anything outside the SRD. Mara Vale's subclass shows the boundary. Eldritch Knight is not an SRD subclass [memory: both SRDs carry Champion as the fighter subclass], so the name is free text typed by the player and the slot progression is a generic "third caster" choice. Whether the third-caster rounding rule is worded in the SRD multiclassing section is unverified; if it is not, the option still works because the player can pick "manual" and type 3.
- The 2014 or 2024 flag changes: the pick lists offered, the label "race" or "species", and a `ruleset` field in the play card so the box can apply the right rest and exhaustion behaviour. It does not attempt to encode every rules difference. Example data in this document uses 2014 rules.
- No spell or feature rules text beyond a short player-typed detail line. This keeps the app small and well inside the licence.

### 6.4 Editor effort honesty

The editor is the largest single piece of work in this concept and it is identical in every rival web app concept. The native wrapper adds nothing to it and takes nothing away.

## 7. Using the shared contract

`v2/contract/` is empty today, so this section states what the app assumes and what it needs. If the contract lands differently, only the `BoxTransport` module and the card encoder change.

### 7.1 Two documents, never one

- **Play card** (app to box): the compact, read-only description of the character the box needs at the table. Identity line, ruleset, max HP, AC, saves, slot maxima, resources with reset rules, hit dice, a few attack lines.
- **Play state** (box to app): what changed during play. Current HP, temp HP, slots spent, resources spent, hit dice spent, death saves, conditions, a sequence number.

Pushing a new revision of the same character must not refill spent slots [brief]. The app therefore never sends play state. The box keeps its own play state when the card's `character_id` matches the active one, clamps it to any lowered maxima, and resets it only when the player chooses "Reset box to full" or pushes a different character.

### 7.2 Transfer sequence as the app sees it

1. Scan for the Turnkeep service UUID. Native builds read the "window open" flag from the advertisement and grey out closed boxes. The web build can only check after connecting.
2. Connect. Read the info characteristic: protocol version, box id, active `character_id` and card revision, maximum card size, chunk size.
3. Refuse politely if the protocol major version differs ("Update the app" or "Update the box").
4. Write BEGIN to the control characteristic: total length, CRC32, card revision.
5. Write the card in chunks with a sequence number, each write acknowledged. Chunk payload at most 180 bytes [lead], or smaller if the box says so. The app does not rely on a negotiated MTU.
6. Write COMMIT. The box verifies length and CRC32 over the staged bytes, then swaps the staged card in atomically.
7. Wait for the status notification: ACTIVATED, or a named failure (WINDOW_CLOSED, CRC_MISMATCH, TOO_LARGE, BAD_VERSION, STORAGE_ERROR).
8. Read the info characteristic again and confirm the active revision equals the one sent. Only then show success.

On any failure or on Cancel the app writes ABORT and the box discards the staging buffer. The previously active card is untouched at every point before step 6 completes.

### 7.3 Size and time arithmetic

- Mara Vale's play card is drawn as 842 bytes. That number is a placeholder for the drawings, not a measurement; the real size depends on the contract's encoding. My estimate for a compact binary encoding of the fields in 7.1 is 600 to 1,200 bytes for a single-class character [estimate].
- 842 bytes at 180 per chunk: 842 / 180 = 4.68, so 5 chunks (4 x 180 = 720, last chunk 122).
- A 2,048 byte budget: 2048 / 180 = 11.4, so 12 chunks.
- Each acknowledged write costs about two connection intervals. At a 30 to 50 ms interval that is 60 to 100 ms per chunk [estimate, unmeasured]. Five chunks plus BEGIN, COMMIT and the two reads is about 9 round trips, so roughly 0.5 to 1 second of transfer plus 1 to 3 seconds to connect and discover services. A 12-chunk card adds under a second.
- Conclusion: transfer speed is not a design risk at this size. Connection setup dominates. Both need measuring.

### 7.4 Authorisation

The physical button window is the authorisation. There is no pairing code and no bonding in the first release. Consequences the app handles:

- A push attempted outside the window fails with WINDOW_CLOSED and the app shows the "hold both buttons" card again.
- Reading play state back (section 8) is also gated by the window [assumed]. HP totals are not secret, but an open read would let anyone in the room identify and poll a box, so one rule for both directions is simpler to explain.
- The app does not store any secret for the box. Losing the phone gives nobody access to the box.

### 7.5 What this concept asks of the contract

1. A "window open" bit and a short box id in the advertising data, so native builds can show only pushable boxes.
2. Protocol version, limits and active card identity readable before BEGIN.
3. Named failure codes, not a single generic error.
4. The same framing over USB serial, so the Web Serial fallback reuses the encoder and chunker.
5. A set of test vectors (card bytes, expected CRC32, expected chunk boundaries) shared by firmware tests and app tests.

## 8. After-game sync back from the device

1. Player opens the app next to the box, taps "Read from box", opens the window on the box.
2. App connects, reads info and the play state characteristic. If the box's active `character_id` is not known to this app, it says so and offers to save the raw state as an unattached log.
3. App shows the review screen (`flow.svg` screen 8): start values against current values, changed rows in bold. Example: HP 40 to 23, level-1 slots 3 to 1, Second Wind 1 to 0, Action Surge 1 to 0, hit dice 4 of 4, no conditions, play sequence 58.
4. Player adds an optional note and taps "Save session log", or discards.
5. The log is written to local storage, then uploaded when signed in and online.

Rules:

- Reading never changes the box. The box is the source of truth for play state; the app is the source of truth for the sheet.
- The app never pushes play state back. If the player wants a fresh start they use a rest on the box or "Reset box to full".
- The sequence number lets the app say "nothing changed since your last read" and avoid duplicate logs.
- Session logs are history only. They do not edit the character sheet. A level-up is an edit in the app followed by a push.

## 9. Running cost

Prices are [memory] unless marked [lead]. Check each before paying.

| Item | Cost | Per month | Needed for |
|---|---|---|---|
| Apple Developer Program | USD 99 per year [lead, unverified] | 8.25 (99 / 12) | Any iPhone distribution beyond Trevor's own phone |
| Google Play developer account | USD 25 once | 0 after year one | Only if the Android app goes on Play. Not needed for the web build or an APK. |
| Supabase free tier | 0 | 0 | Accounts and sync |
| GitHub Pages and Actions (public repo) | 0 | 0 | Web hosting and builds |
| SMTP free tier | 0 | 0 | Sign-in code emails |
| Custom domain (optional) | about USD 12 per year | 1.00 | Nicer URL and sender address |

**Totals:** web only, USD 0 per month. With iPhone, USD 8.25 per month. With iPhone and a domain, USD 9.25 per month. The only item that would change the picture is Supabase Pro at USD 25 per month [memory], which nothing in this design needs.

Capacity check [estimate]: a full character sheet as JSON is about 10 kB and a session log about 1 kB. One player with 3 characters and 50 logs uses 3 x 10 + 50 x 1 = 80 kB. The 500 MB database holds 500,000 / 80 = 6,250 such players. Not a constraint.

### Free-tier traps

1. **Supabase pauses a free project after 7 days with no activity** [lead]. A hobby app with a fortnightly game will hit this. Mitigation in the design: the app is local-first, so a paused database only blocks new sign-ins and sync, never editing or pushing. A weekly scheduled GitHub Action makes one trivial query to keep it awake.
2. **GitHub disables scheduled workflows in a repository with no commits for 60 days** [memory]. The keep-alive then stops silently and trap 1 returns. Mitigation: the app shows "Sync is asleep, your characters are safe on this device" and the maintainer gets the failure by email.
3. **Supabase's built-in email is for testing only** and limited to a few messages per hour [memory]. Sign-in appears to work in development and fails at a table of five friends. Custom SMTP from day one.
4. **Free SMTP tiers have daily caps** (100 per day is typical [memory]). Fine at this scale; an abuse burst could exhaust it. Supabase's own per-address rate limit stays on.
5. **The Apple fee is recurring.** If it lapses, the App Store listing and TestFlight builds stop being available, although installed App Store copies keep running [memory]. Individuals are not eligible for the fee waiver that non-profits can get [memory].
6. **TestFlight builds expire after 90 days** [memory]. Staying in beta means a rebuild at least every quarter.
7. **Free Apple ID signing lasts 7 days** and only on the developer's own devices [memory]. Good for the spike, useless for friends.
8. **Google Play requires new personal accounts to run a closed test with 12 testers for 14 days before production** [memory; the number has changed before]. This is why the Android plan starts with the web build and a GitHub APK.
9. **Both stores force yearly updates.** Apple requires builds made with the current Xcode and SDK from roughly each April; Play requires a recent target API level or the app stops being offered to new devices [memory]. Budget one evening a year minimum even if nothing else changes.

## 10. Privacy

- **Collected with an account:** email address, character sheets, session logs, timestamps. Nothing else.
- **Collected without an account:** nothing leaves the device.
- **Never collected:** location, contacts, advertising identifiers, analytics events, crash telemetry (the first release has none; if added later it is opt-in).
- **Bluetooth permissions:** Android 12 and later uses `BLUETOOTH_SCAN` with the "never for location" flag and `BLUETOOTH_CONNECT`, so no location permission is requested. Android 11 and older must request location to scan; the app explains why. iPhone shows one Bluetooth usage prompt with a plain-language reason string.
- **Access control:** every row carries the owner's user id and row-level security allows only that user to read or write it. The public client key shipped in the app is designed to be public; security rests on those row policies, so they get their own tests (two accounts, each tries to read the other's rows).
- **Data location:** Supabase Singapore region, the closest to Bangkok. Friends elsewhere get the same region.
- **User controls:** export everything as JSON, delete one character, delete account and all cloud rows, all inside the app.
- **Box identity:** the short box id is stored locally to label "on box Turnkeep-7C2A". It is synced with the character so the laptop shows the same label; it identifies a piece of plastic, not a person.
- **Store paperwork:** both stores require a hosted privacy policy and a data-collection declaration. Honest answers here are short: email for account, user content for app function, not linked to tracking.
- **Children:** the app is not directed at children. Friends' kids using it should use no-account mode, which collects nothing.

## 11. Build phases

Evening counts are [estimate] for one hobby developer with an AI pair, and exclude the firmware side.

### Phase 0: vertical slice (3 to 5 evenings, plus firmware receiver from the firmware team)

One screen, one button, a hard-coded Mara Vale play card, the real `BoxTransport` module, the real chunking and CRC. No editor, no accounts, no styling. Before any app code exists, the receiver is first exercised by hand from a generic Bluetooth inspector app on each phone (for example nRF Connect or LightBlue), which costs nothing and separates firmware faults from app faults.

Named pairs, each must pass:

| Pair | Phone or computer | Runtime | Route |
|---|---|---|---|
| A | Android phone, Android 13 or later | Chrome | Web Bluetooth |
| B | Same Android phone | Capacitor debug APK | Native Bluetooth |
| C | iPhone, iOS 17 or later | Capacitor build signed with a free Apple ID from Xcode | Native Bluetooth |
| D | Windows 11 PC | Chrome | Web Bluetooth |
| E | Windows 11 PC | Edge | Web Bluetooth |
| F | MacBook | Chrome | Web Bluetooth |
| G | Windows 11 PC | Chrome | Web Serial over USB-C |
| H | One friend's phone, any model | Whichever of A or C applies | As above |

The exact phone models are unknown to me and must be filled in by Trevor. Pair C needs a Mac with Xcode.

Pass criteria per pair: 20 pushes in a row with 0 wrong activations; 3 deliberate interruptions (walk out of range, kill the app, let the window expire) each leave the old character active; median push time recorded. Expected under 4 seconds [estimate]; the recorded number replaces the estimate.

**Exit decision:** if pair C fails or is flaky, this concept loses its only advantage and should be dropped in favour of a web-only rival. If pairs A, D, E and F pass but B adds nothing, the Android wrapper is cut from scope.

### Phase 1: editor and local storage, web only (8 to 12 evenings)

Both editor screens, derivations with overrides, SRD lists, IndexedDB, file export and import, push, read back, session log, demo box. Deployed to GitHub Pages. Usable by Android and laptop players with no account.

### Phase 2: accounts and sync (5 to 8 evenings)

Supabase project, two tables, row policies with tests, email code sign-in over custom SMTP, sync with the revision rule, account deletion, keep-alive job, privacy page.

### Phase 3: iPhone app on TestFlight (3 to 5 evenings, plus review waits)

Paid Apple account, bundle id, signing in CI, permission strings, icons, safe-area fixes, demo-box path documented for the reviewer with a short video of the real box, beta review for external testers, invite link to friends.

### Phase 4: optional store presence (2 to 4 evenings each)

App Store listing; signed Android APK on GitHub Releases; Play Store only if someone asks for it; Sign in with Apple and Google together.

**Total to phase 3: 19 to 30 evenings** (3 + 8 + 5 + 3 = 19; 5 + 12 + 8 + 5 = 30). Ongoing: about one evening per quarter while on TestFlight, one forced update per year per store.

### Smallest shippable version

Phases 0 to 3 with everything optional removed:

- Web build on GitHub Pages for Android and laptops.
- iPhone build on TestFlight by invite link.
- Email-code sign-in, optional, with sync of characters only (session logs stay local in this cut).
- Two editor screens, single-class characters, no skills grid, no spell list.
- Bluetooth push and read back. USB and file fallbacks included because they are small once the encoder exists.
- No Android native app, no App Store listing, no Play Store, no social sign-in.

Cost of that cut: USD 99 for the first year and 19 to 30 evenings. If "accounts from day one" were relaxed to "accounts in the second release", phase 2 moves after phase 3 and the first iPhone push happens about 5 to 8 evenings sooner. That is Trevor's call; this concept as briefed keeps accounts in.

## 12. Top five risks and the cheapest experiment for each

| # | Risk | Why it matters | Cheapest experiment |
|---|---|---|---|
| 1 | Chunked writes from the Capacitor plugin to the box are unreliable on iPhone or on some Android phones | The whole concept exists for iPhone Bluetooth | Phase 0 pair C and pair B. Before that, 30 minutes with a free Bluetooth inspector app writing the chunks by hand to the firmware receiver. Cost: nothing but time, and a Mac for pair C. |
| 2 | Apple review rejects or stalls the app: reviewer has no box, the app looks like a thin web wrapper (guideline 4.2), account deletion or privacy answers incomplete | A rejection loop can cost weeks, and the fee is already paid | Submit a deliberately thin build for TestFlight external beta review right after phase 0, with the demo box and a 30-second video of the real box. Learn the objections for USD 99 before building the rest. |
| 3 | Maintenance outlasts enthusiasm: yearly SDK deadlines, 90-day TestFlight expiry, certificate renewals, Capacitor and plugin major versions | A hobby project that misses one deadline silently loses its iPhone users | Time one full release from a clean clone using only CI and written steps. If it takes more than 2 hours or needs undocumented clicks, fix the pipeline or drop the wrapper. Repeat once after 90 days. |
| 4 | Cloud sign-in fails at the table: database paused, code email late or in spam | First impression for friends; "sign in" was an explicit ask | Create the Supabase project, leave it untouched for 8 days, then open the app and record exactly what the user sees. Send 10 codes each to Gmail, iCloud and Outlook addresses and record arrival times. |
| 5 | One transport interface, three behaviours: browser chooser against in-app scan, no advertisement data on web, Windows or macOS pairing prompts, the single plugin being a community project that could go unmaintained | Bugs that appear on one platform only; a stalled plugin blocks OS upgrades | Run the identical phase 0 script on all eight pairs and write down every difference. Keep all plugin calls inside `BoxTransport` (one file) so the plugin can be replaced. Check the plugin's last release date and open issue count before committing. |

Risks deliberately not in the top five: transfer speed (section 7.3 arithmetic says it is fine), database capacity (section 9), SRD licensing (clear, if the attribution is copied exactly).

## 13. Self-score

10 is best in every row. For build effort, 10 means least work. For running cost, 10 means free.

| Criterion | Score | Reason |
|---|---|---|
| iPhone support | 9 | Native Bluetooth inside a normal app; the only rival route that needs no third-party browser and no network switching. One point off for install friction during the TestFlight period and for review risk. |
| Build effort | 3 | Three build targets, two signing systems, a cloud back end and store paperwork on top of the same editor every rival must build. 19 to 30 evenings to the smallest cut. |
| Running cost | 6 | USD 8.25 per month, all of it the Apple fee, and it never ends. Infrastructure itself is free. A web-only rival scores 10 here. |
| Offline use | 8 | Native apps are fully offline for editing and pushing; the web build is an installable offline PWA. Two points off because first sign-in and sync need the network, and a paused database degrades sync without warning. |
| Sign-in quality | 7 | Real accounts, passwordless, cross-device, in-app deletion, never required. Points off for email-code friction, no Apple or Google sign-in at first, and dependence on email deliverability. |

**Where this concept should lose:** if Trevor and his friends mostly carry Android phones, or if an iPhone user is content to push from a laptop or borrow an Android phone once per level-up. A character is pushed a handful of times per campaign, so the native wrapper buys convenience on rare events at a permanent yearly cost.

**Where it should win:** if any regular player at the table has only an iPhone and no laptop to hand, nothing else in the rival set gives that player a clean, repeatable push.

## 14. Open questions for Trevor

1. Which exact phones are at the table (yours and your friends')? Phase 0 needs model names, and the iPhone count decides whether the wrapper is worth USD 99 a year.
2. Is USD 99 a year, indefinitely, acceptable for a hobby open-source project?
3. Is a Mac with Xcode available for iPhone builds, or must all iPhone builds come from CI?
4. Must sign-in exist in the very first release, or may it arrive one release after the first working push?
5. Is TestFlight by invite link enough for friends, or do you want a public App Store listing?
