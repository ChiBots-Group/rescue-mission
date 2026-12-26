# ChiBots: Rescue Mission — Architecture & Content Specification

**Document status:** Proposed baseline for community review  
**Specification version:** 0.2-draft.4  
**Date:** 2026-12-26  
**Scope:** platform-first v0.2 public prototype: playable Classic-inspired mission, nonprogrammer editor, two asset libraries, offline import/export; future expansion beyond v0.2

## 1. Purpose and guiding decisions

ChiBots: Rescue Mission is first and foremost a **reusable game platform** for community-authored levels, robots, and experiments. Its first showcase mission reconstructs the original physical **Robot Search & Rescue** attraction as accurately as surviving evidence permits. The original attraction had **two floors and an elevator**. The canonical reconstruction is a curated historical mission, not a playground for undocumented alterations; derivative missions can freely remix its assets.

**Normative terminology:** MUST = acceptance requirement; SHOULD = recommended; MAY = optional.

1. The release MUST run by opening `index.html` from a local folder (`file://`) in supported desktop browsers, without a web server or internet connection. It MUST also run when served as static files over HTTPS. No runtime backend is required for ordinary gameplay or editing.
2. Development source MAY use multiple modules and build tooling. The *release* MUST contain everything necessary locally; it MAY be a single HTML file or a portable folder. No CDN dependencies.
3. Game simulation MUST not depend on a particular UI, input device, renderer, or level editor.
4. Levels, robots, assets, and missions MUST be data-defined and versioned. Importing content MUST NOT execute arbitrary JavaScript.
5. The original attraction MUST be represented by a canonical, versioned mission and an evidence ledger distinguishing confirmed facts, estimates, and unknowns.
6. The initial runtime SHOULD retain the existing 2.5D raycaster. Multi-floor gameplay uses discrete floor maps and transitions, not arbitrary stacked 3D geometry.
7. A shared built-in asset library MUST exist, with additional user-created artwork and package dependencies supported.
8. Robots MUST be separate definitions with differing appearance, size, movement, controls, manipulators, and sensors. v0.2 need only implement the historically relevant subset.
9. Worlds MUST support zero or more independently identified recoverable targets, including multiple victims, with configurable per-instance artwork and mission-specific rescue requirements.
10. The runtime MUST separate immutable content, mission configuration, and mutable play-session state. Community content MUST be validated before installation or play.

### Non-goals for v0.2

Photorealistic 3D, full rigid-body physics, network multiplayer, server-side user accounts, public upload moderation, live robot control, and general-purpose user-authored scripting are not required. Future integrations must remain optional so offline play is never dependent on them.

## 2. Verified v0.1 baseline

The supplied v0.1 HTML contains a **13-column × 12-row** wall grid (`1` wall, `0` driveable), a custom DDA raycaster, procedural floor and wall rendering, a billboard victim, gripper overlay, minimap, circular robot collision sampling, keyboard/touch/gamepad input, and a `RobotMission` class exposing `reset`, `start`, `drive`, `canRecover`, `recover`, and `snapshot`.

The prototype hardcodes `LEVEL`, `HOME`, `VICTIM`, wall visuals, rescue radius, and mission rules; the current timer counts upward with no limit. Robot movement uses linear speed **1.8 grid units/s**, angular speed **2.25 rad/s**, collision radius **0.19 grid units**; these are *prototype values*, not measured historical robot specifications. The current `snapshot()` exposes exact pose and MUST NOT automatically become the observation available to autonomous agents.

**Preservation test:** The first refactor must keep the current prototype as an immutable `prototype-0.1` regression fixture and reproduce its layout, start, victim, rescue rules, controls, camera, and success behavior.

## 3. Architectural boundaries

```text
Browser application (Play / Edit / Configure / Library)
    |                   |                 |
Input adapters      Editor UI       Asset manager
    |                   |                 |
    +--------- Shared validated content registry --------+
                          |
                  Simulation core
        World/floors | collisions | objects | robot | mission
                          |
                   Observation API
                          |
                Raycast renderer / HUD

Portable build: bundled scripts + built-in content; import/export via File API.
Optional future adapters: external AI, MCP bridge, physical robot interface.
```

Simulation uses an explicit update function `step(command, dt)` and SHOULD reproduce results in the same engine build, browser and supported execution environment with fixed timestep, controlled input order and seeded random events. Cross-browser bitwise-identical replay is NOT promised. Rendering never changes game state. Editor and game use the same parser, validator, and content registry.

**Recommended source tree:**

```text
index.html
src/{app,simulation,rendering,input,editor,content,validation}/
content/core/{levels,missions,robots,components,assets}/
content/classic/{mission,levels,robots,assets,evidence}/
tests/{fixtures,unit,integration,portable}/
tools/build-portable.mjs
docs/{architecture,content-format,contributing,historical-evidence}/
dist/                 # generated, not edited manually
```

## 4. World, floors, and coordinate model

A **world** has one or more **floors**; each floor has a tile grid, objects, visual settings, and navigation geometry. Coordinates use floating-point tile units, with origin at the upper-left of each floor, +X right, +Y down. Robot heading uses radians: 0 along +X, positive clockwise in screen/map coordinates. A `cellSizeMeters` field MAY map tiles to real dimensions, but historical measurements remain unknown until verified.

A level defines geometry and object placement; a mission references the level and defines goals, scoring, allowed robots, and rules. Do not merge these concepts: one map may host several missions.

**World invariant:** All object IDs are unique within a world; floor references resolve; dimensions and row lengths agree; solids enclose or otherwise define a valid traversable area; spawn positions do not intersect solids.

### Elevator contract

