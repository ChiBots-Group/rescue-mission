# Mechanics, hardware and platform gaps

## Historical reading

- H-001 shows side wheels, an upright device and exposed electronics. Wheel drive arrangement, dimensions, speed, turning rate and sensor specifications are unknown.
- H-009 shows a joystick, buttons and monitor. A driving interface is plausible. The monitor feed and button assignments require confirmation.
- H-004 shows a platform and supports. The activation method, travel direction sequence and reset procedure remain unknown.
- H-005 and H-006 show a doll and front assembly together. The samples support carrying the holder, but do not establish how it locks, releases or is judged.
- H-002 supplies the stated rescue-and-return goal. Time limits, scoring, penalties and automatic completion detection are unknown.

## Current implementation at 2ad9d27

| Area | Historical evidence | Current behavior | Proposed correction or question |
|---|---|---|---|
| Floor geometry | H-003, H-007, H-010, H-011 | `content/two-floor.json` uses identical 7 by 5 rectangular grids. | Review landmark positions and hidden walls before drafting differentiated floors. |
| Elevator | H-004 | Reciprocal endpoints, proximity activation, timed door/travel phases. | Retain shared transitions; verify activation, directions and timing. |
| Robot | H-001, H-009 | Prototype rover uses numerical radius, speed, turn speed and gripper reach in `content/foundation.json`. | These are tuning values. Verify hardware before assigning historical specifications. |
| Target | H-005, H-006 | Two targets, a blue marker and a victim, with one cargo slot. | A single doll in a holder is supported by the sampled views. Confirm whether multiple targets existed. |
| Mission rules | H-002, H-009 | Deliver both targets to home, one per trip. Shared objectives and optional timer and miss rules. | Rescue and return are supported. Target count, scoring, time, penalties and reset need review. |
| Artwork | H-003, H-007, H-010 | Procedural and library art, with configurable references. | Author original brick, wood, blue trim and holder art with provenance after review. |

## Integration boundary

Use the shared mission definition schema, target and robot records, artwork references and `createTwoFloorMission`. The editor's `collectDraftDiagnostics` checks placement, links, objectives and robot selection. Package validation covers imported content. The current engine handles cargo through elevator travel and delivery through the zone action. No Classic-specific engine changes are proposed.

The reviewed draft should use a single doll unless further evidence supports another count. Any tile layout, lift timings, interaction ranges and completion rules chosen for playability must be labeled as design decisions. Preserve the current playable mission until the evidence review is complete.
