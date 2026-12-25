# Contract tools

Dependency-free Node (ES modules) reference implementation of the v2 contract. Tested with Node 24.

```
node gen-vectors.mjs          # write ../vectors/ (refuses if any reference value fails)
node gen-vectors.mjs --check  # fail if a file on disk differs
node check-vectors.mjs        # regenerate, compare byte for byte, round-trip and replay everything
node test-session.mjs         # behaviour of VECTORS.md 6.4 without golden files
```

| File | Content |
|---|---|
| `cbor.mjs`, `crc32.mjs` | Deterministic CBOR profile, CRC32 |
| `pack.mjs` | PACK, PLAY and BUNDLE encode, decode and validation |
| `rules.mjs` | KEEP reconciliation, rest, fixed arithmetic |
| `frames.mjs` | Frame codec, COBS serial wrap |
| `party.mjs`, `log.mjs`, `portrait.mjs` | Beacon seal and open (Node crypto), session log and summary, portrait object; each also holds its vector content |
| `device.mjs`, `host.mjs` | Reference receiver and sender state machines |
| `fixtures.mjs`, `cases.mjs`, `transcripts.mjs`, `ledger.mjs`, `build.mjs` | Vector content and reference checks |

## Where the Ledger states come from

`ledger.mjs` reads `../../ui/prototype/index.html`, takes the text of its `<script>` up to the line `var KEYMAP =` (everything after it touches the DOM and the clock) and runs that text unchanged in a `node:vm` context. Each scenario calls the prototype's own `TK.run('ledger', ...)` and takes a snapshot in `onStep` at every edge and checkpoint time. No filter or reducer logic is rewritten here. The only conversion is remaining counts to spent counts. The prototype is never modified, so a change to it shows up as a `differs:` line in `--check`.

L40 is an exception: the prototype ignores a chord hold on the rest sheet, so from t = 3200 the generator sets `view` to `link` by hand. Its other fields still come from the prototype. L41 and L50 to L62 are written out by hand in the `HAND` table.

## Limits of the reference device

`new Device({ old: true })` is a box from before round 3 (no PARTY, SETUP, object 4 or 5); setting `failStore` makes the next PARTY, SETUP or portrait write fail. The device logs only the new-sheet entry, since play events come from buttons.

In memory only: flash write order, power loss, storage errors, the low battery check, the 30 s no-HELLO timer, the 120 s session idle timer, the 10 minute window limit, sender-side ACK retries and the both-hold cancel on the device are not modelled. The prompt is answered by method calls, so button timing on the prompt is not modelled. None of this has run against a radio, a board or a browser.
