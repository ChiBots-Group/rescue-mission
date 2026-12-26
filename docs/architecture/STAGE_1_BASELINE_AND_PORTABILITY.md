# Stage 1 baseline and portability experiment

The playable fixture is a byte-for-byte copy of the original root HTML at
[aab15b97](https://github.com/ChiBots-Group/rescue-mission/tree/aab15b97bd7551217ea6dbd8c086ece7c56ed975).
Its Git blob is `61cd1ca5e5794f07bf3841bfa767c539ee1b7d86`. Keep it immutable.
The root game remains the normal entry point.

## Baseline tests

Run `node --test tests/unit/*.test.*` from the repository root with Node 22 or later.
No package installation is needed. The regression evaluates the original script's
simulation definitions directly. It checks the blob, map, initial camera ray,
drive and turn timing, collision sliding, recovery guards and a complete rescue.
The headless trace uses 20 ms steps plus a final fractional step. Position,
wrapped angle and time checks use an absolute tolerance of 1e-8 in the recorded
trace. Browser frame timing is covered separately.

For manual preservation checks, open the fixture, start, drive with W/S or
arrows, turn with A/D or arrows, and toggle the minimap with M. Try E facing
away from the target, then face and recover it. The HUD indicates one victim
and the carried target appears over the gripper. Drive into the green zone
to see the completion overlay and use R to reset the pose, timer and mission.
On touch, hold and release each directional button. On a physical gamepad,
check stick and D-pad driving and press A once to recover. Verify the HUD,
procedural view, billboard occlusion and crosshair states visually.

## Offline browser experiment

1. Run `python3 tests/portable/make-probe.py` using Python 3. This makes
   `tests/portable/probe.html` with the script and two sample images embedded.
2. Copy the generated HTML to a new directory whose path contains spaces.
   With the network disconnected, open it directly in a clean, default browser
   profile. Repeat in Chrome or Edge and Firefox. Record the browser and OS.
3. Expect two PASS messages for embedded PNG and WebP. Choose the supplied
   `sample.png` and `sample.webp` in turn. Each file should show pixel
   `255,0,0,255` and display a red pixel on the canvas.
4. Download the ZIP for each image, and open it using the ZIP input to verify
   the bytes and pixel against the selected original. Reopen the page in a fresh
   session and import the ZIP alone. The same pixel should be visible.
5. Check the console and Network panel for uncaught errors and external
   requests. Run the baseline manual game checks in the same browser matrix.

The proof uses a single stored ZIP entry and accepts only the exact archive
format it writes. It tests browser file selection, Blob downloads, canvas pixel
readback and byte preservation. Use a reviewed, bounded ZIP library and shared
manifest validation for v0.2 packages. The samples are solid red pixels
generated for this test. The proposed manifest cases in
`tests/fixtures/schema/manifest-cases.json` are inputs for Stage 2 validation.

## Stage 1 results

- Node 24 on macOS passed the fixture and ZIP tests.
- An independent system ZIP reader validated the generated archive.
- The user opened the probe directly from a local file in Firefox on macOS
  and reported embedded PNG and WebP readback at RGBA
  `255,0,0,255`, two successful selected-image reads at the same pixel,
  and one download followed by ZIP re-import with identical bytes and pixel.
- A user-provided Safari screenshot on macOS shows the probe loaded over
  `file://` from a relocated path with spaces. Embedded PNG and WebP and a
  selected image read back as RGBA `255,0,0,255`. The probe reports one
  same-session ZIP import matching the selected image bytes and canvas pixel.
- The user confirmed disconnected passes in Safari and Firefox on macOS,
  then reported that all remaining artwork checks passed, including the
  Chrome or Edge run, fresh-session ZIP import, and console and network
  checks. The specific Chromium browser and browser versions were not
  supplied. These are user-run results.
- The user reported that v0.1 gameplay worked as expected from the existing
  root index.html published on GitHub Pages. Individual input-device and
  visual checks were not separately itemized.
- The video evidence ledger and media rights review remain open parallel tasks.
