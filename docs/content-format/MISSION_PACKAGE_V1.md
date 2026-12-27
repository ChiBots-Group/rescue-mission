# ChiBots mission package v1

The [Stage 5 preview](https://chibots-group.github.io/rescue-mission/preview/stage-5/)
offers downloadable [manifest](https://chibots-group.github.io/rescue-mission/preview/stage-5/mission-package-v1.schema.json)
and [mission definition](https://chibots-group.github.io/rescue-mission/preview/stage-5/mission-definition-v1.schema.json)
JSON Schemas under **Mission ZIP format**.

A package is a ZIP STORE archive with `manifest.json`, `mission.json`, and each
declared `artwork/art-N.png` or `artwork/art-N.webp`. JSON uses UTF-8. The root
format version is independent of the package version and dependency versions.
`missionPackage` opens in the player after validation, while `artworkDraft`
opens in the editor and can contain an incomplete mission.

## Manifest example

```json
{
  "formatVersion": 1,
  "kind": "missionPackage",
  "packageId": "community/my-rescue",
  "packageVersion": "0.1.0",
  "title": "My rescue",
  "entry": "mission.json",
  "dependencies": [
    { "id": "core/foundation", "version": "0.2.0" },
    { "id": "chibots-artwork", "minVersion": "0.1.0", "maxVersionExclusive": "0.2.0" }
  ],
  "artwork": []
}
```

`packageId` identifies the package for readers. The preview derives it from
the title when exporting and opens one imported package at a time. All
exported packages start at version `0.1.0`. Copying or editing a mission for
sharing should preserve attribution. Custom image records identify their
file, stable local asset ID, MIME, extension, size in pixels, title, creator,
and license. The actual image bytes belong in the separate declared file,
not inline in `mission.json`.

## Dependency resolution

Every package explicitly declares `core/foundation`. If the mission uses any
built-in artwork, it also explicitly declares `chibots-artwork`. Custom
images in the ZIP are local assets listed in `artwork`. They do not require a
separate installed package.

An author can use either an exact numeric `major.minor.patch` version or a
numeric interval with inclusive `minVersion` and exclusive
`maxVersionExclusive`. The exporter pins the exact versions it used. The
reader verifies all declared and transitive requirements against the bundled
catalog. It rejects missing dependencies, incompatible versions, duplicate
dependency IDs, and dependency cycles. The current preview bundles only the
ChiBots foundation and artwork library. It does not fetch or install
third-party dependencies. Legacy preview v1 manifests with `builtIns` and
optional `artworkLibrary` are normalized on read. A manifest cannot mix both
declaration forms.

## Limits and validation

The ZIP parser accepts regular stored entries with known sizes, no archive
comments, and matching local and central headers and checksums. It rejects
undeclared files, path traversal, duplicates, executable content and
compressed entries. Maximums are 16 MB per archive, 1 MB per JSON document,
64 entries, 24 custom images, 2 MB and 1024 pixels per side per image, and
12 MB total custom image bytes.

The JSON Schemas describe the files' shape. The reader additionally checks
archive paths, manifest/file consistency, resource versions, image headers,
unique identifiers, and typed references. Before playing, the engine
validates geometry, spawn clearance, elevator links, objective counts and
prerequisites. Drafts can retain repairable game-rule errors.
