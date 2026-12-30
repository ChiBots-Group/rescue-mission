# Pac-Man Maze Rescue

A fan-made, arcade-themed community mission package for **ChiBots: Rescue Mission v0.2** (`stage 6D`), showcasing custom mission ZIPs, a full 11-slot themed artwork library, and a custom robot profile.

![Top-down maze overview](preview_topdown.png)

## Files

| File | Description |
|---|---|
| `pacman-rescue-mission.zip` | Playable `missionPackage` ZIP (`117 KB`) — load directly in **Play → Open Mission ZIP** |
| `pacman-art-library.zip` | Optional standalone `chibots-art-library-v1` theme pack (all 11 overridden slots) |
| `pac-bot-robot.zip` | Optional standalone `chibots-robot-v1` robot profile (**Pac-Bot MK-I**) |
| `build_pacman_mission.py` | Pure-Python generator script (no external dependencies) that rebuilds all PNGs, ZIPs, and previews |
| `preview_topdown.png` | Top-down 28×31 maze layout preview |
| `preview_artwork.png` | Sprite & texture sheet including open/closed Pac-Bot grippers |
| `preview_fpv_spawn.png` | First-person view from Pac-Man's starting position |
| `preview_fpv_pellet.png` | First-person view approaching a corner Power Pellet |
| `preview_fpv_ghosthouse.png` | First-person view of the Ghost House gate and ghost murals |

## How to Play

1. Download **`pacman-rescue-mission.zip`** from this folder.
2. Open [ChiBots: Rescue Mission](https://chibots-group.github.io/rescue-mission/).
3. Click **Play → Open Mission ZIP**, select `pacman-rescue-mission.zip`, and click **Start mission**.
4. **Controls:**
   - **WASD / Arrow keys** (or on-screen buttons) to drive and turn
   - **E** to recover or deliver a Power Pellet
   - **M** to toggle the minimap
   - **R** to restart

**Goal:** Recover all **4 Power Pellets** from the corners of the maze and return them to the glowing Start Zone.

## What's Inside

- **Faithful 28×31 arcade maze** (`arcade-maze`, 298 reachable open cells — fits within the v0.2 schema's 32×32 limit)
- **Start / Delivery Zone (`pacman-start`) & spawn:** placed at Pac-Man's starting position (`x = 14.0, y = 23.5`, radius `0.72`, facing west)
- **4 Power Pellet targets:** placed at the 4 classic corner power-up locations — `(1.5, 3.5)`, `(26.5, 3.5)`, `(1.5, 23.5)`, and `(26.5, 23.5)`
- **18 original procedural PNG textures:** neon blue double-rail maze walls, Pac-Dot floor tiles, glowing Start pad, Power Pellet target sprites, seamless double-wide Ghost House gate with peering eyes, Blinky/Pinky/Inky/Clyde wall murals (pre-flipped horizontally so text reads forwards in the raycaster), Bonus Cherry plaque, and Warp Tunnel portal ends
- **Custom robot — Pac-Bot MK-I:** `radius: 0.18`, `speed: 3.1`, `turnSpeed: 3.4`, `gripperReach: 1.15`, `night` arcade dashboard skin, custom nose graphic, and open/closed yellow chomp-jaw grippers

*(Note: because v0.2 elevator endpoints link two separate floors, the left and right warp tunnels are styled as decorative portal walls rather than same-floor teleporters.)*

## First-Person Previews

| Start Corridor | Power Pellet | Ghost House & Murals |
|---|---|---|
| ![Start corridor](preview_fpv_spawn.png) | ![Power Pellet](preview_fpv_pellet.png) | ![Ghost House](preview_fpv_ghosthouse.png) |

![Artwork library sheet](preview_artwork.png)

## Rebuilding

```bash
python3 build_pacman_mission.py
```

Compatibility target: `core/foundation` `0.2.0` and `chibots-artwork` `0.2.0`.

## Submission Rights Declaration & Licensing

- **Credit:** `ChiBots / gurusoft242`
- **Code (`build_pacman_mission.py`):** **MIT License**
- **Original procedural artwork & mission/theme data:** **CC BY 4.0** (attribution: `ChiBots / gurusoft242`)
- **Origin / provenance:** All PNG textures and JSON definitions were procedurally generated from scratch using `build_pacman_mission.py` with AI assistance (Antigravity / Gemini). No ROM rips, screenshots, or official game assets are included.
- **Third-party material / trademarks:** Names and references such as *Pac-Man* and the ghost names (*Blinky*, *Pinky*, *Inky*, *Clyde*) are third-party trademarks (Bandai Namco) and are **not** covered by the CC BY 4.0 or MIT licenses. They are referenced solely as a non-commercial community fan tribute for v0.2 testing, subject to ChiBots maintainer review per `docs/policies/LICENSING_AND_ASSETS.md`.
- **Historical claims:** None — this is a community/arcade-themed test mission, not a historical reconstruction of the original Robot Search & Rescue attraction.
- **Authority:** Contributor affirms authority to share the original code and generated mission/artwork files under the licenses above.