An elevator is an interactive **portal** connecting a source floor and destination floor. It has entry area, interaction range, destination pose, activation conditions, and optional transit duration/animation. v0.2 can transition between discrete floor maps after an interaction; a visible continuous vertical shaft is not required. State such as carrying one or more cargo items persists through transition, subject to elevator occupancy and capacity rules. Portal links MUST be validated in both directions where bidirectional travel is intended. If elevator power, doors, or occupancy are simulated, their behavior is defined as data-driven state machines rather than level-specific conditionals.

## 5. Entity and interaction system

Entities share `id`, `type`, `floorId`, `pose`, `appearanceRef`, `collision`, and optional `components`. Built-in entity types for v0.2: `robotSpawn`, `rescueTarget`, `rescueZone`, `obstacle`, `door`, `elevator`, `decoration`. `victim` is a rescue-target category, not a separate hardcoded interaction engine. A component supplies behavior: `interactable`, `pickup`, `portal`, `door`, `hazard`, `sensorTarget`, etc. Avoid implementing arbitrary plugins in level packages.

Collision uses walls plus solid entities. v0.2 SHOULD retain circular robot collision for regression compatibility and support axis-aligned box and circle obstacles. Future robot footprints MAY use oriented rectangles/compound shapes. Interactions MUST check distance, orientation when applicable, line of sight, required capabilities, and mission state. A graphical sprite is never itself a capability.

Hazards are entities or zones with independent **visual effects** and **simulation effects**. Fire may damage, smoke may reduce camera visibility, debris may block movement, and power loss may disable an elevator. v0.2 may store hazard definitions without implementing all effects. Future randomness must be seeded for reproducible competitions.

## 6. Robot model

A robot is a versioned **definition**, not a level-specific hardcoded avatar. A mission selects allowed robots and can supply a default historical robot. Each robot definition includes:

- `chassis`: width, length, collision footprint, drive type, mass (optional), clearance.
- `mobility`: maximum linear/angular speed, acceleration, turn behavior, terrain restrictions.
- `appearance`: world sprite(s), robot-mounted camera/gripper overlay, optional animations.
- `mounts`: named attachment slots with position/orientation and compatible categories.
- `components`: grippers, manipulators, cameras, rangefinders, lights, battery, etc.
- `controlProfile`: mapping of abstract actions to keyboard/touch/gamepad controls.
- `capabilities`: derived from installed components, not asserted solely by art metadata.

**Runtime separation:** `RobotDefinition` is immutable content; `RobotState` tracks pose, velocity, cargo inventory, component state, and damage. `RobotCommand` represents requested actions; the simulation checks constraints and applies them. `RobotObservation` exposes only configured sensor outputs, distinct from privileged debug state. This separation supports future human, scripted, and AI controllers without giving agents perfect knowledge by default.

For v0.2, implement `drive(linear, angular)`, `stop`, `interact`, `grasp`, `release`, and `deliver` where supported. `recover` is a mission-facing alias/workflow, not an unconditional pickup bypass. Commands return structured success/failure results; unsupported actions do not mutate state. The original robot's actual dimensions, drive behavior, gripper, and camera specifications are **TBD from historical evidence**. Do not silently substitute the v0.1 tuning values as historical facts.

## 7. Rendering and asset library

Retain the current raycaster as the baseline. Add texture sampling for walls and floor materials, depth-sorted billboard sprites with wall occlusion, animated sprites where useful, and camera overlays for robot-specific grippers. A renderer adapter MUST consume world/robot state and asset references rather than knowing the historical mission's coordinates.

Asset IDs use namespaced stable references such as `chibots-core/walls/concrete` or `member-al/robots/rover`. The built-in registry MUST include fallback assets for missing optional visuals. Support PNG/WebP for artwork initially, and optional sprite-sheet metadata; sounds MAY use browser-supported formats. An asset definition records kind, source, dimensions, license, creator, and optional animation frames. User assets MUST be importable without editing engine code.

Resolution order is: validated instance override → referenced content definition → explicitly declared fallback asset. An override changes visuals only, never collision or capabilities. Required assets cause validation errors when missing; optional visuals may fall back with a visible warning. The canonical historical pack pins the exact asset versions it uses. Community missions can reference built-in assets or ship their own. Renderer-specific assets are separate from physics and capabilities.

## 8. Portable content formats and sharing

**Two exchange forms:**

1. **JSON level/mission** for maps referencing only installed assets. Export and import through browser file selection/download.
2. **ZIP mission pack** for a complete shareable mission, robot definitions, artwork, audio, and dependencies. Package importer MUST validate manifest, paths, types, size limits, duplicate IDs, version compatibility, and missing references; never evaluate scripts, HTML, or executable content from a package.

No-server hosting means a website can publish a static curated library (index + downloadable packages) but **cannot accept permanent public uploads without an external service**. Community submissions can arrive through GitHub pull requests or a group coordination channel, then be reviewed and published as static files. A URL-fragment encoded share link MAY support tiny asset-free levels, but it is not a replacement for packages.

**`file://` compatibility:** Do not rely on `fetch()` of local sibling JSON, dynamic ES module imports, service workers, or CORS-dependent loading in the portable release. Bundle built-in content into the release script. Use explicit user-selected files with File API for imports and Blob-based downloads for exports. Test local-folder and HTTPS builds separately.

### Example package manifest (illustrative)

```json
{
  "formatVersion": 1,
  "packageId": "chibots/classic-rescue",
  "packageVersion": "0.2.0",
  "title": "Classic Robot Search & Rescue",
  "entryMission": "missions/classic.json",
  "dependencies": [{"packageId": "chibots/core", "version": "0.2.0"}],
  "files": ["missions/classic.json", "levels/building.json", "robots/classic.json"],
  "attribution": [{"creator": "ChiBots contributors", "license": "TBD"}]
}
```

