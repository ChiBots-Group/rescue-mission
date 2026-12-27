# Stage 3 rescue mechanics checkpoint

This first increment adds independently tested elevator transitions, target
custody and event-based objective progress. The Stage 2 foundation and
published v0.1 remain playable.

Run from the repository root with Node 22 or later.

```sh
node --test tests/stage-3/*.test.cjs
```

- Elevator links use explicit endpoint IDs. Invalid links and statically blocked
  endpoints fail validation. Runtime transport returns an arrival pose only
  after checking range, enablement, occupancy and destination clearance.
- Custody tracks discovery, grasp, release and delivery separately. A capacity
  check prevents double custody of a target and overfilling a robot.
- Objectives count unique target events rather than current custody.
  Prerequisites, delivery zones, unknown IDs, count bounds and cycles are
  checked before evaluating progress.

The headless helper tests cover two cargo trips across paired floors, a blocked
arrival, a full robot, an ineligible grasp, duplicate delivery, and
release/regrasp without double credit.

## Playable preview increment

Build with `node tools/build-foundation.mjs` and open the generated
`dist/foundation/index.html`. The Two-Floor Rescue is selected by default.
The prior two missions remain selectable.

1. Drive forward from the green zone to the purple elevator pad, then press F
   or use the Elevator button. The HUD changes to Upper Floor.
2. Drive toward a target and press E when in reach. Reverse to the purple pad
   with the cargo, then press F. The HUD should show Ground Floor and Cargo 1/1.
3. Reverse into the green zone and press E to unload. Repeat for the second
   target. The mission completes after two deliveries.

The test suite drives both trips through the fixed-tick session and exercises
the built page's keyboard drive and elevator button. This preview uses a
training layout and explicit unloading. It does not include historical content
or implement the remaining Stage 3 mission rules, including configurable
discovery, capability restrictions and deterministic loss/failure precedence.

The HTTPS artifact is deployed separately under `/preview/stage-3/`.

## HTTPS playtest and follow-up

The user reported passing Stage 3 HTTPS gameplay in Chrome, Firefox and Safari,
including Safari on iPhone. The iPhone run exposed selection of touch control
labels, and desktop playtesting highlighted difficulty aligning the lift
without using the minimap.

The follow-up adds a visible purple elevator approach frame, widens the
activation radius to 0.9 tiles, puts guidance below the timer, and prevents
text selection and callouts on gameplay buttons. It also updates the
mission-specific controls and links the club name and game title to their
respective ChiBots pages.

The training lift closes its doors for 0.3 seconds, travels for 0.9 seconds,
and reopens for 0.3 seconds. Controls are locked during transit and cargo
stays with the robot. These are configurable preview timings. The updated
build still needs iPhone Safari retesting to confirm the selection fix on
physical hardware.

The user retested on iPhone Safari and confirmed the touch buttons no longer
select their labels. The elevator animation worked well. When the robot was
on the pad, the approach frame fell out of view and alignment still relied on
the minimap. The follow-up puts a persistent on-pad message in the HUD and
turns the elevator action into a highlighted, destination-labeled Ride button.
The HUD stacks above the camera at narrow widths, keeping it clear of the
minimap. The user then confirmed on iPhone Safari that the revised HUD cleared the
minimap and that the on-pad cue worked.

### Historical recollection

The user recalled that the original robot pressed a button bar, activating an
IR transmitter that disabled driving during elevator travel. This prevented
children from driving between floors and jamming the mechanism. Record this
as eyewitness recollection pending corroboration with footage or other sources.
The preview models the movement lock during transit. The button bar and IR
hardware are candidates for the Classic evidence-led reconstruction.

### Display modes

The user's iPhone retest confirmed that separating the HUD worked and expressed
a preference for the original on-screen display. The Display picker offers
Original on-screen, Mobile-friendly and Dashboard. Mobile-friendly starts
selected to preserve the tested narrow-screen layout. Dashboard starts with the
EMS Robot skin, also offers Workshop Remote and Night Console, and lets the
player set and reset each skin's accent. Preferences are scoped to the open
page and do not depend on browser storage or network access. Mode and skin
changes preserve mission progress. The three-mode selector and skins are
covered by the automated browser-adapter test. The user retested the new picker over HTTPS on iPhone Safari and confirmed that
all three modes work and Mobile-friendly starts selected.

## Later features

Expand dashboard customization beyond the preview's skin and accent controls.
Future work includes rearrangeable dashboard widgets and touch controls,
additional skin options, and saveable and shareable layout presets.
