# Turnkeep web app: build plan

Precedence: `../../contract/`, its `vectors/OPEN-QUESTIONS.md`, `../REVIEW.md`, `../local-first-pwa/ARCHITECTURE.md`. Write only in `v2/webapp/app/`. No git, LF only, no em or en dashes.

Stack: plain ES modules, JSDoc types, `node --test` on Node 24.

## 1. Files

- `index.html app.css manifest.webmanifest sw.js icons/` (PNG 192, 512, maskable 512)
- `fonts/`: Plex Sans Regular and Bold, Plex Mono Bold from `firmware/tools/fonts/`, plus `LICENSES/IBM-Plex-OFL.txt`
- `package.json`: `"type":"module"`, zero dependencies, scripts `start test icons`
- `README.md` (section 7); `tools/serve.mjs` (127.0.0.1:8080, right MIME types, no path escape); `tools/make-icons.mjs` (`node:zlib`)
- `src/core/`: `bytes.js crc32.js cbor.js pack.js text.js rules.js frames.js cobs.js`
- `src/link/`: `client.js flow.js errors.js ble.js serial.js sim-transport.js`
- `src/sim/box.js`
- `src/model/`: `character.js derive.js files.js store.js account.js`
- `src/ui/`: `main.js list.js editor.js push.js box-panel.js preview.js about.js dom.js`
- `test/*.test.js`, `test/scripted.js`

`core`, `client.js`, `flow.js`, `errors.js`, `sim` and `model` (except `store.js`) are pure: no DOM, `Buffer`, clock, timers or randomness unless injected. Only tests may import `contract/tools/`.

## 2. Core interfaces

```ts
bytes:  toHex(u8); fromHex(str); equal(a,b); concat(...u8); toBase64Url(u8); fromBase64Url(str)
crc32:  crc32(u8): uint32
cbor:   encode(value): u8; decode(u8,{maxDepth=4}): value   // maps are Map; throws PackError('E_DECODE',0)
pack:   class PackError extends Error {code; detail}        // pack, play: canonical JSON
        encodePack(pack): u8; decodePack(u8): pack; validatePack(pack)   // 2.7 order
        encodePlay(play): u8; decodePlay(u8,activePack): play
        encodeBundle(packBytes,playBytes): u8; decodeBundle(u8): {pack,packBytes,play}
        freshPlay(pack,seq); canonPlay(play); fullPlay(play)
text:   normaliseText(s): s; charCount(s)   // code points
rules:  RULES_2014; RULES_2024; reconcile(oldPack,play,newPack): {state,lossy}
        rest(pack,play,'short'|'long'); arithmetic(pack,play,verb,n)
        apply(pack,play,action): {expect,lossy?}   // seq + 1 only if changed
frames: T; E; ERROR_NAME; encodeFrame(typeName,txn,fields): u8
        decodeFrame(u8): {type,txn,...fields} | {error:'E_BAD_FRAME',typeByte,txn}
cobs:   wrap(frame): u8; class Unwrapper {push(u8): frames[]}
```

Frame field names are those of `contract/tools/frames.mjs`.

## 3. Link interfaces

```js
/** Transport: {kind:'ble'|'usb'|'sim',name:string|null,open(),close(),write(frame),
 *  onFrame:(u8)=>void,onClose:()=>void}. First three return promises.
 *  Frames are unwrapped. open() works again after a drop with no user gesture.
 *  write() rejects when closed. */
/** Clock: {now(),setTimeout(fn,ms),clearTimeout(id)} */
createClient(transport,{clock,onLog}={}): Client
Client.open(); Client.close()
Client.hello(): HelloAck  // resets txn; may throw ProtocolMismatch
Client.stat(): StatAck
Client.push({object=1,flags=0,bytes,expectRev,baseSeq=0,onProgress,onPrompt,hooks})
   -> {rev,seq,unchanged}  // onProgress(offset,total),onPrompt(reasons,seconds)
Client.getObject(object): {bytes,rev,seq}
Client.rollback({onPrompt}): {rev,seq}
Client.cancel(mode)  // 'discard'|'suspend'; safe inside onProgress
Client.bye()
```

`errors.js`: `DeviceError{code,name,detail,txn}`, `LinkLost`, `ReplyTimeout{stage}`, `Cancelled{mode}`, `ProtocolMismatch{what,got}`, `playerMessage(err) -> {title,body,retry}` for all 21 codes and unknown ones. Failures before activation say the old character is still on the box; a lost COMMIT reply says to check it.

Client rules:

