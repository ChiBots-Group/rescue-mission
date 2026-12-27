# v0.2 HTTPS acceptance test

## Candidate
This isolated page contains the editor and robot presentation work from PR #15. The live root remains unchanged. Stage 6F exhibition mode in PR #14 is a separate candidate and must be integrated and retested before release.

Test URL after this PR is merged and Pages has deployed
https://chibots-group.github.io/rescue-mission/https-test/

Record the tested commit, browser and version, OS, viewport, tester, date, result and screenshots for each run. A passing HTTP response alone does not establish gameplay acceptance.

## HTTPS smoke test
- Open the test URL in a fresh browser profile. Confirm HTTPS, no console errors, failed network requests or missing artwork.
- Complete Training Room using only the briefing. Check recover, deliver, map and restart.
- Play Two-Floor Rescue. Ride an elevator while carrying cargo. Switch layouts and skins during play and verify pose, floor, cargo and timer survive.
- Check Navigation Challenge and the U-shaped quick-start example.
- Check Classic, Touch Controller and Operator Console with map on and off. At 1280×720 and 1366×768 confirm camera and essential controls remain visible during play.
- In Settings verify the layout preview and controls guide. In Create check robot skin colors, open/closed gripper preview and custom image changes before saving.
- Create a mission, validate, test, return to the draft, save and reopen. Export a playable ZIP and open it from the last Play card. Verify custom artwork and robot data.
- Check keyboard focus, tab order and readable status messages. Test narrow 390×844 and 844×390 layouts, including orientation changes.

## Additional release evidence
- Physical iPhone Safari touch and physical gamepad driving, recovery, elevator, disconnect and release.
- Integrate PR #14 and verify exhibition fullscreen, idle reset, results and exit.
- Disconnect two separate machines. Run the portable file:// build and exchange a mission ZIP with custom artwork. Complete the mission on the receiving machine.
- Verify the original v0.1 archive, historical evidence and artwork rights. Confirm the community intake route and release/rollback procedure.
- Record maintainer approval before publishing v0.2. Mark each item pass, fail or blocked with evidence.
