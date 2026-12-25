# Turnkeep firmware

Two firmware projects for the non-touch LilyGo T-Display-S3 live here. **v2** (portrait Ledger interface, characters pushed over Bluetooth or USB) is below. **v1** (landscape, compile-time content) is unchanged and documented in the second half.

## v2: what exists and what is proven

| Part | Where | State |
|---|---|---|
| Portable core: pack and play decode, transfer protocol, Ledger, two-button filter, storage, draw list | `core/` (C99, no heap) | Passes the host tests |
| Host simulator, vector runner, unit tests | `hosttest/`, `tools/host-test.mjs` | Runs on a PC |
| Device glue: LVGL 9 screen, NimBLE server, USB, NVS, battery, backlight, sleep, party radio, portrait flash | `boards/tdisplay-s3-v2/` | Builds with ESP-IDF 5.4.5 and real LVGL (round 3: 1,362,512 byte image, 68% of the 4 MiB app slot free). The round 3 build has not been flashed or run |

The protocol and object formats are in `../v2/contract/`.

## v2: run the host tests

Needs Node 20 or newer and a Python that has the `ziglang` package (used as the C compiler). The script looks for `~/.venvs/turnkeep-fw`; set `TK_PYTHON` to use another interpreter.

```sh
python -m venv ~/.venvs/turnkeep-fw
~/.venvs/turnkeep-fw/Scripts/python -m pip install ziglang   # bin/python outside Windows
node tools/host-test.mjs                 # everything
node tools/host-test.mjs --shots         # also writes build-host/shots/*.png
node tools/host-test.mjs --only ledger   # one group
node tools/host-test.mjs --build-only    # just build the simulator
```

The screenshots are drawn with the generated device fonts by `hosttest/raster.c`. They show layout and wording, not what LVGL or the panel will produce.

## v2: the simulator

`build-host/turnkeep-sim` (`.exe` on Windows) reads one line at a time and answers with zero or more lines, then `ok` or `err <why>`. Time is virtual: nothing happens until a `wait`, `until` or `press`.

| Input | Meaning |
|---|---|
| `> <hex>` | A frame from the host. Replies print as `< <hex>` |
| `@ start empty`, `@ load <packhex> <playhex>` | Fresh box |
| `@ config undo_ms=5000 wake=1 dim=0` | Used by the next start or load |
| `@ carrier ble\|usb`, `@ connect <frame_max>`, `@ disconnect` | The link |
| `@ window <seconds>` | Open the link window; 0 closes it |
| `@ press <L\|R\|LR> <ms>`, `@ edge <t> <L\|R> <0\|1>` | Buttons (L is minus, R is plus) |
| `@ wait <ms>`, `@ until <t>` | Advance time |
| `@ prompt accept\|decline` | Answer the prompt without buttons |
| `@ kv fail <n>`, `@ kv cut <n>`, `@ kv ok`, `@ reboot` | Storage faults and restart |
| `@ state`, `@ screen` | `= {json}`: state, or the draw list |
| `@ shot <file.ppm>`, `@ batt <percent>`, `@ name <XXXX>` | Screen image, fake battery, fake name |
| `@ storage fault` | The screen for a `tkdata` partition that will not open |
| `@ config ... wake_lock=<ms> mark_lock=<ms>` | Round 3 lockouts, 0 by default (the device uses 500 and 1500) |
| `@ art on\|off` | Portrait support, on by default |
| `@ ask` | Show the DM's rest question |
| `@ party tx on\|off` | Print the beacons the box sends |
| `@ party id <hex6>`, `@ party rx <hex>` | This box's radio id (used by the next start); receive a beacon |
| `@ power <percent> <0\|1>` | Battery and external power |
| `@ rnd <hex,...>` | The next random numbers |
| `@ flash cut <n>` | Cut the portrait flash after n operations |
| `@ reboot cut <n>\|fail <n>` | Restart with a storage fault during the boot |

```sh
printf '@ start empty\n@ connect 244\n> 01000200\n@ state\n' | ./build-host/turnkeep-sim
```

## v2: round 3 and the party link

Hold both buttons: 1.2 s opens the rest sheet, 2.4 s the party screen, 3 s switches the box off (a warning shows first). Pools, hold plus, opens Tools (dice, concentration, initiative, party). The box sleeps after 5 idle minutes; a DM box after 30, and not at all on USB power. The party code, DM role and portrait are set from the web app with the link window open.

The party link is one 52 byte ESP-NOW broadcast, AES-128-CCM sealed with a key derived from the party code (`../v2/contract/PARTY-LINK.md`). Glue: `main/party_radio.c` and `main/party_aead.c`. The radio is off while the link window is open. A radio that fails to start stays off until the next boot. Portraits are kept raw in the `assets` partition (`main/art_flash.c`).

None of the radio, portrait, sleep or off behaviour has been checked on a board.

## v2: on a machine with ESP-IDF

