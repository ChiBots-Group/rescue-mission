# ChiBots: Rescue Mission

**A classic robotics challenge, reimagined as a browser game — and a platform for building your own robot rescue adventures.**

*An open community project from [ChiBots — Chicago Area Robotics Group](https://chicagobots.org/).*

[**Play the v0.2 Development Preview**](https://chibots-group.github.io/rescue-mission/) · [**Play v0.1**](https://chibots-group.github.io/rescue-mission/legacy/v0.1/) · [**Share an Idea or Report a Bug**](https://github.com/ChiBots-Group/rescue-mission/issues) · [**Contribute**](CONTRIBUTING.md)

## What Is ChiBots: Rescue Mission?

Years ago, members of ChiBots built and operated a physical attraction called **Robot Search & Rescue**.

Participants remotely controlled a robot through a miniature, two-story building. Their challenge was to navigate the environment, locate a rescue target, retrieve it, and return safely. The attraction combined robotics, remote operation, problem-solving, and a little friendly competition.

We're bringing that experience back in two ways:

1. **Recreating the original attraction as a video game**, preserving its history and giving a new generation of robotics enthusiasts an opportunity to experience it.
2. **Building a reusable game platform** where anyone can create new environments, missions, robots, and challenges — without needing to write software.

The historical recreation is our starting point, not our limit.

Our goal is a project that can grow with the creativity of the ChiBots community.

## Play the Game

### [Open the v0.2 development preview](https://chibots-group.github.io/rescue-mission/)

Play the two-floor training rescue or Navigation Challenge from the mission
picker. Select **Create Mission → New Mission** to design and test a level,
add built-in or imported artwork, save a draft, or export a playable mission ZIP.
Use **Open mission ZIP** to play a shared package.

The [original v0.1 prototype](https://chibots-group.github.io/rescue-mission/legacy/v0.1/)
is available as a separate game.

### Controls

| Action | Keyboard |
|---|---|
| Drive forward | W or ↑ |
| Reverse | S or ↓ |
| Turn left | A or ← |
| Turn right | D or → |
| Recover or deliver a target | E |
| Use the elevator | F |
| Toggle minimap | M |
| Restart mission | R |

Touch controls are available on supported devices. A physical gamepad can also be used for driving and recovery.

The current two-floor mission is a training layout. The evidence-based Classic
mission and exhibition mode are under development.

### Play Offline

The current game is self-contained. You can download `index.html` from the repository and open it directly in a browser without a server or internet connection.

## The Original Robot Search & Rescue

The original attraction was a real-world robotics challenge built by ChiBots members.

It featured a two-level environment, an elevator, and a robot that participants operated remotely to perform a rescue.

We're studying surviving footage and gathering members' recollections to reconstruct the experience.

**Watch the original attraction:**

[Robot Search & Rescue — Historical Video](https://youtu.be/WV8xLb2jJJ0)

The video provides an important starting point, but not every detail is known. Our reconstruction will distinguish between:

- **Observed history:** Features and behavior supported by video, photographs, or other evidence.
- **Informed estimates:** Reasonable interpretations of incomplete evidence.
- **Gameplay additions:** New elements introduced to make the game understandable, accessible, or enjoyable.

We welcome help from anyone who remembers the original attraction, operated it, helped build it, or has photographs, drawings, documentation, or stories to share.

See our [Historical Video Reconstruction Plan](docs/history/VIDEO_RECONSTRUCTION_PLAN.md).

## Where We're Going: Version 0.2

Version 0.2 is our first major development milestone.

Rather than building a single fixed game, we're developing the foundation of a **robot rescue game creation platform**.

Our target is a playable prototype that also lets nonprogrammers begin creating and sharing their own content.

### v0.2 Capabilities

**A richer rescue experience**

- Multiple floors and elevator travel
- Configurable rescue targets and objectives
- Robot definitions and configurable capabilities
- A first-pass recreation of the original Robot Search & Rescue attraction

**A visual mission editor**

- Draw and edit building layouts
- Add walls, obstacles, doors, and elevators
- Place robots, rescue targets, and rescue zones
- Configure mission objectives
- Test a mission directly from the editor

**Artwork and customization**

- A generic starter library of robot, building, and rescue graphics
- A second collection inspired by the original attraction
- Import custom PNG and WebP artwork
- Assign artwork to objects and environments

**Sharing and portability**

- Save and reopen work
- Export missions with their required artwork
- Import packages created by other members
- Play and edit without requiring an online account or backend service

The development preview includes the mission editor, themed artwork libraries,
custom robot profiles, live skin and gripper previews, mission ZIP exchange,
and exhibition mode. The Classic reconstruction remains provisional.
The preview is ready for member testing. Public release acceptance remains open.

### Testing the development preview

Open the [live game](https://chibots-group.github.io/rescue-mission/) over HTTPS.
Choose Training Room for a first run, then try Navigation Challenge and
Two-Floor Rescue. Settings includes layout and skin previews and a controls guide.
Create provides map, objective, artwork, robot and Save/Load editors.

For disconnected testing, open the standalone HTML build using `file://`.
Export a playable mission ZIP from Create and load it from Play on another
machine. See the [acceptance checklist](docs/qa/V0_2_ACCEPTANCE.md) for
browser, device and offline checks and how to record results.

Exhibition mode is available in Settings for supervised event sessions.
It supports a selected mission, time limit, idle reset and optional fullscreen.
Exit exhibition to return to normal navigation.

See the [Architecture and Content Specification](docs/architecture/RESCUE_MISSION_SPEC.md) for technical details.

## Help Build the World

**You don't need to be a programmer to participate.**

In fact, one of our main goals is to make it possible for members to contribute without writing any code.

There are many ways to help:

| Your interest | How you can contribute |
|---|---|
| Playing games | Test prototypes and report problems |
| Robotics | Suggest robot designs, sensors, and challenges |
| Game design | Invent missions, obstacles, and objectives |
| Art and graphics | Create textures, sprites, and robot artwork |
| History | Share memories or records of the original attraction |
| Level design | Build and share environments with the mission editor |
| Software development | Help with the engine, tools, tests, and documentation |

We're interested in what the community wants to create. New missions don't have to recreate the historical attraction. They could involve warehouse navigation, maze solving, object collection, disaster response, or entirely original robotics challenges.

Development is being organized so the project can move forward even with a small implementation team. Community participation is an opportunity to shape the result, not a requirement for progress.

### Have an Idea?

[Open a GitHub Issue](https://github.com/ChiBots-Group/rescue-mission/issues) and tell us about it.

Ideas, suggestions, bug reports, and historical recollections are welcome. A separate submission route for members who don't use GitHub is planned but has not yet been configured.

For artwork and other contributions, please review [CONTRIBUTING.md](CONTRIBUTING.md) before submitting.

## Development Status

| Milestone | Status |
|---|---|
| v0.1 — First playable rescue game | Complete |
| Stage 1 — Baseline preservation and offline artwork experiments | Complete |
| Stage 2 — Data-driven game foundation | Merged |
| Stage 3 — Two-floor rescue and elevator | Merged |
| Stage 4 — Guided mission editor | Merged |
| Stage 5 — Artwork and mission packages | Merged and deployed to Pages |
| [Stage 6 — Public experience and release readiness](docs/architecture/STAGE_6_PUBLIC_EXPERIENCE.md) | Development preview deployed; acceptance pending |
| v0.2 public release | Pending member testing, rights review and release approval |

### Stage 1: Preserving What Works

Before expanding the game, we preserved the original v0.1 prototype as an immutable regression fixture and introduced automated tests.

The baseline covers driving, turning, collision behavior, target recovery, mission completion, and reset behavior.

We also tested the browser capabilities needed for offline artwork exchange, including PNG/WebP image decoding, canvas rendering, and ZIP download/import.

These experiments support the portability design but are not yet the production mission-package implementation.

See [Stage 1 Baseline and Portability](docs/architecture/STAGE_1_BASELINE_AND_PORTABILITY.md).

## For Developers

The project is designed around a few important principles:

- **Offline-first:** Normal gameplay and editing should work without a server or internet connection.
- **Static hosting:** Releases should also work on GitHub Pages or similar static hosting.
- **Data-driven content:** Missions, levels, robots, and assets should be defined as portable data rather than hardcoded game logic.
- **Separation of concerns:** Simulation, rendering, controls, editing, and content validation should remain independent.
- **Safe content import:** Community packages must be validated and must not execute arbitrary code.
- **Historical preservation:** The original prototype and documented evidence should remain available as the platform evolves.

### Repository Structure

```text
index.html                  Generated Pages entry point
legacy/v0.1/index.html      Original playable v0.1 prototype
src/                       Application, simulation, editor, and renderer
content/                   Built-in missions, artwork, and schemas
tools/                     Build scripts
preview/                   Staged Pages builds
tests/fixtures/             Preserved v0.1 baseline and test data
tests/unit/                 Automated regression tests
tests/portable/             Offline artwork portability experiment
docs/architecture/          Platform specification and design
docs/history/               Historical reconstruction research
docs/policies/              Content and licensing policies
CONTRIBUTING.md             Contribution guidelines
CODE_OF_CONDUCT.md          Community conduct guidelines
```

See the [mission package format](docs/content-format/MISSION_PACKAGE_V1.md)
for the published schema and dependency rules.

### Running the Tests

Use Node.js 22 or later. No package installation is required.

From the repository root:

```bash
node tools/build-foundation.mjs
node --test tests/unit/*.test.* tests/stage-2/*.test.cjs tests/stage-3/*.test.cjs tests/stage-4/*.test.cjs tests/stage-5/*.test.cjs
```

The portable build is generated at `dist/foundation/index.html`. To rebuild
the Pages root and archived v0.1 together, run
`node tools/build-foundation.mjs --pages-root`. The outputs are
`dist/pages/index.html` and `dist/pages/legacy/v0.1/index.html`.

To generate the offline artwork experiment:

```bash
python3 tests/portable/make-probe.py
```

Then open `tests/portable/probe.html` directly in a browser.

The portability probe is a technical experiment, not the production asset importer.

### Architecture

The planned architecture separates the application into:

```text
        Game / Editor / Library
                  |
         Validated Content
                  |
           Simulation Core
                  |
        Rendering and HUD
                  |
        Browser / Controls
```

This allows the same engine to run the historical recreation and community-authored missions.

Future integrations with AI agents, robotics interfaces, or external tools may be explored, but they must not become dependencies for ordinary offline play.

## Licensing and Content Rights

The project proposes a mixed licensing approach:

- **Software:** MIT License for original project code, subject to final rights and dependency review.
- **Original project artwork:** Creative Commons Attribution 4.0 (CC BY 4.0), where ChiBots has the necessary rights.
- **Generic reusable artwork:** CC0 may be used where appropriate.
- **Historical footage, photographs, logos, and third-party content:** Subject to their own ownership and permissions.

The formal licensing review is not yet complete. Do not assume that all repository content, historical media, or future contributions are covered by a single license.

See [Licensing and Asset Policy](docs/policies/LICENSING_AND_ASSETS.md).

## About ChiBots

[ChiBots — Chicago Area Robotics Group](https://chicagobots.org/) brings together people interested in robots, electronics, programming, engineering, and hands-on experimentation.

Our members explore robotics through personal projects, demonstrations, discussions, and collaborative activities.

You don't need to be a professional engineer or an experienced programmer to join the conversation. Curiosity and an interest in robots are enough.

**Learn more:** [chicagobots.org](https://chicagobots.org/)

## Join the Mission

We're rebuilding a piece of ChiBots history while creating something new.

Whether you want to drive a rescue robot, design an impossible maze, build a virtual robot, contribute artwork, or help preserve the original attraction's story, there's a place for your ideas.

**[Play the Development Preview](https://chibots-group.github.io/rescue-mission/) · [Explore the Repository](https://github.com/ChiBots-Group/rescue-mission) · [Get Involved](CONTRIBUTING.md)**

*Built by ChiBots, inspired by Robot Search & Rescue, and designed for whatever our community dreams up next.*
