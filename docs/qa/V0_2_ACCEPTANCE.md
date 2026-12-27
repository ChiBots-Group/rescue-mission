# v0.2 development preview acceptance

The December 27 development snapshot is ready for member testing. The
following checks remain open for the coming week. A passing automated suite
and a successful HTTPS response do not establish release acceptance.

## Record each run

Record the commit, date, tester, browser and version, OS, viewport or device,
result (pass, fail or blocked), and screenshots or reproduction steps.

## HTTPS and gameplay

- Open the live Pages build in a fresh browser profile. Check the console
  and network panel for errors.
- Complete Training Room from its briefing. Try map, recovery, delivery and restart.
- Complete Navigation Challenge. Check the U-shaped room quick-start example.
- Play Two-Floor Rescue, including elevator travel while carrying cargo.
- Switch layouts and skins during play. Verify pose, floor, cargo and timer persist.
- Check desktop 1280×720 and 1366×768, with the map on and off.
- Check keyboard focus, labels and status feedback in Play, Create and Settings.

## Create and share

- Create a map, set an objective, validate and test. Return to the draft and
  verify undo history. Save and reopen the draft.
- Apply a complete artwork library. Edit a robot's skin and colors and preview
  open and closed grippers, including custom images.
- Export robot JSON and ZIP and import them into a custom profile.
- Export a playable mission ZIP. Open it from the last Play card and verify
  artwork, credits and robot settings.
- Check the expanded Create Help, Save/Load guidance and About page.

## Devices and offline

- Test physical iPhone Safari in portrait and landscape, including touch
  controls, orientation changes and file handling.
- Test a physical gamepad for driving, actions, release, disconnect and restart.
- Check exhibition attract, start, results, idle reset, exit and fullscreen
  where supported.
- Disconnect two separate machines. Open the standalone HTML with `file://`,
  exchange a mission ZIP with custom artwork, and complete it on the receiver.
- Retest the original v0.1 archive and existing package fixtures.

## Release decision

Record failures and fixes before repeating affected checks. Review historical
evidence, artwork rights and credits, community intake and deployment/rollback
instructions. Obtain explicit maintainer approval before declaring v0.2 final.