1. One operation at a time; writes are serial.
2. Match replies by type and `txn`; ignore strays. ERROR with the operation's `txn` rejects it.
3. Section 3.9 host timers. A repeated frame is byte-identical. A second COMMIT silence gives `ReplyTimeout('commit')`.
4. DATA: start at `next_offset`, fill to `frame_max - 4`. Keep `acked` and `offset`. After each awaited write, handle queued frames before the next write. Wait when `ceil((offset - acked)/chunk) >= ack_every` or at the end. Status 1 sets both to its `next_offset`. ACK silence for 3 s: rewind to `acked`, at most twice, then ABORT suspend and `ReplyTimeout('data')`.
5. Reject `ack_every` 0 or an offset beyond what was sent (except in BEGIN_ACK).
6. Cancel is checked before each DATA write and wakes any wait: send ABORT, await ABORT_ACK, throw `Cancelled`. If COMMIT_ACK arrives first, the push succeeded; return it.
7. `getObject`: receiver rules 2.5, `ack_every` 8, length within the cap; on bad CRC, ABORT 0 and one retry.
8. After `txn` 255, `hello()` before the next transfer.
9. `hooks`, tests only: `{skipOnce:offset, flipByte:index}`.

```js
// flow.js
decide({stat,cid,remembered}): {expectRev,question:null|{kind,boxRev,lastSeen}}
pushCharacter({client,character,saveCharacter,boxes,reset=false,confirm,onEvent,clock}): {rev,seq,unchanged,play|null}
readBox({client,boxes,onEvent,clock}): {packBytes,pack,play,epoch}
```

`decide`: empty box gives 0, no question. Different `cid`: `other_character`. Box `rev` above the sheet's published `rev`: `newer_sheet`. Same `cid`, nothing remembered for this `epoch`: `unseen_sheet`. Remembered `rev` differs: `rev_moved`. `expectRev` is always `stat.rev`. False from `confirm(question)` sends BYE and throws `Cancelled`.

`pushCharacter`:

1. open, hello, stat. If `link` is 0, emit `window_closed` and repeat HELLO every 1000 ms until 1 or cancelled, then stat.
2. `decide`, `mintPack`, save the character, then push.
3. `LinkLost`, or `ReplyTimeout` before commit: up to 3 reconnects (500, 1000, 2000 ms), hello, stat, same bytes. The device resumes.
4. Reply lost after COMMIT: reconnect, hello, stat. Landed only if box `cid` and `rev` equal the pushed ones and did not before; `seq` alone proves nothing. Else push again as in 3. While the answer is unknown the error carries `outcomeUnknown`. A lost ROLLBACK reply is settled by STAT and never repeated.
5. `E_REV_CONFLICT`: stat, `decide` with question forced, remint if needed, at most twice. `E_CRC`, `E_LENGTH`, `E_BAD_STATE`, `E_TIMEOUT`: stat, one automatic retry. `E_NOT_AUTHORISED`: back to step 1. Others are final.
6. Success: remember the box, best-effort `getObject(2)` (failure ignored), BYE, close.

Events: `{type:'opening'|'connected'|'window_closed'|'sending'|'prompt'|'reconnecting'|'reading'|'done', ...}`.

`ble.js`: `bleSupported()`, `requestBox()` (service UUID filter; call straight from the tap), `createBleTransport(device)`. Open order: connect, service, RX and TX, listener, `startNotifications`. Use `writeValueWithResponse`; copy each notification. `serial.js`: `serialSupported()`, `requestPort()` (vendor 0x303A), `createSerialTransport(port)`; never call `setSignals`.

`sim/box.js`:

```js
createSimBox({epoch=0x5eed,active=null /* {packBytes,play} */, window=0 /* ms */, carrier='sim'})
 .connect(frameMax) .disconnect() .receive(frame)->frames[] .advance(ms)->frames[]
 .openWindow() .closeWindow() .accept()->frames[] .decline()->frames[]
 .damage(n) .snapshot(): {active,rollback,windowMs,link,receiving:{offset,length}|null,prompt:{reasons,msLeft,pack}|null}
```

Implements protocol 2.4 to 4.1 and pack 3.2, 3.3 from the contract, not from `device.mjs`. Reports firmware 2.0.0 (Q1). `sim-transport.js`: `createSimTransport(box, {clock, latencyMs=40, frameMax=244})`, plus `drop()`. Its `open()` waits for the window, like a chooser scanning.

## 4. Model and screens