Dependency resolution MUST report missing or incompatible packages clearly; it MUST NOT silently fetch remote content during offline play. Package dependencies MUST be declared with package ID and a compatible version constraint; dependency cycles, conflicts, and duplicate IDs are errors. Installed packages remain distinct from per-session state; importing a mission does not overwrite a saved game. Pack files use normalized relative paths; reject `..`, absolute paths, duplicate normalized paths, and decompression bombs. Set practical configurable file/count/decompressed-size limits and verify image decode safety. A content ID collision must not silently overwrite core assets.

## 9. Proposed data schemas (illustrative; subject to schema review)

### World/level — minimal *winnable* two-floor example

The example below is deliberately illustrative rather than a historical floor plan. It uses **two linked elevator endpoints**, a return path, and a rescue zone. The robot starts at ground floor; the target is upstairs. The exact interaction and objective JSON must be validated against the versioned schemas before implementation.

```json
{
  "formatVersion": 1,
  "id": "example-two-floor-world",
  "title": "Example: two-floor rescue",
  "floors": [
    {"id": "ground", "width": 7, "height": 6, "cellSizeMeters": null,
     "tiles": ["1111111", "1000001", "1000001", "1000001", "1000001", "1111111"],
     "wallMaterial": "chibots-core/walls/concrete"},
    {"id": "upper", "width": 7, "height": 6, "cellSizeMeters": null,
     "tiles": ["1111111", "1000001", "1000001", "1000001", "1000001", "1111111"]}
  ],
  "entities": [
    {"id": "start", "type": "robotSpawn", "floorId": "ground", "x": 1.5, "y": 2.5, "heading": 0},
    {"id": "lift-ground", "type": "elevator", "floorId": "ground", "x": 4.5, "y": 2.5,
     "linkedEndpointId": "lift-upper", "direction": "bidirectional", "capacityUnits": 2},
    {"id": "lift-upper", "type": "elevator", "floorId": "upper", "x": 4.5, "y": 2.5,
     "linkedEndpointId": "lift-ground", "direction": "bidirectional", "capacityUnits": 2},
    {"id": "victim-1", "type": "rescueTarget", "definitionRef": "chibots-core/targets/person",
     "floorId": "upper", "x": 2.5, "y": 2.5},
    {"id": "rescue-home", "type": "rescueZone", "floorId": "ground", "x": 2.5, "y": 2.5}
  ]
}
```

A companion mission MUST select the robot, reference `victim-1` and `rescue-home`, and require **one delivery**, not merely discovery. A validator and automated playthrough MUST establish actual winnability before treating this example as a fixture.

### Robot — illustrative, not historically measured

```json
{
  "formatVersion": 1,
  "id": "chibots/classic-robot",
  "name": "Classic Rescue Robot (specifications pending)",
  "chassis": {"driveType": "differential", "widthTiles": 0.38, "lengthTiles": 0.38},
  "mobility": {"maxLinearTilesPerSecond": 1.8, "maxAngularRadiansPerSecond": 2.25},
  "cargoCapacityUnits": 1,
  "appearance": {"spriteRef": "chibots-core/robots/classic-placeholder"},
  "mounts": [{"id": "front", "accepts": ["gripper"]}, {"id": "camera", "accepts": ["camera"]}],
  "components": [
    {"id": "gripper-1", "type": "gripper", "mount": "front", "graspRangeTiles": 1.15,
     "supportedTargetCategories": ["person"]},
    {"id": "camera-1", "type": "camera", "mount": "camera", "fieldOfViewRadians": 1.0472}
  ],
  "controlProfile": "chibots-core/controls/arcade"
}
```

Values above preserve or approximate prototype behavior only. Final property names and units are governed by checked-in JSON Schemas, not these examples.

## 9A. Rescue targets, cargo, and mission objectives (normative)

### Content definitions versus instances

A `RescueTargetDefinition` describes a reusable kind of recoverable object (person, training dummy, equipment, supplies). A placed `rescueTarget` entity is an **instance** with a unique world ID, floor/pose, optional visual override, and optional mission tags. Multiple instances MAY refer to the same definition. The engine MUST support zero, one, or many targets across floors. Historical mode MUST use evidence-reviewed target counts and appearance; a generalized capability does not imply that the original attraction used it.

A target definition MUST specify `id`, `category`, `appearance.spriteRef`, `physical.collision`, `cargo.capacityUnits`, and `recovery.requiredCapabilities`; MAY specify carried appearance, mass, reach/orientation constraints, delivery constraints, and score metadata. Missing mass is `null` (unknown), not zero. Units MUST be explicit (`Tiles`, `Kg`, `Seconds`, etc.). Instance-level appearance overrides MAY change visuals only. Stable IDs MUST NOT be reassigned when entities are deleted.

**Illustrative target definition:**

```json
{
  "formatVersion": 1,
  "id": "chibots-core/targets/person",
  "category": "victim",
  "name": "Rescue target",
  "appearance": {
    "spriteRef": "chibots-core/sprites/person",
    "carriedSpriteRef": "chibots-core/sprites/person-carried"
  },
  "physical": {"collision": {"shape": "circle", "radiusTiles": 0.2}, "massKg": null},
  "cargo": {"capacityUnits": 1},
  "recovery": {"requiredCapabilities": ["grasp"], "maxDistanceTiles": 0.6}
}
```

**Illustrative placements:**

```json
{
  "entities": [
    {"id":"victim-1","type":"rescueTarget","definitionRef":"chibots-core/targets/person","floorId":"ground","x":4.5,"y":6.5},
    {"id":"victim-2","type":"rescueTarget","definitionRef":"chibots-core/targets/person","floorId":"upper","x":8.5,"y":3.5,"appearanceRef":"community/sprites/astronaut"}
  ]
}
```

