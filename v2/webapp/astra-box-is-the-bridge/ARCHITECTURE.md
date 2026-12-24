# Astra web app: The Box Is the Bridge

## 1. Architecture

Give Turnkeep its own temporary Wi-Fi network and a tiny setup website served directly from the box. The public web app handles sign-in, character preparation and saving. Android users push directly over Bluetooth. iPhone users download their reviewed character, join the box's Wi-Fi and upload it through Safari. Both routes use the same character file, validation rules and activation protocol. Friends can skip registration and enter their character directly on the box's website. Everything needed to play remains on the device.

| Component | Proposal |
|---|---|
| Front end | Mobile-first HTML, CSS and JavaScript. Share the editor and validator between public and device builds. |
| Hosting | Existing GitHub Pages site plus compressed setup assets embedded in firmware. |
| Auth | Google sign-in with consent to store character files in the user's private Drive application folder. Guest mode available. |
| Storage | User-owned Drive files, downloadable JSON backups and device flash. No Turnkeep database. |
| Primary transport | Bluetooth LE through Web Bluetooth where supported. |
| iPhone and fallback | ESP32-S3 temporary Wi-Fi access point with a local HTTP setup page. |
| Recovery | Desktop USB serial using the same transfer protocol. |

The architectural advantage is independence. The box can accept a new character even if Turnkeep's public website disappears. The price is a more complicated iPhone journey and additional firmware.

## 2. First run

Each numbered row represents one user action or decision. Both journeys assume a new character and successful sign-in.

| Step | Android, Chrome | iPhone, Safari | Failure point |
|---|---|---|---|
| 1 | Scan public setup QR | Same | Camera or internet unavailable |
| 2 | Sign in with Google | Same | Consent refused or account unavailable |
| 3 | Enter stats manually | Same | Missing or unsupported fields |
| 4 | Review and save | Review and download to Files | Storage quota or download confusion |
| 5 | Hold both device buttons and choose Bluetooth | Hold both buttons and choose Wi-Fi | Wrong mode or timeout |
| 6 | Tap Connect and select Turnkeep | Scan device Wi-Fi QR and join | Bluetooth permission or Wi-Fi join failure |
| 7 | Tap Send | Open `http://192.168.4.1` in Safari | Disconnect or phone abandons network |
| 8 | Confirm character on box | Choose downloaded file and upload | Invalid pack or file unavailable locally |
| 9 | Finished | Confirm character on box | Replacement declined |

**Android takes eight steps. iPhone takes nine.** Confirmed activation returns the box to its character screen and shuts down the radio.

The iPhone handoff is deliberately explicit. A public HTTPS page cannot be assumed to reach a local HTTP device reliably. Safari opens the device-hosted page independently. No cloud credentials enter that page.

For a friend's phone without internet, start at step 5, join Wi-Fi and use the embedded manual editor. The same route rescues Android users whose Bluetooth connection fails.

## 3. Transfer and firmware

**Authorisation.** Physical button entry opens a two-minute setup window. Wi-Fi generates a fresh random WPA2 password displayed as a QR code. Bluetooth requests authenticated pairing with a displayed passkey. Permit one client. Require physical confirmation showing character name, level and replacement consequences before activation. Browser pairing behaviour remains untested.

| Operation | BLE GATT characteristic | Local HTTP |
|---|---|---|
| Capabilities and active revision | Status, read/notify | `GET /status` |
| Begin transfer | Control, write | `POST /begin` |
| Transfer bytes | Data, write with response | `PUT /chunk` |
| Validate and request activation | Control, write | `POST /commit` |
| Export counters | State, read | `GET /state` |
| Cancel | Control, write | `POST /abort` |

`BEGIN` declares version, transfer ID, character ID, expected active revision, byte count and SHA-256 digest. Reject unsupported versions, stale revisions and oversized files immediately.

BLE frames carry a sequence number, offset and payload. Start with small frames compatible with the negotiated connection, increasing up to 244 bytes total where verified. HTTP uses 1,024-byte chunks. Acknowledge the next expected offset and accept identical retries.

Write only to the inactive flash slot. Re-read, verify SHA-256, parse and validate. Prepare a corresponding counter snapshot. After physical approval, commit one generation-tagged activation record referencing both. Keep redundant checksummed records. Boot selects the newest complete, valid generation. Disconnects, malformed files and interrupted writes leave the previous generation usable.

**Firmware budget.** All additions below are estimates requiring measurement.

| Addition | Flash | Working RAM |
|---|---:|---:|
| NimBLE, Wi-Fi SoftAP and HTTP server | 600–1,200 KiB | 80–180 KiB |
| Compressed editor and QR support | 60–180 KiB | 8–24 KiB |
| Bounded JSON parser, validation and transfer | 40–100 KiB | 32–96 KiB |
| Two pack slots and state journal | 192 KiB | 4–12 KiB |

Expand the existing 3 MiB factory partition to 5 MiB. Allocate two 64 KiB pack partitions and 64 KiB for state. Retain NVS and PHY partitions. Use PSRAM for parsing and editor buffers. Internal RAM headroom is unknown. Run one radio mode at a time.

## 4. CharacterPack v2 and operating cost

**The largest contract risk is character identity.** `setup.js` derives identity from name and level. `dev.py` derives generation solely from that identity. A level-up can accidentally become a different character, while an edited character can retain its old generation.

Assign an immutable UUID at creation, an explicit pack revision and a separate session-state revision. Keep permanent definitions separate from mutable counters.

| Compact UTF-8 JSON budget | Bytes |
|---|---:|
| Identity, revision, combat, six ability scores and save modifiers | 768 |
| Spell-slot maxima by level 1–9, separate pact slots | 256 |
| Eight named resources with stable IDs, maxima and short/long/manual reset rules | 1,024 |
| Hit dice by die size and recovery rules | 256 |
| Actions, spells, checks and reference text | 12,800 |
| Structural allowance | 1,280 |
| **Maximum pack** | **16,384** |
| Separate session state | **2,048** |

Session state includes HP, temporary HP, remaining slots, resources, hit dice, death-save successes and failures, active conditions and exhaustion.

Mara's compact v1 sample measures 1,350 bytes. The existing schema permits 131,072 detail characters alone. Enforce a total encoded-byte ceiling and show overages before transfer. Never truncate silently.

Use shared acceptance fixtures across JavaScript, Python and firmware. Resolve existing validator disagreements over version syntax and duplicate entry IDs. Require review when migrating v1's undifferentiated spell slots.

**Monthly target is US$0** for hobby use, assuming existing static hosting and free Google API allowances. Current quotas and pricing are unknown. Traps include OAuth consent verification, testing-user restrictions, API limits and users exhausting Drive storage. Guest mode and file export remain independent of those services.

## 5. Three experiments before committing

| Risk | Cheapest decisive experiment |
|---|---|
| iPhone Wi-Fi friction kills adoption | Serve a single upload form from the existing board. Have five iPhone owners transfer a local file unaided. Reject the route if fewer than four succeed within two minutes. |
| Radios exhaust internal RAM or battery | Build a minimal dual-mode firmware alongside the existing display. Measure minimum free internal heap, peak current and 20 consecutive transfers. Reject if unstable or supply voltage collapses. |
| Updates corrupt live play | Run the same valid, malformed, oversized and level-up fixtures through all validators. Interrupt power throughout activation. Require zero lost previous characters and zero silent counter resets. |

**Recommendation:** run the iPhone experiment first. It determines whether the principal advantage of this architecture survives contact with an actual player.