```js
Character={id /* cid hex */, createdAt,updatedAt,draft,app,published:null|{rev,hex},lastPlay:null|{play,epoch,readAt}}
draft = canonical JSON without v,cid,rev; blank = null; abil and saves are 6 of number|null;
        cast={dc,atk,slots:[9 of number|null],pact:null|{level,max}}; res,hd,quick always arrays
app={castAbility:null|0..5,auto:{prof,init,pp,hd_mod,dc,atk,saves:[6 booleans]},nextResId,nextQuickId}
newCharacter({id,now});  duplicateCharacter(c,{id,now})  // new cid,unpublished
toPack(c,rev): {pack,issues:[{path,message}]}  // normalised text
mintPack(c,boxRev=0): {bytes,rev,published}
fromPack(pack,packBytes,now): Character  // infers auto and castAbility from matching values
derive(draft,app): draft with auto fields filled
// files.js
exportJson(chars): string;  exportTkpack(c): {bytes,published};  parseImport(name,u8): {characters,notes}
handoffHash(bytes): '#pack=...';  parseHandoff(hash): bytes|null
// store.js
openStore(): {characters:{all,get,put,delete},boxes:{get(epoch,cid),put},persistent:boolean}
createMemoryStore()  // same interface
```

- `maxRev` (optional on a character) is the highest revision seen on a box or replaced by an import; `mintPack` goes above it.
- `mintPack`: if the bytes at `published.rev` equal `published.hex` and `boxRev <= published.rev`, reuse them. Else `rev = 1 + max(published.rev, boxRev, 0)`. Only push, `.tkpack` export and hand-off mint. Save `published` before BEGIN.
- Always run `decodePack(encodePack(pack))` before offering Send.
- Derived: prof 2 + floor((level-1)/4); modifier floor((score-10)/2); saves modifier plus prof if ticked; init DEX; pp 10 + WIS; hd_mod CON; dc 8 + prof + casting modifier; atk prof + casting modifier. Typing turns `auto` off; "Auto" restores it. A missing input gives unknown, never 0.
- Resource and quick ids never change and are never reused; past 250, adding is refused.
- IndexedDB `turnkeep` v1: stores `characters` (key `id`), `boxes` (key `epoch:cid`). If it cannot open, use memory and warn permanently. Request `navigator.storage.persist()` after the first save.
- Backup file `NAME.turnkeep.json`: `{"format":"turnkeep-backup","version":1,"characters":[{pack, app, published}]}`; unfinished ones carry `draft` instead of `pack`. Import also takes canonical JSON and `.tkpack`. An existing `cid` asks: replace, keep both (new cid) or skip.

Screens (hash routes; never `innerHTML` with data; CSP `default-src 'self'`):

1. **Characters**: cards with name, class, level, revision here and last seen on a box. New, Import, Back up all, Add example (Mara Vale).
2. **Editor**, one form: identity; abilities and saves; combat; spellcasting (slots 1 to 9, pact); resources (live label count; short and long rest: none, all, number); hit dice; quick lines; rest rules (2014, 2024 "check with your table", custom). Autosave 400 ms after input and on `pagehide`. Errors beside fields plus a linked summary. Shows size of 4096 and any normalised text.
3. **Preview**: 170 x 320 canvas, sticky when wide; tabs Main, Pools, Rest.
4. **Send**: Bluetooth, USB cable (if supported), Simulated box. The tap opens the chooser at once, with this behind it: "Hold both buttons until the rest sheet shows. Let go. Hold both again. Pick the box with the same four digits." Then progress, prompt countdown, Cancel, plain error, Try again. "Start fresh" is off by default. Success names character, revision, AC and, if read, HP.
5. **Box**: read play state (review, save here, offer to add an unknown character); bring back previous character (rollback).
6. **Simulated box**: box screen, Open window, Hold plus, Tap minus, Take 7 damage, Drop link, frame size 20 or 244, reset to empty or Mara mid-session. Labelled as a simulation.
7. **About**: SRD 5.1 CC-BY-4.0, privacy, storage state, "Sign-in is not built yet. Characters live in this browser only."

`account.js` exports `accountState() -> {available:false}`, commented `ACCOUNT SEAM`; only About calls it.

`preview.js`: `drawMain drawPools drawRest drawLink drawReceiving drawPrompt drawEmpty`, all `(ctx, {pack, play, ...})`. Port `painter main poolsPage changes hints` from the prototype's `draw`; sources are pack document section 7. Unknown shows `--`. Pips to 5 on Main, 8 on Pools, else `left/max`.

Design: Plex Sans everywhere (Mono only in the device picture), one accent, system light or dark, 16 px minimum text, 44 px targets, visible focus, labelled inputs, 360 px wide and up.

`sw.js`: precache every shipped file at install into a cache named by the files' hash (`tools/stamp.mjs`); serve only from it; delete old caches on activate; no skipWaiting, so one page never mixes versions. Same-origin GET only.

## 5. Tests

`test/scripted.js` answers each expected `>` with the `<` lines after it and fails on any other write. `@ wait` advances a fake clock; `@ disconnect` fires `onClose`. Box replays start with 42 s of window (USB closed) and take the link size from the next HELLO_ACK (Q3, Q4).

