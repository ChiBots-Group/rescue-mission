# Historical investigation report

## Scope and status

Initial public-player survey of VID-001, with a sparse timestamp index, evidence ledger and provisional topology sketches. The survey covers samples across the 06:34 recording. It does not establish all cuts or continuous actions. No source media, extracted frames, or audio are included.

## Findings

The recording shows a wheeled robot, a doll-like target in a holder, a platform lift, brick-pattern surfaces, a railed platform and an operator console. The title describes driving to find the baby and returning it to safety. See [the ledger](evidence-ledger.md) for timestamps and alternatives.

Floor boundaries, target count, control mappings, lift operation, physical measurements and scoring remain uncertain. The diagrams are review prompts. They do not establish a historical tile map.

## Validation

Documentation-only change. On Node.js 24.22.3, `node tools/build-foundation.mjs` and the README regression command passed 54 of 54 tests from a Git archive of the baseline. An initial Windows checkout with automatic CRLF conversion failed the preserved fixture hash and generated HTML tests. Repeating with original Git file bytes passed. No source or fixture changes were made to address that environment issue.

No new mission has been implemented or route tested for this investigation. Existing tests include the two-floor rescue route and cargo persistence across lift travel.

## Next review

Ask original participants to correct [the floor plans](floor-plans.md) and [open questions](open-questions.md). Obtain an authorized original for a denser frame and cut survey, file metadata, checksum and transcript if available. Prepare a separate implementation PR after review. Keep the existing playable mission unchanged.