### State machine and custody

Each target has a runtime state: `unlocated`, `located`, `secured`, `delivered`, or `lost`. `unlocated` means **not yet discovered by the mission's configured discovery rule**, not necessarily invisible to the player. `located` is recorded on a configured detection event. `secured` means a particular robot has custody. `delivered` means an authorized robot released it into an eligible delivery zone. `lost` is a terminal failure state only when mission rules permit it. States are mutually exclusive. The simulation MUST record `carrierRobotId` only when secured, and `deliveredZoneId` only when delivered. A target MUST NOT be carried by two robots, delivered twice, or returned to a previous state except through an explicit mission reset or documented recovery rule.

**Transitions:** `unlocated → located` on discovery; `unlocated|located → secured` on valid grasp (with discovery recorded if required); `secured → located` on release outside a delivery zone; `secured → delivered` on valid delivery; eligible non-delivered states `→ lost` on a defined failure event. Any invalid transition MUST return an error without changing the simulation. Delivery is an event separate from pickup; entering a zone while carrying cargo MUST NOT implicitly complete a mission unless the mission explicitly selects `autoDeliver`.

### Robot capacity and attachment compatibility

A robot has `cargoCapacityUnits` and MAY have `maxPayloadKg` when physical mass is known. Each attachment declares supported categories, required mount, reach, and occupancy constraints. Grasp MUST validate target state, line of sight (when applicable), range, orientation (when applicable), compatible attachment, remaining cargo units, and mass constraints only when both limits and masses are known. An unknown mass MUST NOT be treated as zero; missions requiring mass-accurate enforcement MUST reject unknown masses. A simple v0.2 robot MAY support one target at a time. Capacity and inventory MUST remain consistent through elevators, save/resume, and reset.

### Mission objective and event contracts

Objectives MUST define `id`, `type`, `targets` (IDs or a declared group selector), `requiredCount`, and optional `deliveryZoneRef`, `prerequisites`, `score`, `failureRule`. `requiredCount` MUST be an integer between zero and the number of resolved eligible targets; the objective MUST specify whether targets are counted when `located`, `secured`, or `delivered`. Objectives can be `rescueTargets`, `locateTargets`, or future typed objectives. Completion MUST be computed from event/state data, not from sprite positions or HUD state. Target events include `targetLocated`, `targetSecured`, `targetReleased`, `targetDelivered`, and `targetLost`; each has simulation tick, target ID, and relevant robot/zone IDs. Score events MUST be idempotent, preventing double points for repeated interactions.

**Illustrative mission objective:**

```json
{
  "id": "rescue-all",
  "type": "rescueTargets",
  "targets": ["victim-1", "victim-2"],
  "requiredCount": 2,
  "countState": "delivered",
  "deliveryZoneRef": "safe-zone",
  "autoDeliver": false
}
```

The schema MUST reject duplicate target references, unknown target/zone IDs, inconsistent required counts, and circular objective prerequisites. Mission success/failure precedence MUST be explicit (e.g., a target lost on the same tick as the final delivery). Default: process all tick events, evaluate failure conditions first, then completion; record one terminal outcome.

## 9B. Elevator and multi-entity transport contract

Elevators MUST define source and destination portal endpoints, permitted actor categories, capacity in occupancy units, activation rules, and destination collision checks. v0.2 may treat an elevator as one-robot-at-a-time transport. Cargo already secured by that robot travels with it and consumes the robot's capacity, not a second independent elevator passenger slot unless the elevator definition says otherwise. Loose targets and obstacles do not teleport automatically. Activation MUST fail safely if the destination is obstructed, an actor is ineligible, or the elevator is disabled. Both endpoints and any one-way restriction MUST be validated. Transit is atomic at a simulation tick for v0.2; optional animations cannot alter authoritative arrival state. Tests MUST cover cargo continuity and repeated activation.

## 9C. Portable library, dependency resolution, and saved sessions

**Library:** The runtime MUST distinguish built-in assets, user-imported packs, and curated community packs. A library index records installed package IDs, exact versions, provenance, licenses, and integrity metadata where available. Import MUST preview package contents and dependencies before installation; unresolved required references block play, while missing optional artwork may use a documented fallback. Local `file://` use MUST support explicit file import without assuming persistent browser filesystem access. A static web catalog MAY offer downloadable curated packages, but user submission requires a separate channel such as GitHub PRs. Artwork attribution MUST be preserved on export.

**Versions and migration:** `formatVersion` is a schema major version and package version is a separate semantic version. Readers MUST reject unsupported major versions with an actionable error; minor compatible extensions MAY be preserved. Migration functions MUST be explicit, deterministic, tested, and non-destructive; the original import remains available for re-export or recovery. Package identifiers and asset references MUST be namespaced; collisions and dependency cycles MUST fail validation rather than silently override installed content.

**Save-state:** A `SaveState` is separate from a `Mission` and MUST contain schema version, mission ID/version, resolved content package versions, simulation tick/time, robot pose and component state, target states and custody, elevator/door/hazard state, objective progress, score/event deduplication identifiers, and deterministic random seed/state where applicable. Save files MUST NOT rewrite level or robot definitions. Loading MUST verify compatible content and invariants; incompatible saves produce an explanation, not guessed repairs. Save/resume MAY be deferred beyond v0.2 Classic, but the schema boundary MUST be reserved now.

## 9D. Historical evidence and change governance

The evidence ledger MUST distinguish source observations, interpretations, and implementation decisions. Each historical claim records a stable claim ID, evidence reference (including timestamps where possible), confidence, reviewer, and date. Conflicting accounts MUST be recorded side by side; a designated historical reviewer chooses a provisional implementation with a rationale, not an undocumented assertion of certainty. A canonical mission release pins its level, robot, asset, and rule versions. Community remixes use distinct mission IDs and MUST NOT overwrite canonical historical assets. Historical corrections SHOULD include before/after evidence and a regression test.

