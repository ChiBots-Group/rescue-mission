# Artwork libraries

Missions select a complete library with `artLibraryRef`. The shared resolver applies its wall, floor, target, elevator, door, zone, robot, window, furniture and object images. Existing explicit artwork references remain supported for older missions.

The catalog contains Generic Starter, Classic-Inspired, Warehouse and Garage. All images are original 128 × 128 PNG illustrations with creator, license and provenance metadata. Generate them with `python tools/make-artwork-library.py`. The drawing code is in `tools/themed_artwork.py`.

Classic artwork refers to VID-001 at 00:48, 01:12, 02:00 and 03:37. Brick, wood, the holder, lift and gripper are interpretive drawings. Furnishings, window placement, markings and other details are invented for playability. No source pixels are included. Publication licenses remain subject to ChiBots review.

## Library editor

Open Create Mission, then Artwork library editor. Select a theme and choose Apply entire library. This clears previous individual artwork assignments and library overrides. Undo restores the previous draft.

Choose an artwork slot to preview it. Enter a title, creator and license before uploading a replacement PNG or WebP. The replacement applies to every matching slot in the mission. Restore theme image removes that slot's override. Export library saves the base theme and replacement images in a JSON file. Import library applies a saved library to another draft. Mission ZIP exports retain the custom images and their credits.

The floor-plan tools include decorative windows and doorways, plus solid closed doors, furniture and objects. Furniture and objects block movement and render as floor-standing sprites. Windows and decorative doorways allow passage. Placement and scale remain design choices.

The provisional Classic mission selects the Classic-Inspired library and includes sample fixtures. Build the portable game with `node tools/build-foundation.mjs`.