ESP-IDF 5.4.5 is installed on the development PC (`C:\Espressif\v5.4.5\esp-idf`). The round 3 tree builds there (steps 1 and 2). Nothing from round 3 has been flashed: the steps from 3 on have not been done for it.

1. ESP-IDF does not support spaces in paths, and it refuses Git Bash. On this PC use PowerShell, copy this folder to a short path (from the repo root: `robocopy firmware C:\tk\firmware /E /XD build-host build-v2 managed_components /XF sdkconfig`), load `. C:\Espressif\tools\Microsoft.v5.4.5.PowerShell_profile.ps1` and run everything below from `C:\tk\firmware`. Then activate ESP-IDF 5.4 (ESP32-S3 tools) if you are on another machine. The first build downloads `esp_lvgl_port` 2.9.0 and LVGL 9.6.0.
2. Build, then look at the image size against the 4 MiB app slot:
   ```sh
   idf.py -C boards/tdisplay-s3-v2 -B build-v2 build
   idf.py -C boards/tdisplay-s3-v2 -B build-v2 size
   ```
   Delete any old `boards/tdisplay-s3-v2/sdkconfig` first so that `sdkconfig.defaults` applies. `ui_lvgl.c`, the font files and the `lvgl_port` settings have never met real LVGL, so expect errors there first (`text_local`, the arc end angle of 630, the font descriptor fields). Confirm in `sdkconfig` that NimBLE is on, the console is UART0, core dumps go to flash and `CONFIG_BT_NIMBLE_ATT_MAX_PREP_ENTRIES` took effect. A function frame over 256 bytes in `core/` or `main/` is a build error.
3. First flash. **This erases everything on the board, v1 data included.** Back up what you need, then erase so that no old content sits where `tkdata` now lives:
   ```sh
   idf.py -C boards/tdisplay-s3-v2 -B build-v2 -p YOUR_SERIAL_PORT erase-flash
   idf.py -C boards/tdisplay-s3-v2 -B build-v2 -p YOUR_SERIAL_PORT flash monitor
   ```
   Logs go to UART0, not the USB port. Holding BOOT while plugging in gets the ROM downloader back.

   If the box later shows `NO STORAGE`, the `tkdata` partition will not open. It is never erased automatically. Erasing it deletes the stored characters:
   ```sh
   python $IDF_PATH/components/partition_table/parttool.py -p YOUR_SERIAL_PORT erase_partition --partition-name=tkdata
   ```
4. Check on the board:
   - Orientation is portrait and upright; adjust the gap and mirror values in `main/board.h` if not.
   - BOOT is minus and KEY is plus as the case presents them.
   - Colours are right, the backlight comes on after the first frame and dims to 15 percent after 20 s.
   - Every screen reads correctly with real LVGL text.
   - The bench checks in `../v2/contract/TRANSFER-PROTOCOL.md` section 6: advertising name and chooser, MTU, long writes refused, a push at both frame sizes, a dropped link and resume, USB open without reset, unplug during a push.
   - Disconnect and reconnect quickly from the web app; the box follows each time.
   - Power pulled during a push and during a save keeps a whole character.
   - Stack high-water marks of the app task and the NimBLE host task.
   - Battery: calibrate the 3.30 V to 4.15 V curve in `bsp_power.c`; check the reading on USB with no cell.
   - Current while idle, dim, advertising and in deep sleep (the radio is stopped before sleep).
   - Deep sleep after 5 minutes idle (DM box: 30, never on USB), wake on either button, and the waking press changes nothing.
   - Off at 3 s: `OFF`, let go, dark; either button wakes it.
   - Free internal RAM before and after Wi-Fi starts (stop below 40 KB); Bluetooth survives a portrait push; two boxes see each other. The acceptance list is section 9 of `../v2/contract/ROUND3-SPEC.md`.
   - After any crash: `idf.py ... coredump-info` reads the dump from flash.

## Contract questions

The code follows the contract as written; `../v2/contract/vectors/OPEN-QUESTIONS.md` holds the full list. These need an owner decision:

- VECTORS.md 6.1 says firmware 0.0.0 while every reference HELLO_ACK carries 2.0.0 (Q1). The firmware reports 2.0.0.
- Vector S5 flips a bit that turns a byte into the 0x00 delimiter, so the CRC check it targets is never reached (Q9).
- `10-drop-resume` needs a `@ wait 2000` to reach the 40 s window it expects (Q2).
- Protocol 2.5 step 4 lets a sender retry twice and then send `E_TIMEOUT`, but the 5 s gap timer in 3.9 fires first. As sender the device resends once after 3 s, then drops the read without a frame (V2-PLAN D10).
- Protocol 2.4 says a repeated COMMIT gets the final reply again. The firmware also repeats `E_LENGTH` (data past the end) and `E_TIMEOUT`; the reference `v2/contract/tools/device.mjs` stays silent there and should be brought in line.
- The receiving screen's `100%` does not fit at the 90 px size, so the `%` is drawn smaller on the line below.