## 10. Editor / creation studio (normative)

### 10.1 Purpose, scope, and separation of concerns

The editor MUST allow a nonprogrammer to create, test, save, reopen, and share a playable mission without editing JSON or source code. The editor is a client of the same simulation, content registry, and validators used by gameplay; it MUST NOT implement an independent approximation of game rules. Editing a **world** (floor geometry and placed entities), a **mission** (objectives, allowed robots, scoring, rules), and a **robot configuration** (selection and permitted component choices) are distinct operations, even when presented in one interface. A world MAY be reused by multiple missions.

The v0.2 editor MUST support the historically required two-floor case while its document model supports one or more floors, multiple elevators, and multiple rescue targets. It MUST NOT hardcode a two-floor maximum, one elevator, one robot, or one victim. Full robot-definition authoring, advanced hazard authoring, animation editing, and public upload services are outside the v0.2 minimum; they MAY be added later without changing the core document model.

### 10.2 Workspace and editing modes

The editor SHOULD present a central 2D floor-plan canvas, a floor selector, a tool palette, a selectable object/asset library, a property inspector, and a validation/results panel. The editor MUST expose these logical modes, which MAY share a single screen:

| Mode | Required v0.2 behavior | Later extension |
|---|---|---|
| World | Create/select/rename/reorder floors; resize within configured limits; paint/erase walls; select materials; place obstacles, doors, elevator endpoints, and robot spawns | More geometry and terrain types |
| Objects | Place, select, move, duplicate, configure, and remove rescue targets and delivery zones; choose target definitions and per-instance artwork overrides | Hazards, triggers, advanced interactions |
| Robots | Choose from validated installed robot definitions; set default/allowed robots and spawn; expose capacity and attachment compatibility for mission validation | Full robot configurator and component editor |
| Mission | Build objectives visually using target IDs/groups, counts, delivery zones, prerequisites, timer and success/failure settings | Complex scoring and scripted scenarios |
| Library | Browse built-in assets; preview names, thumbnails, versions, creator/license; select artwork; import and inspect custom content | Full package authoring and remote catalog integration |

The editor MUST display a visible distinction between **editing content** and **running a test session**. It MUST identify the currently edited world and mission, the selected floor, and unsaved changes. Editing a curated historical mission MUST require creating a distinct remix/copy unless an explicitly authorized historical-maintainer workflow is used; ordinary export MUST NOT silently replace canonical IDs.

### 10.3 Floor-plan tools and interaction contract

The minimum tool set is **Select**, **Pan**, **Wall Paint**, **Wall Erase**, **Object Place**, **Move**, **Duplicate**, and **Delete**. A selected entity MUST have an inspectable, editable property panel with its stable ID, type, floor, position, orientation when applicable, appearance reference, and type-specific fields. Selection MUST be distinct from painting to avoid accidental modifications. The editor SHOULD support mouse/pointer, touch, and keyboard interactions; it MUST provide keyboard-accessible alternatives for essential operations.

The canvas MUST support visible grid coordinates, configurable zoom and pan, snap-to-grid for tile geometry, and object positioning at fractional tile coordinates where supported by the world schema. Floor resizing MUST preview destructive changes and warn about objects or geometry that would fall outside the new bounds. Multi-cell operations MUST be treated as a single undoable action. Objects MUST be rendered with recognizable icons or thumbnails and textual identification; color alone MUST NOT indicate type, selection, or validation state. An entity cannot be placed into an invalid floor or outside map bounds; collisions and blocked spawns MUST be reported, not silently repaired.

### 10.4 Elevator creation and validation

An editor user MUST be able to place an elevator endpoint on one floor, place its matching endpoint on another floor, and link them visually using stable endpoint IDs. The inspector MUST expose destination floor/endpoint, permitted direction(s), activation rules, capacity, and arrival pose/clearance. The editor MUST show both ends of a selected connection, even when they are on different floors. It MUST support multiple independently named elevators and must not infer links solely from equal coordinates.

Validation MUST reject dangling endpoints, invalid destinations, conflicting endpoint IDs, impossible arrival placement, and unspecified reverse links when bidirectional travel is requested. If robot size, movable obstacles, doors, or hazards make reachability uncertain, report a warning rather than claiming a mathematically proven failure. Test-play MUST exercise the exact same elevator and cargo transition rules as normal gameplay.

### 10.5 Rescue targets, robot selection, and mission-objective builder

Users MUST be able to place zero or more independently identified rescue targets, duplicate them without duplicating IDs, select reusable target definitions, and choose per-instance artwork overrides. The inspector MUST show recovery requirements and whether the selected robot has compatible attachments and remaining cargo capacity. The editor MUST allow a mission to select a default robot and allowed robot set from installed definitions; full chassis/physics authoring is deferred. A robot selector MUST NOT imply that a robot can complete every mission.

The mission builder MUST provide a visual way to select specific targets or declared target groups, specify `requiredCount` and `countState`, choose a delivery zone where relevant, and configure `autoDeliver`, prerequisites, and supported failure/completion rules. It MUST display the resolved number of eligible targets and validate count bounds, missing references, incompatible robots, and prerequisite cycles. It SHOULD warn when no allowed robot can satisfy required recovery capabilities. A world with no targets is valid when the mission has a supported non-rescue objective; the editor MUST NOT require a victim in every level.

### 10.6 Document lifecycle, persistence, and portability

The editor MUST implement the following explicit user actions:

