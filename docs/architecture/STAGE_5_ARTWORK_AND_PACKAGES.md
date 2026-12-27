# Stage 5 artwork and sharing checkpoint

Build with Node 22 or later. Open the generated HTML directly or serve it as
static files. The build embeds every script. The published v0.1 entry point
and earlier Pages previews are unaffected. The build also has a
[separate HTTPS preview](https://chibots-group.github.io/rescue-mission/preview/stage-5/).

```sh
node tools/build-foundation.mjs
node --test tests/unit/*.test.* tests/stage-2/*.test.cjs tests/stage-3/*.test.cjs tests/stage-4/*.test.cjs tests/stage-5/*.test.cjs
```

1. In **Create Mission → Entity properties**, select a floor containing a
   target, then select the target. Enter the artwork title, creator, and
   license or permission terms. Choose a local PNG or WebP. The artwork
   applies to that target and appears in the inspector and test play.
2. **Download draft** saves ZIP for image-bearing drafts and JSON for drafts
   with built-in art only. Use **Open draft** to continue editing. Drafts
   with artwork retain the custom image library and credit metadata.
3. **Export playable mission ZIP** validates the mission and includes used
   images, credits and the built-in library version. Open a fresh copy of
   the Stage 5 build and use **Open mission ZIP** in the main game to review
   and load the mission, then press **Start mission**.

Image-bearing drafts and playable packages have distinct manifest kinds.
The preview accepts a bounded subset of ZIP STORE with JSON, PNG and WebP
entries. It verifies local and central headers, allowed paths, sizes, entry
uniqueness, checksums, declared files, reference integrity and the exact
built-in library version. Browser image decoding checks the declared
dimensions. Maximums are 2 MB and 1024 pixels per image side, 24 images,
12 MB total artwork and 16 MB archive size. Playable export includes referenced
artwork only. No network dependency or custom script loading is involved.

This checkpoint covers custom target artwork, built-in artwork for other
surfaces and entities, and exchange using the preview package format.
Reviewable historical artwork and the offline cross-machine acceptance test
remain open. Browser UI automation uses a
simulated image decoder. A desktop HTTPS smoke test imported a real PNG, exported the playable ZIP,
and reopened the downloaded file with the expected artwork credits.
The user subsequently confirmed on iPhone Safari that creator prefill, license
help, and the artwork ZIP round trip worked. The offline cross-machine import
still needs verification.

The artwork form remembers the creator from the last successful import using
local browser storage when available. The player can edit the prefilled name.
When storage is blocked, the form still keeps the name for the current page.
The license picker offers CC0, CC BY, CC BY-SA, and a field for another license
or permission. **Explain licenses** opens a short guide with links to the
license deeds and the ChiBots asset policy.

## Built-in artwork picker

Open **Built-in artwork library** in the mission editor. Choose Generic
Starter or Classic-Inspired, choose a use, and apply it to the current floor,
the selected entity, or the mission robot overlay. Changes participate in undo
and the test-play snapshot. **Restore Default Artwork** removes the override.

Both collections contain embedded 16 × 16 PNGs for walls, floors, targets,
elevators, obstacles, doors, zones, and the robot overlay. Classic-Inspired
is marked provisional. The elevator frame references an eyewitness account
of the button bar. Colors and geometry are illustrative, and publication
licensing authority remains for ChiBots review. The catalog records source,
creator, dimensions and licensing status. Regenerate the catalog with
`python3 tools/make-artwork-library.py`.

The portable renderer checks canvas readback for referenced built-in assets
and uses procedural fallback graphics if decoding or readback fails. Playable
packages declare the exact artwork-library version when they reference these
assets. Target art changes appearance only, and never changes pickup or
collision rules. The user confirmed on iPhone Safari that both libraries and the picker worked.

## Public package format

The [v1 package guide](../content-format/MISSION_PACKAGE_V1.md) describes the
archive layout, manifest, mission data, dependency ranges, validation, and
the legacy preview importer. Both JSON Schemas are linked from the public
HTTPS preview. Package import reports missing, incompatible, duplicate or
cyclic dependencies and resolves only from the bundled catalog.

The user confirmed on iPhone Safari over HTTPS that both schema downloads
and dependency validation worked. Offline import on a second machine remains
an open acceptance check.
