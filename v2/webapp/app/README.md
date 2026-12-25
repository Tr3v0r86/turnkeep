# Turnkeep web app

Edit a character, see the box screen, and send it to the box. Plain ES modules, no packages, no build step. Node 24 for the server and tests.

## Run

```
cd v2/webapp/app
node tools/serve.mjs
```

Open http://localhost:8080 in Chrome or Edge (`npm start` does the same; `node tools/serve.mjs 9000` picks another port).

## Test

```
npm test
```

The tests read the golden vectors in `../../contract/vectors/` and, for one comparison, the reference device in `../../contract/tools/`. The Bluetooth and serial transports are tested against fakes only.

## After changing a shipped file

```
node tools/stamp.mjs
```

It writes a hash of the files into the cache name in `sw.js`; `npm test` fails until you do. The service worker serves one whole version from its cache, never a mix, so an edit shows only after the stamp, and then once every tab of the app has been closed. While editing, tick "Update on reload" in the browser's developer tools (Application, Service workers).

## Try it with no hardware

1. Characters, "Add example (Mara Vale)", then "Send to box".
2. Open the app with the developer switch, `?dev=1` (http://localhost:8080/?dev=1); without it the Simulator tab and button are hidden. Choose "Simulated box". A pretend box appears below.
3. Press "Open window" on it. The transfer runs and the box screen shows Mara Vale.
4. Press "Take 7 damage", open the editor, change max HP to 48, send again and open the window again. The damage is kept.
5. "Reset to Mara mid-session", then send with "Start fresh" ticked. The box asks; press "Hold plus".
6. The Box page reads play state back and brings back the previous character. It uses the same simulated box.

For a drop and resume, choose "20 byte frames" and press "Drop link" while the bar is moving.

## Round 3 features

- Box page: party code (the app derives the key; the code never reaches the box) and "This box is for: a player / the DM".
- Editor: portrait (crop, 128 x 128, sent with the next send), "Level up", "Last session" from the box's log, "Print card".
- A box with older firmware still takes the sheet; the app says which feature needs an update.
- The level-up tables are numbers from memory: check them against SRD 5.1 before release.

## Backup file

"Back up all" (or "More", "Export backup" for one character) downloads a `.turnkeep.json` file; "Import file" reads it on another device. The whole file is checked before anything is saved. For a character already there, the higher revision wins. If the file replaces one that differs, the replaced one is kept as a copy; a losing file is copied only if it had changes never sent. Equal revisions with different contents ask. The line above the list says when "Back up all" was last tapped.

## Publishing

`.github/workflows/pages.yml` publishes the product page in `site/` to GitHub Pages on a push to `v2`, with this folder copied under it as `app/` (minus `test`, `tools` and `PLAN.md`), so the app is served at `https://trevorcardozo.com/turnkeep/app/`. All paths are relative, and the service worker's scope is the `app/` folder. Before the first push, the repository owner must:

- add `v2` to the branches allowed by the `github-pages` environment (Settings, Environments), or the deploy is refused;
- confirm that the v2 page replaces v1 at `https://trevorcardozo.com/turnkeep/`;
- disable or change the publish workflow on `main`, or any later push there puts v1 back.

Browser storage belongs to the whole `trevorcardozo.com` origin, so other pages on that domain can reach it.

## With a real box

Not yet run against any hardware. See "Unverified".

- Bluetooth: tap Bluetooth, then on the box hold both buttons until the rest sheet shows, let go, hold both again. Pick `Turnkeep-XXXX` with the digits on the screen.
- USB: "USB cable" appears in browsers that have Web Serial.
- Web Bluetooth and Web Serial need HTTPS or `localhost`. A phone opening `http://<computer address>:8080` will not work, and this server listens on 127.0.0.1 only. For Android, use Chrome USB port forwarding (`chrome://inspect`, forward 8080) so the phone sees `localhost`, or put the folder on any static HTTPS host.
- A push asks first when the box holds a newer revision than the sheet here, also after you have read it. Reading saves the play state only; it does not copy the box's sheet over yours.
- "Check the box" means the last step was sent and no reply came back, and the app could not find out what the box did. Look at the box, or read it from the Box page. Do not press "bring back" again before looking: a second rollback undoes the first.
- A Bluetooth connect that does not finish is abandoned after 20 seconds, and Cancel abandons it at once.
- Safari and Firefox cannot send. They can edit, and a hand-off link or file moves a character to a browser that can.
- Stored characters belong to the web address. A different host or port is a different, empty store. Use "Back up all" before moving.
- Offline use and install need one visit first. After that the service worker serves the app with no network.

## Layout

| Folder | Content |
|---|---|
| `src/core` | CBOR, pack and play codecs, CRC32, frames, COBS, rest and reconcile rules, text |
| `src/link` | Transfer client, journeys (push, read, rollback), Bluetooth, serial and simulator transports |
| `src/sim` | The simulated box (receiver side of the protocol, written from the contract) |
| `src/model` | Character record, derived values, level-up, session summaries, files, IndexedDB |
| `src/ui` | Screens and the 170 x 320 preview |

There are no accounts. A backup file moves characters between devices.

## Test harness for the firmware

`createClient(transport, {clock, onLog})` in `src/link/client.js` runs in Node. A transport is `{kind, name, open(), close(), write(frame), onFrame, onClose}` carrying unwrapped frames; `write` rejects when closed and `open` must work again after a drop. `test/scripted.js` (`directLink`) is a small example over an object with `connect`, `disconnect` and `receive`. For a serial byte stream use `wrap` and `Unwrapper` from `src/core/cobs.js`.

## Behaviour to match in the firmware

- Main screen: a pool with more than 5 uses is drawn as `left/max` instead of pips. Pool pages use pips up to 8. The contract does not say this.
- The box must take no button input that changes play state while a push is arriving or a prompt is up (protocol 3.3). The simulated box ignores damage then.
- The preview labels hit dice "Hit dice", or "Hit d10" when there is more than one size; the rest sheet then lists each size as "d10".
- The preview draws idle screens only: no pending numbers, toasts, undo history, battery gauge or dimming. The simulated DM board is always empty.

## Unverified

- Bluetooth radio, chooser behaviour, MTU: never run.
- USB serial: never run, including whether opening the port resets the board.
- Whether a real browser abandons a pending Bluetooth connect when asked, and how long it would otherwise wait.
- The SRD 5.1 attribution on the About page was not compared with the official PDF. Its opening matches a third-party copy (5thsrd.org/license); the rest is from memory. Check it before any public release.
- "Eldritch Knight" (the example character, named by the contract) is, as far as is known, not an SRD 5.1 subclass. Decide before any public release.
- Portrait colours, the party code, the DM role and the session log against a real box; the print card on paper.
- PWA install, the clipboard link, a screen reader, a full keyboard pass, measured contrast, Safari and Firefox.
- Any behaviour of the real box, and any Android phone.
- The simulated box does not model flash writes, power loss, storage errors, the low battery check or button timing on the prompt.
- The 2024 rest preset values.

## Contract questions

The code follows the contract and the choices in `contract/vectors/OPEN-QUESTIONS.md`.

1. Protocol 3.2 says that after agreeing to replace a newer sheet the host uses a `rev` above the box's, but not what to do when the box holds the same `rev` with other bytes. The app raises the revision when the box moved since it last saw it, or refused a BEGIN with `E_REV_CONFLICT`. On a first meeting with equal revisions it sends the same number, so an identical sheet stays a no-op; if the bytes differ the box prompts (reason bit 3).
2. VECTORS 6.1 says firmware 0.0.0 while the hex carries 2.0.0 (already Q1). The simulated box reports 2.0.0.
3. Pack 3.1 does not say whether pushing a PLAY with `seq` 0 is valid. The app never pushes PLAY.
