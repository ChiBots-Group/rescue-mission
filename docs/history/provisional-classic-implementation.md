# Provisional Classic implementation

The selectable mission uses `content/provisional-classic.json` and the shared two-floor simulator. It leaves the training mission unchanged. The evidence review remains in PR #12.

## Historical basis

- H-001 and H-005–H-006 support a wheeled robot and a doll in a front holder.
- H-002 supports the rescue-and-return objective.
- H-004 supports the presence of a platform lift.
- H-003, H-007 and H-010 support brick, wood and blue-trim visual references.
- R-001–R-007 in [additional sources](additional-sources.md) record participant recollections, including two house versions, a single geared gripper motor and camera-based operation.

See the [evidence ledger](evidence-ledger.md), [floor sketches](floor-plans.md) and [open questions](open-questions.md). Video observations and retrospective recollections have different provenance.

## Playability decisions

The 9 by 7 tile floors, partitions, doorway alignment, start, target and safety positions are invented for playability. They are not measured historical geometry. The lift is reciprocal and uses existing training timings. Robot speed, reach, turning, interaction ranges and automatic objective checks are engine settings. The count-up timer has no deadline or penalty. Confirm these choices with participants.

The mission reuses the existing Classic-Inspired artwork. Its creator, license status and procedural provenance are recorded in `content/artwork-library.json`. The art remains illustrative and awaits rights and historical review. No source frames are embedded.

## Validation

The shared editor diagnostics and a fixed-timestep route test cover both lift directions, target recovery, cargo persistence, delivery and reset. Run the README regression suite after building the portable artifact. This automated route does not replace a first-time player test or participant review.
