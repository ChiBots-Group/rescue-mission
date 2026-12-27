# Stage 4 editor kickoff

Build with Node 22 or later and open the separately generated HTML. The root
v0.1 entry point and the public Stage 3 HTTPS preview are unaffected.

```sh
node tools/build-foundation.mjs
node --test tests/unit/*.test.* tests/stage-2/*.test.cjs tests/stage-3/*.test.cjs tests/stage-4/*.test.cjs
```

Select **Create Mission** to enter the editor, then **New Mission** for a
guided one-floor or two-floor rescue. Choosing a starter prompts before
replacing unsaved edits. Cancel keeps the draft and its history. The guides
cover layout, placement, objectives, test play, and saving. The two-floor
guide also requires the author to place both ends of a linked elevator.
The existing two-floor training template is still available as the initial
editable draft.
Pick either floor, paint or erase interior tiles, and use Undo and Redo.
The floor plan marks the spawn, targets, delivery zone and elevator endpoints.
You can edit the mission title and validate the draft with the same factory
that runs normal gameplay. **Test play** launches a cloned snapshot, and
**End test and return to editor** restores the previous floor and history.
Drafts can be downloaded as JSON and reopened through the local file picker.
Starting from the training template avoids changing shipped mission data.

This checkpoint also supports adding named floors with chosen dimensions.
Use the placement tools to move the robot start or delivery zone, add rescue
targets, or place both ends of a linked elevator. Start and elevator landing
headings can be set using the heading picker. Removing an elevator endpoint
removes its pair, and creating or removing a pair is one undoable edit.
New targets participate in the starter mission's delivery objective.

Resize the current floor while preserving its top-left interior. If shrinking
would clip an entity, the editor identifies what must be moved first. Removing
interior walls requires confirmation. The entity inspector edits tile position,
heading, interaction radius or target appearance as applicable. Appearance is
a visual override and leaves recovery mechanics unchanged.

The objective editor supports names, eligible targets, required counts,
discovery-on-recovery, recovery or delivery milestones, and prerequisites.
Invalid target counts and dependency cycles are rejected without changing the
draft. Robot selection, richer diagnostic navigation and the guided creation
walkthrough remain Stage 4 work. Custom media and shareable package export
remain Stage 5 work. An editable draft can be reopened before it is playable. Import still rejects
unsupported formats and malformed structures that the editor cannot safely
display.

## Verification

Automated checks cover draft round trips, undo/redo, two-floor test play,
newly authored floors, resize safeguards, entity properties and objective
validation. Guide checks cover both starters, the discard prompt, matching
the controls to each starter, and returning to the guide after test play.
The user verified both mission guides and the unsaved-edits warning on
iPhone Safari over HTTPS.

The user confirmed local wall editing, undo, validation, test play and draft
save/reopen. On the HTTPS preview, they confirmed wall editing, test play,
draft save/reopen, floor creation, entity placement and elevator linking on
iPhone Safari. They subsequently reported a Safari pass for the preview with
floor resizing, entity properties and objective editing.

## Floor plan controls

Floors can be renamed and moved earlier or later without changing their IDs
or elevator links. Zoom to 250% and use the Pan tool to drag the plan, or focus
the viewport and pan with the arrow keys. Fit plan restores 100% zoom. Paint
and Erase support taps, keyboard activation and drag strokes. One completed
stroke creates one undo entry. A canceled gesture leaves the draft intact.
The user confirmed floor rename and reorder, zoom and pan, and wall stroke undo
on the HTTPS preview in iPhone Safari.

## Entity moves and fixtures

Use **Entity properties** to select an entity on the current floor. Choose a
destination floor and tile, then apply the properties to move it while keeping
its ID. Targets, obstacles and decorative doors can also be duplicated to a
different tile. Linked elevator endpoints must stay on separate floors.
Use the elevator-placement tool to create another pair.

Obstacles block movement and sight and appear as distinct solid tiles.
Decorative doors appear as open frames and allow the robot to pass through.
Both fixtures are saved with the draft and are undoable. Automation verifies a
cross-floor move, duplicates, draft round trips, and the fixture collision
rules. The user verified cross-floor moves, duplication, obstacles, and decorative
doors over HTTPS in iPhone Safari.

## Robot selection and mission rules

Authors can choose an allowed roster and default robot, then test with any
allowed robot. The Prototype and Compact rovers have different speed, size,
and gripper reach. The Scout has no gripper and the editor warns if it is
allowed or selected as the default for a rescue mission.

The timer can be hidden, count up, or count down. Countdown expiry can be
advisory or fail the mission. A separate optional limit counts unsuccessful
attempts to pick up targets. On the deadline tick, failure takes precedence
over movement, elevator use or delivery. Restart resets the timer and missed
recoveries. The settings round-trip with a draft. The user confirmed robot switching, timers, and failure rules over HTTPS
in iPhone Safari.

## Target groups and non-rescue objectives

Create a named target group with selected members, then select that group from
a rescue objective. Changes that would make the objective count impossible
are rejected. Groups and objective references round-trip in saved drafts.

The mission editor supports reaching the green zone and staying active for a
set number of seconds as alternatives to rescue objectives. These work with
zero targets, including with the new Navigation challenge starter. Entering
the zone records a visit even if a prerequisite finishes later. A countdown
failure still takes precedence at the deadline. These controls need an iPhone
Safari retest.

The main mission picker also includes a playable **Navigation Challenge**.
Drive the Compact Rover around two staggered barriers and into the green
zone. A fixed-step regression plays the complete course. The user also
confirmed that the Navigation Challenge worked over HTTPS on iPhone Safari.

## Incomplete drafts and validation

Open draft now checks the version, shape and size limits separately from
playability. A repairable draft opens with blocking errors and advisory
warnings. Click a diagnostic to jump to its floor, tile, entity or settings
panel when available. Fix the error and use Validate again before test play.
Warnings about disconnected floors are advisory. They do not prove whether
a mission can be completed.

Automated checks cover reopening a blocked start, jumping to the affected tile,
repairing it and revalidating, plus broken elevator and objective references.
The user confirmed on iPhone Safari over HTTPS that they reopened an
incomplete draft, jumped to the error, repaired it, and successfully entered
test play.

## Remaining Stage 4 work

- Run the guided, no-code build, test, undo, save and reopen walkthrough.
  Full artwork/package exchange and the second-person import walkthrough
  continue in Stage 5.
