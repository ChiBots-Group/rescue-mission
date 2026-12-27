# Stage 6 — Public experience and release readiness

**Status:** proposed for review under [issue #6](https://github.com/ChiBots-Group/rescue-mission/issues/6).
**Baseline:** [main at 7c61857](https://github.com/ChiBots-Group/rescue-mission/tree/7c61857298daabd2356bbbd1ea363577af89e5bc), after Stage 5 and the Pages entry-point update.

Stage 6 starts with navigation and onboarding, then addresses the operator console and feedback. The current preview can already play the training and two-floor rescue missions, edit and test a draft, and exchange mission ZIPs with artwork. The interaction review found that entry controls compete for attention, desktop players can have to scroll between the camera and controls, and the existing display choices mainly reframe the same interface. The source currently places the mission and display pickers, launch actions and editor in one document, and the browser adapter owns the fixed-step session.

Keep the simulation, editor data, content registry and [mission package v1](../content-format/MISSION_PACKAGE_V1.md) behavior. The user interface can use views within the existing portable HTML bundle. Preserve local-file operation, imported missions and artwork, and the [original v0.1 game](https://chibots-group.github.io/rescue-mission/legacy/v0.1/). The [architecture specification](RESCUE_MISSION_SPEC.md) remains the source of the v0.2 platform and release contract.

## Review sequence

| PR | Scope | Acceptance before advancing |
| --- | --- | --- |
| Roadmap | Documentation only. Agree on UX, release gates, test evidence and implementation boundaries. | Maintainer reviews the plan. Record any proposed scope change and obtain approval. |
| 6A · Navigation and onboarding | Separate Play, Create, Settings and About; mission cards, briefings and import entry points. | A new visitor can select Training Room, find its controls, start play, and understand the training goal. Existing editor and mission ZIP entry points remain discoverable. |
| 6B · Operator console | Camera-first responsive layout, map, HUD and essential controls; Classic, Touch Controller and Operator Console layouts; independent skins. | Active desktop play fits at required viewport sizes; touch portrait and landscape work; layout changes preserve mission state. |
| 6C · Feedback and controls | Objective, available action and event messages; unavailable-action explanations, safe restart, and accessible controls. | Players can explain what to do, what happened and why a command is unavailable. Canceling a confirmation leaves the session or draft intact. |
| 6D · Editor workspace | Keep tool palette, floor plan, inspector, floor switching, history and primary draft actions within reach; share map symbols with play. | Author can create, test, undo and save from the workspace with keyboard and touch alternatives. Test play preserves the existing draft and return context. |
| 6E · Classic reconstruction | Build an evidence-backed, provisional two-floor Classic mission using the existing mission model. | Maintain the evidence ledger and attribution. Distinguish confirmed, estimated and unknown details, keep canonical data protected, and allow distinctly identified remixes. |
| 6F · Exhibition and release | Kiosk-friendly play, event settings, acceptance walkthroughs, offline distribution and community intake. | Complete all release gates and obtain explicit release approval. |

Open 6A, 6B and 6C as separate reviewable PRs after roadmap review. Do not auto-merge or deploy these changes. Keep unrelated simulation changes out of the UI PRs. If an interface needs simulation information the current observation API cannot safely supply, identify the gap for review and preserve the existing command and state contracts.

## 6A · Player journey and app navigation

- **Play** starts with mission cards. Put Training Room first and label it as the suggested starting mission. Keep Two-Floor Rescue, Navigation Challenge and the other playable fixtures accessible. Give each card a concise goal and relevant mechanics. Selecting a card opens a briefing with the objective, controls, and a clear Start action. Put **Open mission ZIP** with mission selection.
- **Create** opens the current draft or the guided new-mission workflow. Keep draft open/save and package export in the editor. Distinguish player ZIPs from editable drafts and preserve the existing unsaved-changes checks. Preserve a visible return from test play to the draft.
- **Settings** controls display layout, independent skin selection and available controls or accessibility preferences. Preserve the current Mobile-friendly behavior as the touch-oriented compatibility starting point when migrating existing choices. Choose responsive behavior by viewport and input affordances, without user-agent gating.
- **About** houses historical context, ChiBots and GitHub links, version and legacy access, and the package-format documentation. Identify development previews and provisional historical content.

The Training Room briefing teaches drive and turn, minimap, recovery and delivery in that order. The first-time acceptance run covers selecting, starting and successfully delivering the target using built-in guidance.

## 6B · Operator console and visual language

- **Classic** keeps the familiar v0.1-inspired on-camera HUD. **Touch Controller** gives directional and action buttons clear space in portrait and landscape. **Operator Console** gives camera, map, telemetry and controls dedicated regions. Skins remain an independent choice.
- Give the camera visual priority. Keep the map and mission state visible without placing status text over the robot. Active desktop play must show the camera, HUD, map when enabled, and the movement and context controls without needing page scroll. Briefings and settings may scroll.
- Switching layout, skin, or orientation must preserve the robot pose, floor, cargo, objectives, map setting and session timer. Reset pressed controls on focus loss or surface changes so input cannot stick.
- Use dark teal surfaces and rescue amber emphasis. The Review UI palette proposes console `#142328`, panels `#253D45`, amber `#F1AC48`, elevator purple `#9475DE`, delivery green `#53BA89` and warning red `#E06060`. Verify contrast and pair colors with labels, icons and shapes. Use approved ChiBots branding and assets.

## 6C · Action feedback and keyboard/touch behavior

Present three distinct messages. The **objective** is persistent, the **available action** changes with position and context, and **events** report outcomes such as target secured or elevator arrived. Explain failures in practical terms, including being outside the elevator pad, lacking a gripper or attempting delivery outside the zone. Keep failure and success readable without relying on color or sound.

Provide visible, keyboard-operable controls and predictable focus. Reserve keyboard shortcuts for the active play surface, avoid hijacking text fields, support gamepad and touch without a mouse, and retain non-selectable touch controls. Confirm destructive restart while a mission is active and preserve existing unsaved-draft protections. A canceled action leaves state intact. Label the minimap and other modern assistance separately in Classic.

## 6D–6F · Authoring, Classic and exhibition

- Keep the editor tool palette, floor selection, undo/redo, validation, test, save and export near the floor plan. Inspector changes should identify the selected entity. Maintain equivalent keyboard actions and a consistent symbol set between maps.
- Start the evidence ledger with footage timestamps and attributed recollections, including the reported elevator button bar and driving lock. Establish rights before redistributing source media. Package the training courses separately from the historical reconstruction and explain any provisional artwork or dimensions.
- Exhibition mode should support fullscreen where available, large touch controls, a preselected mission, gamepad operation, visible results, one-action restart, configurable time limit, idle return to attract screen, and editor lockout in event mode. Validate offline operation and keep the original v0.1 link available outside exhibition mode.
- Finish license ownership and artwork credits, a non-GitHub intake and review contact, and release build, deployment and rollback documentation. Keep these release dependencies visible while 6A–6C are underway.

## Test matrix and release gates

The dimensions below are proposed CSS viewport checks for review and are not claims of device certification.

| Environment | Checks | Release evidence |
| --- | --- | --- |
| Desktop Chrome or Edge and Firefox at 1280×720 and 1366×768; an additional larger desktop width | Keyboard, navigation and Training Room. In active play, camera, map when enabled, HUD and essential controls fit without page scroll. Change layouts mid-elevator and while carrying a target. | Screenshots and measurements at the smaller supported viewport. Session result and state preservation recorded. |
| iPhone Safari portrait and landscape; narrow browser baseline 390×844 and 844×390 | Touch buttons, no text selection, orientation change, HUD/map separation, license help, image file selection, draft save/reopen and mission ZIP import. | Real-device sign-off and representative captures. Record iOS/Safari version and viewport. |
| Desktop with a physical gamepad | Drive, turn, recover/deliver, elevator, restart behavior, disconnection and button release. | Real-device sign-off with controller and browser named. |
| HTTPS and disconnected `file://` on supported desktop browsers | Launch portable build, Training Room, editor, image decoding, file picker, export and import with no backend or CDN. Retest the v0.1 archive and its regression fixture. | Separate Pages and disconnected results. Record network errors or limitations explicitly. |
| Two people on separate machines | First-time author uses the guided one-floor and two-floor flows, creates/validates/tests a mission, returns to the draft with history, saves/reopens it, and exports with custom artwork. Second user opens the ZIP on a disconnected machine and completes it with artwork and credits visible. | Both participants' results and package/build versions. Existing iPhone HTTPS passes do not close the cross-machine gate. |
| Accessible operation | Keyboard-only navigation, visible focus, descriptive labels, non-color status cues and controlled announcement of feedback. | Document checks across Play, Create and Settings plus one playable mission. |
| Automated regressions | Stage 1–5 suites, source/fixture integrity, existing ZIPs and library compatibility, browser adapters, editor lifecycle, session preservation and new UI behavior. | Passing test command and commit. Retain [Stage 5 tests](../../tests/stage-5/mission-package.test.cjs) and [package notes](STAGE_5_ARTWORK_AND_PACKAGES.md). |

Before announcing v0.2, require a first-time visitor to complete Training Room without outside instruction, real touch and gamepad verification, and a successful offline cross-machine package walkthrough. Ship the evidence-labeled Classic mission and exhibition mode alongside the creation workflow. Record desktop and mobile captures, test results, regressions and remaining risks with each implementation PR. This documentation PR changes no UI, so current-view captures serve as its baseline rather than after-state evidence.

## Baseline evidence

The 53 automated tests from the merged Stage 5 source passed. The current
Pages preview was also inspected in active Two-Floor Rescue. At 1280×720 the
controls extended below the viewport even after entering play. At a 390×844
emulated viewport the controls were visible in the captured portrait state.
These baseline captures do not substitute for physical touch or gamepad
tests. The desktop overflow is a known baseline issue for 6B.