---

# v1

A dedicated character companion for the **non-touch LilyGo T-Display-S3** (ESP32-S3, 16 MB flash, 8 MB octal PSRAM, 170×320 ST7789 panel used in 320×170 landscape). Other T-Display variants are not supported by this pin map. The portable character reducer and UI use the included TrevOS app contract; only the display and button support is board-specific.

## Build and install

Install [ESP-IDF v5.4](https://docs.espressif.com/projects/esp-idf/en/v5.4/esp32s3/get-started/index.html) with ESP32-S3 tools and activate its `export.sh`. Commands below run from `firmware/`. The first build downloads pinned public components, so it needs internet access. `dependencies.lock` records their resolved versions.

```sh
idf.py -C boards/tdisplay-s3 -B build-character build
# Only when ready to replace the firmware on your connected board:
idf.py -C boards/tdisplay-s3 -B build-character -p YOUR_SERIAL_PORT flash monitor
```

This is the sole build profile; no `CHARACTER_CASE` switch is needed. No credentials, Wi-Fi setup or cloud service are required. Back up any firmware/data you want to retain before flashing your own device; this repository contains no device backups. The partition table allocates a 3 MiB factory application and NVS for saved character counters.

## Controls and scope

KEY advances; holding KEY moves back. BOOT selects/confirms; holding BOOT returns. Holding both buttons and releasing the chord saves state and enters deep sleep; either button wakes the board. The case orientation is fixed in `main/main_character.c`. HP, temporary HP, spell slots and one named resource persist in NVS. Damage consumes temporary HP first; undo restores the previous in-memory transaction. Reference lists show actions, spells, checks and sheet notes.

The included Mara Vale fixture is synthetic demonstration data, not a rules compendium or an official character sheet. Content import is **compile-time JSON → generated C header → rebuild/flash**. Runtime JSON loading, phone import, Bluetooth upload, an encounter tracker and multi-character selection are not implemented. There is one spell-slot pool and one class-resource pool; short rest rules and class mechanics are not automated. Pack text accepts printable ASCII and the middle dot only, matching the supplied font repertoire. Control characters and broader Unicode text are rejected. Battery percentage/current, endurance and thermal performance have not been measured for this public build. The simulator uses volatile in-memory NVS and cannot prove physical sleep, battery behavior or retention across process restarts.

## Edit content and verify

Python 3 uses only the standard library. `schemas/character/character-pack-v1.schema.json` documents the bounded format; `dev.py` is the executable validator. Change the character ID when replacing a character to start fresh counters; the ID hashes to the saved-state generation key. Editing content while keeping the same ID preserves compatible saved counters.

```sh
python3 tools/character/dev.py doctor
python3 tools/character/dev.py validate fixtures/character/synthetic-mara-vale.json
python3 tools/character/dev.py generate fixtures/character/synthetic-mara-vale.json apps/character/include/character_pack_generated.h
python3 -m unittest tools/character/tests/test_pack.py
cc -std=c11 -Wall -Wextra -Werror -Iapps/character/core/include apps/character/core/test_character_core.c apps/character/core/character_core.c -o /tmp/turnkeep-core
/tmp/turnkeep-core
cc -std=c11 -Wall -Wextra -Werror -Iboards/tdisplay-s3/main boards/tdisplay-s3/test/test_button_filter.c boards/tdisplay-s3/main/button_filter.c -o /tmp/turnkeep-buttons
/tmp/turnkeep-buttons
```

The tracked generated header is intentional: firmware builds need no Python pack-generation step, and the drift test checks it matches the fixture. Keep only content you have permission to redistribute in public packs.

## Desktop simulator and source

Requires CMake, a C compiler, POSIX threads and SDL2 development files. Build the device once to populate managed LVGL sources, or supply `-DLVGL_DIR=/path/to/lvgl-9.6.0`. Install SDL2 through your package manager; if CMake cannot discover it, supply `-DCMAKE_PREFIX_PATH=/path/to/sdl2` (on Apple Silicon Homebrew, `/opt/homebrew/opt/sdl2`).

```sh
cmake -S sim -B sim/build
cmake --build sim/build --target charactersim -j
./sim/build/charactersim
# Headless smoke run and native-size PPM screenshot:
SIM_DISP=null SIM_TICKS=120 SIM_SHOT=/tmp/turnkeep.ppm ./sim/build/charactersim
```

Type `KEY`, `KEY_LONG`, `BOOT`, `BOOT_LONG`, `CHORD`, or `QUIT` on stdin. UI, character core, shell and board entry point are the device sources; display, buttons and storage are host seams. SDL2 is still a build dependency for headless runs. [THIRD_PARTY.md](THIRD_PARTY.md) covers dependencies, font source and licenses; [PROVENANCE.md](PROVENANCE.md) records the extraction boundary.