- `checksums`: K1 to K4, S1 to S5 match; streams also match fed one byte at a time
- `pack`: every pack, play and bundle is byte-identical to `.cbor` and `.hex`, and decodes to `.json`
- `codec-cases`: All 44 give the stated result and detail
- `rules-cases`: All 25 match, `lossy` included
- `text`: `Zo` U+00EB example of VECTORS section 4; over-limit text is an issue, never cut
- `golden-client`: All 13 transcripts: exact `>` sequence, none left over
- `golden-box`: All 13 replayed into `sim/box.js`: exact `<` lines and `end` state
- `box-behaviour`: VECTORS 6.4 protocol list, plus timers
- `client-reference`: Our client against `contract/tools/device.mjs`: push, resume, switch, rollback, read, frame sizes 20 and 244
- `client-faults`: each client rule above, including cancel in a prompt
- `flow`: each `decide` kind; a drop at every DATA index and after COMMIT still ends correct; closed window; decline; stale revision; repeat gives `unchanged`
- `model`: mint rules; stable ids; derivation and override; blanks omitted; imported Mara exports golden bytes; backup round trip; bad imports change nothing
- `static`: `sw.js` list equals shipped files; relative imports resolve; no CR, em or en dash; no external URL loaded

Golden client calls between hello, stat and bye:

- 03 `skipOnce:48`. 04 `flipByte:100`, stat, push. 05 `expectRev` 6, stat, push with 7. 06 flags 1, stat.
- 07 refused push, hello, stat, push. 08, 09 `cancel` from `onProgress` at 160, same push; 09 ends as the link closes, no bye.
- 10 reopen, hello, stat, same push. 13 push, rollback, stat.

## 6. Build order

1. `core` and its tests. 2. `client`, `errors`, golden-client, faults, client-reference. 3. Simulator, golden-box, `flow`. 4. `model`, storage. 5. List, editor, preview. 6. Send, box, simulator panels, `ble.js`, `serial.js`. 7. PWA files, README, static test, browser pass at 360 and 1280 px.

Report contract disagreements; never edit vectors.

## 7. README

`node tools/serve.mjs`, then http://localhost:8080 in Chrome or Edge; `npm test`; a simulator walk-through. Web Bluetooth needs HTTPS or localhost, so Android needs Chrome USB port forwarding or an HTTPS host. Storage belongs to the web address. Safari and Firefox cannot send. Unverified: radio, USB, board, Android. Harness: `createClient` with any Transport.

## 8. Decisions

- W1 Plain ES modules with JSDoc and no npm packages, in place of the architecture's Preact, Vite and TypeScript.
- W2 Accounts deferred, as the architecture orders. Local profile only; seam in `account.js`, stated on About.
- W3 The editor holds only pack fields and the derivations feeding them.
- W4 Web Serial is included because contract 1.3 defines it.
- W5 Hand-off link (`#pack=`) included for Safari users; QR code deferred.
- W6 One JSON backup format for one or many characters; `.tkpack` is raw PACK bytes.
- W7 User Cancel sends ABORT discard. Drops and timeouts suspend and resume.
- W8 A successful push reads PLAY once, best effort, to show HP and remember `seq`.
- W9 No PLAY or BUNDLE push button; the client supports both. "Apply a long rest" is dropped (review L11).
- W10 Service worker serves one versioned cache (replaces network first, which could mix versions on a slow link). The browser checks `sw.js` on each visit; a new version takes over when the app's tabs are closed.
- W11 Preview draws idle Ledger screens only. More than 5 uses on Main show as a count; firmware must match.
- W12 Passive perception derives as 10 + WIS; a proficient character types it.
- W13 Any white space becomes a space before the contract's `?` rule.
- W14 Unknown pack fields are dropped on import, with a note.
- W15 v1 JSON conversion (pack document section 5) is not in this build.
- W16 The simulated box is written separately from `contract/tools/device.mjs`, so tests compare two.
- W17 Hosting and the final web address are left to Trevor.

## 9. Reviewer checklist

- [ ] `npm test` passes, output pasted; vectors untouched; README commands work.
- [ ] No dependency, build step, external request, em or en dash, CR.
- [ ] Mara typed by hand previews live, survives reload, round-trips through files.
- [ ] Invalid fields block Send by name; blanks show `--`.
- [ ] Simulator: first, identical and edited push; start fresh; decline; silence; drop and resume at 20; other character; rollback; read.
- [ ] Errors are plain and true. Offline reload and install work.
- [ ] Works at 360 px and by keyboard; no console errors.
- [ ] Bluetooth and USB code read against contract 1.1 and 1.3; reported as not run.