- **New**: create a new draft world and associated mission, or create a mission referencing an existing world; prompt before discarding unsaved edits.
- **Open Draft**: import a supported editable project document through an explicit file picker, validate it, and preserve supported optional extension fields.
- **Save Draft**: export a self-contained editable draft document or a documented draft bundle, preserving world, mission, references, authoring metadata, and supported extension fields. A successful download is not equivalent to silently saving over an existing file.
- **Validate**: show errors and warnings with entity/floor/property context and actionable explanations; never silently rewrite user data.
- **Test Play**: run a temporary simulation from the current in-memory draft, including unsaved changes, without mutating the editor document.
- **Publish/Export Mission**: validate and export a portable mission package including required custom artwork and declared dependencies; report any dependencies not embedded in the package.

The minimum persistence path MUST work in `file://` and static HTTPS environments using browser file selection and Blob-based download; no server, account, network connection, service worker, or persistent filesystem permission is required. Browsers MAY offer enhanced native save-to-file functionality where supported, but it MUST NOT be the only save path. A static GitHub Pages site cannot directly accept permanent community submissions; publication to the curated library requires a separate reviewed workflow. The editor MUST distinguish **editable draft format**, **published mission package**, and **runtime save-state**, and MUST NOT overwrite one with another.

Import/export MUST round-trip all fields supported by the declared schema version without loss. Unknown compatible optional fields MUST be preserved where feasible and must never be silently deleted by ordinary editing. Unsupported major versions MUST be rejected with a useful explanation; migration MUST be explicit and non-destructive. Required assets and version constraints MUST be checked before publishing. Imported ZIPs remain untrusted data subject to the validation rules in §8–9C.

### 10.7 Undo/redo and unsaved-change protection

The editor MUST provide undo/redo for world geometry, entity placement/movement/deletion, property edits, elevator links, and mission-objective edits. An individual user action, including a paint stroke or bulk operation, MUST be one coherent history entry. Undo MUST restore stable IDs, linked references, and the prior document state; redo MUST reproduce the same result. Starting or ending test-play MUST NOT erase the edit history. New edits after undo MAY discard the redo branch, with consistent behavior. Opening a different draft or starting a new project MUST warn about unsaved changes; a downloaded export MAY mark the draft as saved only when the application can establish the export completed, otherwise it SHOULD communicate that the user must retain the downloaded file.

### 10.8 Test-play isolation and editor restoration

Test-play MUST use a validated snapshot of the in-memory editor draft, not a second mutable reference to the editor document. The simulation MUST reset its robot, target, cargo, elevator, objective, timer, and hazard state at the beginning of a test. Ending a test MUST return to the unchanged draft, retaining active floor, selection, viewport, property panel, and undo history. A failed validation MUST block play for errors that make the mission unsafe or undefined; nonfatal warnings MAY allow play with visible notice. Testing MUST work offline and use the same input and rendering adapters as ordinary gameplay.

### 10.9 Validation severity and actionable feedback

Validation MUST separate **errors** (cannot publish/play) from **warnings** (playable but suspicious) and **information** (advisory). Each diagnostic SHOULD include a stable rule code, human-readable explanation, and where possible a direct link to the offending floor, entity, or field. Minimum error checks: invalid map dimensions/rows, unknown IDs or asset references, duplicate entity IDs, out-of-bounds placement, blocked spawns, invalid elevator links/arrival, invalid objective counts or cycles, incompatible schema versions, and missing required package dependencies. Minimum warnings: possibly unreachable objectives, missing optional art with fallback, likely incompatible robot/target combinations, and unknown historical values presented as provisional. The validator MUST NOT claim full reachability proof in dynamic worlds with doors, hazards, or movable objects.

### 10.10 Minimum acceptance walkthrough

A ChiBots member with no coding experience MUST be able to: (1) create a two-floor building; (2) draw rooms and obstacles; (3) link an elevator; (4) choose a library robot and place its spawn; (5) place three rescue targets, one with imported custom artwork; (6) define an objective to deliver two of the three; (7) test the unsaved draft, return to editing, and undo an edit; (8) export the draft, close/reopen the browser, and import it with no loss of supported fields; (9) export a playable mission package; and (10) have another member import and play that package offline with the artwork present. Acceptance MUST verify that the historical canonical mission is not overwritten and that errors/warnings identify invalid references and impossible objective counts.

### 10.11 Implementation sequence and deferred features

**Internal editor stage (required for public v0.2):** floor canvas, wall tools, entity placement/selection/properties, linked elevators, target and rescue-zone placement, robot selection, basic objective builder, validation, undo/redo, draft import/export, and isolated test-play. **Internal sharing stage (required for public v0.2):** custom image import/preview, asset dependency reporting, package export/import, and offline cross-machine test. A basic built-in artwork picker MUST exist in public v0.2; advanced sprite animation, full robot-definition authoring, hazard editor, complex scoring, community publishing UI, and cloud collaboration MAY follow in later releases. The public v0.2 release MUST include both the historical reconstruction and the required editor/sharing features; only the explicitly listed later enhancements may be deferred.

## 11. Mission rules and historical fidelity

Mission definitions specify entry world, default/allowed robot, objectives, completion/failure criteria, timer mode, scoring, and allowed interactions. Objectives MUST reference concrete target IDs or declared groups and express required counts; a mission with no rescue targets MAY define other objectives. The historical mission should reproduce the original robot-operator experience (camera-centric driving, finding and recovering a victim, returning to safety), but specific mechanisms remain provisional until verified.

Maintain `docs/historical-evidence/ledger.md` with each claim, source (video timestamp, photograph, physical artifact, witness), confidence (`confirmed`, `estimated`, `unknown`), and implementation consequence. Unknowns are clearly marked in-game documentation. Keep historical mission updates reviewed separately from general engine changes. Preserve old canonical releases and allow community remixes under distinct IDs.

