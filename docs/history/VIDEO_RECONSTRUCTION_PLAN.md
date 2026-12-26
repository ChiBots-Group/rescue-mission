# ChiBots: Rescue Mission — Historical Video Reconstruction Plan

**Status:** Approved workstream; not yet executed  
**Date:** 2026-12-26  
**Reference:** https://youtu.be/WV8xLb2jJJ0  
**Purpose:** Extract defensible historical evidence from the multi-angle footage of the original two-level Robot Search & Rescue attraction, and turn it into a provisional, playable Classic mission for the v0.2 platform.

## Principles

- Separate **observed**, **inferred**, and **invented-for-playability** details. Do not present estimates as verified history.
- Preserve timestamps, source provenance, and uncertainties so ChiBots members can correct the reconstruction.
- Use footage as a *reference* for new artwork; do not redistribute source footage, stills, or audio without confirming rights.
- Never block the playable v0.2 prototype on perfect reconstruction; publish clearly labeled provisional choices.

## Phase 0 — Acquire and catalog source

1. Ask the recording owner for the highest-quality original video file, permission to analyze it, and clarification of redistribution rights.
2. Record YouTube URL, uploader, title, upload date if known, file checksum, duration, resolution, frame rate, and any editing/camera-angle changes.
3. Preserve the unmodified source in an authorized project location. Do not commit large media to the main Git repository by default.
4. Obtain captions/transcript where available; correct names and technical terminology against the recording.

**Deliverables:** `sources.md`, source-media manifest, transcript with timestamps.

## Phase 1 — Build visual index

1. Use FFmpeg on the authorized local video to extract low-frequency representative frames and contact sheets.
2. Identify time ranges showing overhead/wide views, each floor, elevator, robot, rescue target, operator controls, and mission completion.
3. Extract high-quality stills at informative timestamps, including before/after shots of elevator transitions and object interactions.
4. Note cuts and viewpoint changes; do not assume consecutive shots show a continuous action.

Example commands:

```bash
mkdir -p frames
ffmpeg -i rescue-original.mp4 -vf 'fps=1/2' frames/frame_%05d.png
ffmpeg -ss 00:01:25 -i rescue-original.mp4 -frames:v 1 elevator-detail.png
ffprobe -v error -show_format -show_streams rescue-original.mp4 > video-metadata.txt
```

**Deliverables:** contact sheet, shot index with timestamps, selected annotated stills (internal reference unless rights cleared).

## Phase 2 — Evidence extraction

Create a ledger with: `claimId`, `topic`, `observation`, `source`, `timestamp`, `camera/view`, `confidence`, `inference`, `alternative explanation`, `reviewer`, `status`, and `implementation consequence`.

Prioritize:

- Floor count, floor outlines, corridors, partitions, obstacles, and traversable routes.
- Elevator location, entry/exit positions, apparent control method, travel direction, and occupancy.
- Robot chassis, visible camera/gripper configuration, driving behavior, and operator perspective.
- Target count, appearance, discovery/pickup/delivery sequence, and rescue zone.
- Rules, scoring, time limits, reset, and spectator/attendee experience.
- Artwork palette, surface materials, props, and signage.

Use `observed`, `estimated`, or `unknown` confidence labels; distinguish directly visible actions from narration and witness recollections.

**Deliverables:** evidence ledger, annotated geometry sketches, unknowns/questions list.

## Phase 3 — Reconstruct geometry and rules

1. Align multiple views using common landmarks; draft a separate plan for each floor.
2. Use known physical dimensions only when independently verified; otherwise use relative proportions and tile-scale approximations.
3. Mark blind spots and alternative plausible layouts.
4. Define linked elevator endpoints and a complete, winnable route to the rescue zone.
5. Record the historical behavior that can be supported and the playability assumptions used to fill gaps.
6. Review provisional plans with original participants before declaring a canonical historical claim.

**Deliverables:** `classic-world-draft.json`, `classic-mission-draft.json`, layout diagrams, uncertainty register.

## Phase 4 — Create two art collections

**Generic starter library:** original/generated, consistent tiles and sprites for walls, floors, doors, elevators, robots, targets, obstacles, rescue zones, and decorations; include programmatic fallback art.

**Classic-inspired library:** newly created textures and sprites informed by the video's visible materials and props, with source timestamps and confidence metadata. Avoid copying protected logos, people, or media unless authorized.

Prepare individual transparent sprites and tileable textures, plus a manifest with stable IDs, dimensions, creator, provenance, license/usage terms, and optional animation frames. Validate texture decoding and canvas pixel access in Chrome/Edge and Firefox using offline `file://` builds and imported files.

**Deliverables:** asset manifests, image files, attribution records, visual comparison sheet.

## Phase 5 — Integrate and validate in v0.2

1. Implement Classic using the same level, robot, objective, and asset schemas available to community missions; no Classic-specific engine conditionals.
2. Validate a complete two-floor rescue path, elevator round trip, pickup/cargo rules, and delivery.
3. Test direct local HTML launch, GitHub Pages, imported art, export/import packages, and offline use.
4. Have an unfamiliar player complete the mission using the event-mode instructions.
5. Compare gameplay and appearance against the evidence ledger; log discrepancies as GitHub issues.

**Deliverables:** playable Classic-inspired v0.2 mission, test report, historical accuracy notes, open issues.

## Phase 6 — Invite community correction

Publish a short "What we know / what we're estimating / what we're asking" page alongside the game. Invite eyewitness recollections, original photos, measurements, corrections, new levels, artwork, testing, and code. Provide non-GitHub feedback and submission routes as well as GitHub issues/PRs. Obtain explicit rights/permission for submitted media and record attribution.

## Dependencies and risks

- **Source access:** YouTube may not expose the best resolution or complete footage; ask for original recording.
- **Rights:** Analysis and redistribution are separate permissions; confirm rights before publishing frames or audio.
- **Incomplete views:** Occlusion and cuts can make geometry or sequence uncertain.
- **Scale:** Video alone may not establish absolute measurements.
- **Generated art:** Track provenance and avoid claiming exclusive copyright where unsupported.
- **Volunteer bandwidth:** Codex may be sole developer; keep evidence tasks and acceptance tests small and independently reviewable.
- **Offline constraints:** Verify canvas pixel reads, asset imports, bundled ZIP handling, decompression limits, and save/export on target browsers early.

## Suggested first work session

- Obtain authorized source file and rights clarification.
- Generate metadata, contact sheet, and timestamped shot index.
- Identify 10–20 high-value stills for geometry and mechanics.
- Create the first evidence-ledger entries and an initial two-floor sketch.
- Open GitHub issues for unresolved observations, with timestamps and screenshots only when sharing is authorized.

## Definition of done

A contributor can trace each significant Classic layout or gameplay claim to video evidence or an explicitly labeled approximation; Codex can implement a winnable two-floor mission using the common platform schemas; and the public can see what is verified, what is estimated, and how to contribute corrections.
