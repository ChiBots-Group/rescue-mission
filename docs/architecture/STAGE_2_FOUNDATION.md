# Stage 2 foundation checkpoint

The root `index.html` remains the published v0.1 game. Build the foundation
separately with Node 22 or later, without installing packages.

```sh
node tools/build-foundation.mjs
node --test tests/unit/*.test.* tests/stage-2/*.test.cjs
```

Open `dist/foundation/index.html` directly, or serve it unchanged under a
static HTTPS site path. It embeds the classic script and built-in records.
Select the prototype compatibility mission or Training Room. In Training
Room, drive east to the blue target, recover within reach, then reverse to the
green zone. For the prototype, use the route captured in the regression tests.

The content registry validates structure and resolves references before play.
The checked-in JSON Schema describes the same foundation records for tooling.
Runtime validation additionally checks equal row widths, unique IDs,
typed references and spawn and target placement. Content is immutable.
The renderer gets a privileged snapshot. Controls submit fixed-tick commands
and observation exposes only limited session and recovery feedback.

The current manifest and draft records are internal foundation examples. They
do not define the exchange formats or claim to support package installation.
The world projection exercised here is single-floor and contains one rescue
target. Multi-floor entities, obstacle rendering and interaction semantics,
package dependency resolution, the editor and public launch content need
later increments. Keep these record shapes internal until the full versioned
exchange schemas are reviewed against the architecture specification.

## Verification

Automated checks exercise registry failures, collision queries, camera rays,
command limits, fixed-tick reproducibility, full delivery on both missions and
initialization and mission switching in a browser API test harness. The user reported a macOS Firefox 162.0.2 (aarch64) direct-file pass
when opening from both the link and Finder. Both missions worked, including
keyboard controls, minimap, target recovery and the delivery zone. The user also confirmed the [Stage 2 GitHub Pages HTTPS preview](https://chibots-group.github.io/rescue-mission/preview/stage-2/) passed in Firefox and Chrome 159.0.8154.113 (Official Build, arm64).

The header links to the ChiBots website and the project repository in separate
tabs so players can keep the game open.