## 12. Testing and quality gates

**Core tests:** tile parsing and raycasting; collision with walls/entities; robot command limits; interaction distance/facing/occlusion; floor transitions preserving cargo; multi-target rescue and delivery; gripper/cargo compatibility; objective count and failure conditions; asset override/fallback resolution; schema validation; import/export round-trip; malformed/untrusted ZIP handling; deterministic fixed-step simulation; mission completion.

**Portability matrix:** direct `file://` launch on at least current Chrome/Edge and Firefox desktop; static HTTPS deployment; keyboard, touch, and gamepad smoke tests on applicable devices; fully disconnected operation; no network requests or console errors. Browser-specific restrictions must be documented. Mobile Safari is a target to test, not an unverified promise.

**Performance:** preserve responsive rendering on an ordinary event laptop. Establish measured frame-time and memory budgets after a reference device is selected; do not invent numerical performance guarantees.

**Accessibility:** remappable controls SHOULD be supported eventually; keyboard-accessible menus, visible focus, readable HUD, and alternatives to color-only indicators MUST be considered in v0.2.

## 13. Collaboration and governance

GitHub repository is the source of truth for code, schemas, issue tracking, releases, and curated content. Group discussion can happen on the ChiBots Google Group; decisions are captured in repository issues/ADRs so they are not lost in email threads.

Suggested issue labels: `history`, `engine`, `editor`, `robot`, `assets`, `mission`, `documentation`, `good-first-issue`, `bug`, `needs-evidence`. Require small PRs, review, test instructions, and license/attribution metadata for contributed artwork. Designate a technical integrator and a historical-content reviewer; no unreviewed changes to canonical mission assets.

A contributor can submit a floor plan, photo, level JSON, robot specification, art pack, bug report, or code. Nonprogrammer submissions should have a documented intake path.

## 14. Milestones and acceptance criteria — approved v0.2 launch

**Release contract:** v0.2 is one publicly usable **game platform prototype**, not just a Classic demo. All v0.2 launch capabilities below are REQUIRED before announcing the nonprogrammer creation workflow as available. Internal checkpoints are implementation stages, not public feature cuts.

| Stage | Deliverable | Exit gate |
|---|---|---|
| Baseline | Archive existing v0.1 generated by Codex | Immutable fixture; record control sequences and pose tolerances |
| Foundation | Versioned content model, simulation/render separation, bundled offline build | Two independent data-defined levels load; local `file://` and HTTPS pass |
| Multi-floor | Elevator endpoints, cargo, objectives, validated mission | Two-way rescue path works; failure cases tested |
| Editor | **Create Your First Mission** guided workflow; floor and mission editor | Nonprogrammer creates two-floor mission without editing code |
| Assets | Generic generated library **and** provisional video-inspired Classic library; custom image import | Canvas texture readback, provenance, fallback, imported images work offline |
| Sharing | Safe ZIP import/export containing level, mission, referenced assets and attribution | Second offline machine imports and plays custom-art mission; malformed ZIP rejected |
| Public v0.2 | Classic-inspired mission, event mode, docs, community intake | End-to-end launch checklist passes; known historical estimates disclosed |

**Implementation capacity assumption:** Codex MAY be the only code implementer. Do not rely on volunteer programmers or an online service to deliver v0.2. Invite feedback, artwork, ideas, testing and levels as equally valid contributions. Each stage must leave the repository buildable and testable.

### First implementation issues

1. Preserve v0.1 as regression fixture; record input sequences, expected poses and numerical tolerances.
2. Begin the historical video evidence ledger **in parallel** with engineering; see `docs/history/VIDEO_RECONSTRUCTION_PLAN.md`.
3. Run a `file://` graphics spike: bundled textures, canvas pixel readback, user-imported images in Chrome/Edge and Firefox, with network disconnected.
4. Define versioned JSON Schemas for world, mission, robot, target, assets, package manifest and draft; validate all examples.
5. Build the reusable content loader and simulation boundaries; prove two independent missions load without Classic-specific code.
6. Implement linked elevator endpoints, custody/event progress and objective logic.
7. Build the nonprogrammer guided editor, art picker/import, and safe package exchange.
8. Deliver Classic-inspired mission, kiosk mode, documentation, and community launch materials.

## 15. Approved choices and remaining implementation decisions

**Approved:** game platform as primary product; v0.2 includes visual editor and portable custom-art sharing; Codex-only implementation is viable; two art libraries; guided first mission; video evidence track; event mode; MIT code licensing and CC BY 4.0 for rights-cleared original project art, with CC0 allowed for generic assets. See `docs/policies/LICENSING_AND_ASSETS.md` and `CONTRIBUTING.md`.

**To resolve during implementation:** precise historical geometry/rules; media permissions and attribution; browser/version support matrix; maximum map/entity/image/ZIP sizes; first JSON Schema versions; authoring UI keyboard map; concrete submission intake contact; named reviewers and escalation procedure; accessibility testing; supported import migration policy; whether optional save/resume ships in v0.2. Unresolved decisions MUST be tracked in GitHub issues rather than silently assumed.

**Architectural commitment:** the Classic mission is a data-defined client of the same engine and editor as community missions. No hardcoded Classic-specific game logic. Preserve canonical historical content and allow explicitly labeled remixes.

## 16. Draft.3 review checklist and scenario acceptance tests

The following are required design review scenarios; automated integration tests SHOULD implement them before the corresponding feature is marked complete.

1. **Classic reconstruction:** One evidence-backed rescue target, historical robot configuration, two floors and elevator; pickup and return-to-zone behavior matches documented evidence. Placeholder artwork is clearly labeled if source imagery is unavailable.
2. **Two-victim community mission:** Two targets on separate floors, different sprites, one-slot robot, objective `requiredCount=2`; player must deliver separately; no duplicate scoring; save-state model can represent halfway progress.
3. **Custom gripper robot:** A robot with incompatible or absent gripper can observe but not secure a target; replacing the component changes capabilities but not automatically the robot sprite; compatible gripper succeeds within range.
4. **Capacity/transport:** One-slot robot cannot secure a second target; elevator preserves secured cargo; blocked destination prevents transport without losing cargo.
5. **Asset import:** A package supplies a custom target sprite; per-instance override takes precedence; missing optional art falls back with warning; missing required content blocks loading; ZIP path traversal and duplicate IDs are rejected.
6. **Objective edge cases:** Zero-target mission with non-rescue objective is valid; target count exceeds eligible targets is invalid; lost-target failure and final delivery on the same tick resolve deterministically.
7. **Portability:** Import/export and replay work offline via `file://` and from GitHub Pages; no automatic network dependency.

## 17. Additional normative contracts for public v0.2

### 17.1 Asset libraries and provenance

Ship **(A) Generic Starter**, with original/generated walls, floors, robots, elevator, obstacles, targets, zones, decorations and reliable programmatic fallbacks; and **(B) Classic-Inspired**, with newly created art based on timestamped observations of the original video. A generated *canvas/sprite sheet* is a design source, not a usable asset library until individual tileable textures and transparent sprites are sliced, named, sized, tested and registered. Store stable IDs, dimensions, source/provenance, creator or generator, usage terms, and attribution. Mark uncertain reconstructions provisional. Core graphics MUST be bundled in the offline release (prefer embedded data URIs) and tested for canvas pixel readback. Do not commit or redistribute original video frames without rights clearance.

### 17.2 First mission and creation lifecycle

A prominent **Create Your First Mission** action MUST guide a novice through choosing a starter template, drawing/editing a floor, adding spawn/targets/zone, linking floors when needed, selecting built-in artwork or importing an image, choosing objectives, validating, test-playing a *clone*, returning to the unchanged editor draft, and exporting a portable file. Support a simple one-floor mission first, then a two-floor tutorial. Errors MUST identify affected objects and how to repair them. Preserve the author's draft and undo stack across test-play.

### 17.3 Import, export, and draft safety

Use plain JSON drafts when only built-in art is referenced; use a **self-contained ZIP** when user media must accompany the draft. Publish playable mission packages as versioned ZIPs containing content, dependencies, license/attribution manifest and all non-built-in assets. Bundle any ZIP implementation locally; do not rely on a CDN. Enforce path normalization, limits on compressed and decompressed sizes, file count, nested archives, and image dimensions; reject executable code, unsafe paths, duplicate IDs, unknown mandatory schemas, and unsupported MIME types. A `file://` browser cannot promise direct overwrite or persistent autosave: use explicit download/save confirmation, unsaved-change warnings and optional best-effort recovery only. Do not claim that a download completed merely because a Blob URL was triggered.

### 17.4 Rescue progress and interactions

Custody/location states describe the *present*; historical progress flags or events record whether a target was **ever located**, **ever secured**, or **delivered**. A locate objective MUST NOT regress when a located target becomes secured. Score each event at most once per target and objective; define deterministic event precedence on a shared tick. Effective grasp range is the **minimum** of robot attachment range, target recovery range, and any mission limit, subject to line-of-sight/compatibility checks. Define a discovery rule in mission configuration: explicit proximity/visibility thresholds or a deliberate interact action, with default and exact observation source documented. Do not expose omniscient target positions as player sensors by accident. For v0.2, nonfunctional doors MAY be decorative; functional doors require explicit open/close state, collision rules, and control affordance. `Restart` resets a session; `Replay` means recorded input playback and is NOT a v0.2 requirement unless separately specified.

### 17.5 Event mode

Provide visible controls, mission instructions, one-action restart, configurable session time limit, idle reset/attract screen, and editor lockout/hiding for public exhibition. Modern accessibility/assist options (such as minimap) MUST be labeled separately from historically evidenced operator controls. No hidden dependence on internet connectivity.

### 17.6 Reproducibility, continuity, and quality

Commit readable source, build commands, lockfiles, licenses, content schemas, tests, sample mission, and release procedure. Generated bundles MUST be reproducible from pinned dependencies and documented build steps; avoid untracked local secrets and external assets. Run unit/integration tests for target event history, elevator round trips, cargo, invalid objectives, import security, and canonical ID protection. Run browser smoke tests on `file://` and HTTPS, including imported textures and offline mode. Maintain contributor-friendly issue templates and a non-GitHub submission option before public launch.

### 17.7 Governance and contribution policy

Project code is MIT-licensed subject to verifying all existing code/dependency rights. Original project art is CC BY 4.0 where licensing authority exists; CC0 is acceptable for reusable generic art. Historical footage, photos, trademarks and third-party work are NOT automatically covered. Contributors retain ownership and grant distribution/adaptation rights under their declared compatible license; acceptance does not transfer copyright. Public submission requires a provenance and rights declaration, attribution metadata, and review. Curated canonical historical changes need evidence and designated review; community remixes use distinct IDs. See `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `docs/policies/LICENSING_AND_ASSETS.md`, and `docs/policies/CONTENT_REVIEW.md`.

### 17.8 Launch acceptance walkthrough

A member with no programming skills must open the bundled or hosted game, play the provisional two-floor Classic mission, create a new level via the guided workflow, choose both generic and Classic-inspired built-in assets, import a custom sprite, configure two-floor elevator and rescue objectives, test-play, save/reopen the editable draft, export a self-contained mission ZIP, and have a second member import and play it offline. Event mode must reset safely; canonical Classic content must remain unchanged. Any failure blocks claiming v0.2 is ready for community creation.
