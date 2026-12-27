'use strict';

function setupMissionEditor({ template, robots, references, validate, validateSettings, testPlay, exitTest, showView }) {
  const editor = $('editor');
  const draft = createMissionDraft(template);
  const builtInRobots = robots.slice();
  let selectedRobot = builtInRobots[0].id;
  let robotGripImages = {};
  const editorPanels = { mission: 'editor-mission-panel', maps: 'editor-layout-panel',
    library: 'editor-library-panel', robots: 'editor-robots-panel', files: 'editor-files-panel', help: 'editor-help-panel' };
  function selectEditorTab(tab) {
    for (const [key, id] of Object.entries(editorPanels)) $(id).hidden = key !== tab;
    $('editor-map-toolbar').hidden = tab !== 'maps';
    for (const button of document.querySelectorAll('[data-editor-tab]')) {
      const selected = button.dataset.editorTab === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
  }
  for (const button of document.querySelectorAll('[data-editor-tab]')) {
    button.onclick = () => selectEditorTab(button.dataset.editorTab);
    button.onkeydown = event => {
      const tabs = [...document.querySelectorAll('[data-editor-tab]')];
      const index = tabs.indexOf(button);
      const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length :
        event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length :
        event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      selectEditorTab(tabs[next].dataset.editorTab);
      tabs[next].focus();
    };
  }
  const floorPicker = $('edit-floor');
  const grid = $('edit-grid');
  const viewport = $('edit-plan');
  const toolPicker = { value: 'inspect' };
  const toolHelp = {
    inspect: 'Inspect · Choose a marked tile to select its entity. Use the Inspector to view or edit properties.',
    pan: 'Pan · Zoom in, then drag the plan to look around without editing.',
    wall: 'Wall · Drag across interior tiles to paint walls. Undo reverses the whole stroke.',
    erase: 'Erase · Drag over interior walls to clear them. Boundary walls stay in place.',
    remove: 'Remove · Select a target, obstacle, door, or elevator tile. Removing an elevator removes its paired endpoint.',
    spawn: 'Start · Set a heading, then choose an open tile for the robot’s starting position.',
    zone: 'Zone · Choose an open tile for the delivery or navigation goal.',
    target: 'Target · Choose an open tile, then use Inspect to edit the target or apply your artwork.',
    elevator: 'Elevator · Set the arrival heading and choose a tile. Switch floors, set the other heading, and choose the paired tile.',
    obstacle: 'Obstacle · Choose an open tile to place a solid object that blocks the robot.',
    door: 'Door · Place a decorative doorway the robot can drive through.',
    'closed-door': 'Closed door · Place a solid door that blocks the robot.',
    window: 'Window · Place a decorative window frame.',
    furniture: 'Furniture · Place a solid furnishing.',
    object: 'Object · Place a solid themed object.'
  };
  const status = $('edit-status');
  let testing = false;
  let firstEndpoint = null;
  let guide = null;
  let planCursor;
  $('plan-legend').textContent = planLegend(Object.keys(planSymbols));

  function activeFloor(mission = draft.snapshot()) {
    return mission.floors.find(floor => floor.id === floorPicker.value) ?? mission.floors[0];
  }

  const interactions = setupPlanInteraction({
    viewport, grid, tool: toolPicker, activeFloor,
    commitStroke: (floorId, cells, wall) => {
      if (draft.paintStroke(floorId, cells, wall)) {
        draw();
        status.textContent = 'Wall stroke updated. Undo reverses the whole stroke.';
      }
    }
  });

  const steps = {
    layout: ['Draw your floor plan', 'Choose Wall in the tool palette. Drag across two open tiles to make a wall stroke, then try Undo and Redo. Leave a route between Start, Target, and Zone.'],
    entities: ['Place mission entities', 'Choose Start, set a heading, and select an open tile. Place the Zone and any rescue Targets. Switch to Inspect, then select a marked tile to see which properties you can change.'],
    elevator: ['Connect the floors', 'Choose Elevator. Set the heading to East and select column 5, row 3 on Ground Floor. Keep the Elevator tool selected, switch floors, set West, and select column 5, row 3 again.'],
    objectives: ['Review objectives', 'Open Mission objectives to confirm the objective type and what counts as success. Use Validate to check your mission.'],
    test: ['Test and save', 'Choose Test play, then End test to return to editing. Use Download draft to save your work and Open draft to reopen it. Export playable mission ZIP when you’re ready to share a playable copy.']
  };

  function renderGuide() {
    $('mission-guide').hidden = !guide;
    if (!guide) return;
    const [title, instructions] = steps[guide.steps[guide.index]];
    $('guide-step').textContent = 'Step ' + (guide.index + 1) + ' of ' + guide.steps.length + ' · ' + title;
    $('guide-instructions').textContent = instructions;
    $('guide-back').disabled = guide.index === 0;
    $('guide-next').textContent = guide.index === guide.steps.length - 1 ? 'Finish guide' : 'Next';
  }

  function prepareGuideStep() {
    const step = guide.steps[guide.index];
    const tool = { layout: 'wall', entities: 'spawn', elevator: 'elevator' }[step];
    firstEndpoint = null;
    if (tool) toolPicker.value = tool;
    selectEditorTab(step === 'objectives' ? 'mission' : 'maps');
  }

  function chooseStarter(mode) {
    if (draft.dirty() && !window.confirm('Discard unsaved edits and start a new mission?')) return;
    draft.newDraft(createMissionStarter(template, mode));
    guide = { index: 0, steps: mode === 'two-floor'
      ? ['layout', 'entities', 'elevator', 'objectives', 'test']
      : ['layout', 'entities', 'objectives', 'test'] };
    $('new-mission-options').hidden = true;
    syncFloors(draft.snapshot().spawn.floorId);
    prepareGuideStep();
    draw();
    status.textContent = 'New mission created.';
    $('guide-next').focus();
  }

  function advanceGuide() {
    if (!guide) return;
    const step = guide.steps[guide.index];
    if (step === 'elevator' && !draft.snapshot().endpoints.length) {
      throw Error('Place a linked elevator pair before continuing.');
    }
    if (step === 'objectives') validateDraft();
    if (guide.index === guide.steps.length - 1) {
      guide = null;
      renderGuide();
      $('edit-test').focus();
      return;
    }
    guide.index++;
    prepareGuideStep();
    draw();
  }

  function jumpToIssue(issue) {
    selectEditorTab(issue.panel === 'mission-settings' ? 'robots' :
      ['objective-panel', 'target-group-panel'].includes(issue.panel) || issue.field === 'edit-title' ? 'mission' : 'maps');
    const mission = draft.snapshot();
    const floor = mission.floors.find(entry => entry.id === issue.floorId);
    if (floor) floorPicker.value = floor.id;
    const cell = floor?.tiles[issue.y]?.[issue.x];
    const index = cell !== undefined ? issue.y * floor.tiles[0].length + issue.x : undefined;
    draw({ focus: index, issueCell: index, entity: issue.entityKey, objective: issue.objectiveId, keepDiagnostics: true });
    if (issue.panel) $(issue.panel).open = true;
    if (issue.field) {
      const field = $(issue.field);
      for (let details = field.closest('details'); details?.tagName === 'DETAILS';
        details = details.parentElement?.closest('details')) details.open = true;
      field.focus();
    }
    else if (issue.entityKey) {
      $('entity-panel').open = true;
      if (index === undefined || grid.children[index]?.disabled) $('inspect-x').focus();
    } else if (index === undefined && floor) floorPicker.focus();
  }

  function showDiagnostics(result) {
    const list = $('draft-issues');
    list.replaceChildren();
    $('draft-diagnostics').hidden = result.issues.length === 0;
    for (const issue of result.issues) {
      const row = document.createElement('li');
      const text = (issue.severity === 'error' ? 'Error: ' : 'Warning: ') + issue.message;
      if (issue.floorId || issue.entityKey || issue.field) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.onclick = () => jumpToIssue(issue);
        row.append(button);
      } else row.textContent = text;
      list.append(row);
    }
  }

  function inspectDraft(robotRef) {
    const mission = draft.snapshot();
    const result = collectDraftDiagnostics(mission, validate, robotRef, references);
    if (guide?.steps.includes('elevator') && !mission.endpoints.length) {
      result.issues.unshift({ severity: 'error', code: 'GUIDE_ELEVATOR_REQUIRED',
        message: 'Place a linked elevator pair before testing this two-floor mission.', field: 'tool-elevator' });
      result.simulation = null;
    }
    showDiagnostics(result);
    return result;
  }

  function validateDraft(robotRef) {
    const result = inspectDraft(robotRef);
    const first = result.issues.find(issue => issue.severity === 'error');
    if (first) throw Error(first.message);
    return result.simulation;
  }

  function syncFloors(selection = floorPicker.value) {
    floorPicker.replaceChildren();
    for (const floor of draft.snapshot().floors) floorPicker.add(new Option(floor.label, floor.id));
    if ([...floorPicker.options].some(option => option.value === selection)) floorPicker.value = selection;
  }

  function editTile(floorId, x, y) {
    const tool = toolPicker.value;
    if (tool === 'pan') return '';
    const heading = Number($('edit-heading').value);
    if (tool === 'wall' || tool === 'erase') {
      return draft.paint(floorId, x, y, tool === 'wall') ? 'Tile updated.' : '';
    }
    if (tool === 'remove') {
      draft.remove(floorId, x, y);
      return 'Entity removed.';
    }
    if (tool === 'elevator') {
      if (draft.snapshot().floors.find(floor => floor.id === floorId)?.tiles[y][x] !== '0') {
        throw Error('Choose an open interior tile for the elevator.');
      }
      if (!firstEndpoint) {
        firstEndpoint = { floorId, x, y, heading };
        return 'First endpoint selected. Switch to another floor and choose the second tile.';
      }
      draft.placePair(firstEndpoint, { floorId, x, y }, heading);
      firstEndpoint = null;
      return 'Linked both elevator endpoints.';
    }
    draft.place(tool, floorId, x, y, heading);
    return 'Entity placed.';
  }

  function fillPicker(picker, options, preferred = picker.value) {
    picker.replaceChildren();
    for (const [id, name] of options) picker.add(new Option(name, id));
    if (options.some(([id]) => id === preferred)) picker.value = preferred;
  }

  function describeEntity({ key, type, entity }) {
    const label = planSymbols[type].label;
    return [key, entity.id && type !== 'zone' ? label + ' ' + entity.id : label];
  }

  function syncInspector(mission, floor, preferred) {
    const picker = $('inspect-entity');
    const records = entitiesOf(mission).filter(({ entity }) => entity.floorId === floor.id ||
      !mission.floors.some(entry => entry.id === entity.floorId));
    fillPicker(picker, records.map(describeEntity), preferred);
    const record = records.find(entry => entry.key === picker.value);
    fillPicker($('inspect-floor'), mission.floors.map(entry => [entry.id, entry.label]),
      mission.floors.some(entry => entry.id === record?.entity.floorId) ? record.entity.floorId : floor.id);
    $('duplicate-entity').hidden = !['target', 'obstacle', 'door', 'closed-door', 'window', 'furniture', 'object'].includes(record?.type);
    for (const id of ['inspect-x', 'inspect-y', 'inspect-floor', 'apply-entity']) $(id).disabled = !record;
    $('inspect-heading-field').hidden = !['spawn', 'elevator'].includes(record?.type);
    $('inspect-radius-field').hidden = !['zone', 'elevator'].includes(record?.type);
    $('inspect-art-field').hidden = record?.type !== 'target';
    $('inspect-selection').textContent = record ? 'Selected: ' + describeEntity(record)[1] : 'No entity selected';
    const entity = record?.entity;
    $('inspect-x').value = entity ? Math.floor(entity.x) + 1 : '';
    $('inspect-y').value = entity ? Math.floor(entity.y) + 1 : '';
    $('inspect-heading').value = String(entity?.heading ?? entity?.arrivalHeading ?? 0);
    $('inspect-radius').value = entity?.radius ?? entity?.range ?? '';
    fillPicker($('inspect-art'), [['core/person', 'Gold target'], ['core/marker', 'Blue target'],
      ...builtInArtwork.assets.filter(entry => entry.usage === 'target')
        .map(entry => [entry.id, builtInArtwork.libraries.find(library => library.id === entry.library).title + ' target']),
      ...(mission.artwork ?? []).map(entry => [entry.id, entry.title])],
    entity?.appearanceRef ?? (entity?.definitionRef === 'core/marker-target' ? 'core/marker' : 'core/person'));
    const partner = mission.endpoints.find(endpoint => endpoint.id === entity?.destinationId);
    const destination = mission.floors.find(entry => entry.id === partner?.floorId);
    $('inspect-info').textContent = destination ? 'Connects to ' + destination.label + '.' :
      record && !mission.floors.some(entry => entry.id === entity.floorId) ? 'Location is missing. Choose a destination floor and an open tile.' :
      record ? '' : 'Place an entity on this floor to inspect it.';
  }

  function fillChecks(id, legend, options, checked) {
    const field = $(id);
    const heading = document.createElement('legend');
    heading.textContent = legend;
    field.replaceChildren(heading);
    for (const [value, name] of options) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = value;
      input.checked = checked.includes(value);
      const label = document.createElement('label');
      label.append(input, document.createTextNode(name));
      field.append(label);
    }
  }

  function syncTargetGroup(mission, preferred) {
    const picker = $('edit-target-group');
    const groups = mission.targetGroups ?? [];
    fillPicker(picker, groups.map(group => [group.id, group.title]), preferred);
    const group = groups.find(entry => entry.id === picker.value);
    $('group-title').value = group?.title ?? '';
    for (const id of ['group-title', 'remove-target-group', 'apply-target-group', 'group-targets']) $(id).disabled = !group;
    fillChecks('group-targets', 'Group members', mission.targets.map(target => [target.id, target.id]), group?.targets ?? []);
  }

  function syncObjectiveFields() {
    const type = $('objective-type').value;
    for (const id of ['objective-progress-field', 'objective-count-field', 'objective-group-field']) {
      $(id).hidden = type !== 'rescue';
    }
    $('objective-targets').hidden = type !== 'rescue' || Boolean($('objective-group').value);
    $('objective-duration-field').hidden = type !== 'survive';
    $('objective-zone-note').hidden = type !== 'visit-zone';
  }

  function syncObjective(mission, preferred) {
    const picker = $('edit-objective');
    fillPicker(picker, mission.objectives.map(objective => [objective.id, objective.title ?? 'Deliver targets']), preferred);
    const objective = mission.objectives.find(entry => entry.id === picker.value);
    $('remove-objective').disabled = mission.objectives.length <= 1;
    $('apply-objective').disabled = !objective;
    $('objective-title').value = objective?.title ?? (objective ? 'Deliver targets' : '');
    $('objective-type').value = objective?.type ?? 'rescue';
    $('objective-count').value = objective?.requiredCount ?? 1;
    $('objective-state').value = objective?.countState ?? 'delivered';
    $('objective-duration').value = objective?.seconds ?? 10;
    fillPicker($('objective-group'), [['', 'Select targets individually'],
      ...(mission.targetGroups ?? []).map(group => [group.id, group.title])], objective?.groupId ?? '');
    fillChecks('objective-targets', 'Eligible targets', mission.targets.map(target => [target.id, target.id]), objective?.targets ?? []);
    fillChecks('objective-prerequisites', 'Prerequisite objectives', mission.objectives
      .filter(entry => entry.id !== objective?.id).map(entry => [entry.id, entry.title ?? entry.id]), objective?.prerequisites ?? []);
    syncObjectiveFields();
  }

  function checkedValues(id) {
    return [...$(id).querySelectorAll('input:checked')].map(input => input.value);
  }

  function syncTimerFields() {
    const countdown = $('mission-timer').value === 'countdown';
    $('countdown-field').hidden = !countdown;
    $('timeout-field').hidden = !countdown;
  }

  function syncRobotWarning() {
    const allowed = checkedValues('allowed-robots');
    const selected = robots.find(robot => robot.id === $('default-robot').value);
    const needsGripper = draft.snapshot().objectives.some(objective =>
      (!objective.type || objective.type === 'rescue') && objective.requiredCount > 0);
    const noGripper = robots.filter(robot => allowed.includes(robot.id) && robot.gripperReach === 0);
    const warning = $('robot-warning');
    if (!allowed.includes(selected?.id)) {
      warning.textContent = 'Choose an allowed robot as the default.';
    } else if (needsGripper && selected.gripperReach === 0) {
      warning.textContent = 'The default robot has no gripper and cannot complete a rescue.';
    } else if (needsGripper && noGripper.length) {
      warning.textContent = noGripper.map(robot => robot.title).join(', ') + ': no gripper for rescue objectives.';
    } else {
      warning.textContent = '';
    }
  }

  let previewGripState = 'open';
  function updateRobotPreview() {
    const preview = document.querySelector?.('.robot-preview-console');
    if (!preview) return;
    for (const key of ['accent', 'panel', 'console', 'edge']) {
      preview.style.setProperty('--preview-' + key, $('robot-' + key).value);
    }
    preview.dataset.pattern = $('robot-background').value;
    const custom = robotGripImages[previewGripState];
    const visible = $('robot-gripper-style').value !== 'none' && Number($('robot-grip').value) > 0;
    const drawing = $('robot-grip-drawing');
    const image = $('robot-grip-image');
    drawing.style.display = visible && !custom ? '' : 'none';
    image.hidden = !visible || !custom;
    if (visible && custom) image.src = 'data:' + custom.mime + ';base64,' + custom.data;
    else image.removeAttribute('src');
    $('robot-no-grip').hidden = visible;
    $('preview-jaws').setAttribute('transform', previewGripState === 'closed' ? 'translate(30 0) scale(.75 1)' : '');
    $('preview-cargo').style.display = previewGripState === 'closed' ? '' : 'none';
    preview.querySelector('.skin-preview-hud span:last-child').textContent = previewGripState === 'closed' ? 'CARGO 1/1' : 'CARGO 0/1';
    for (const state of ['open', 'closed']) $('preview-grip-' + state).setAttribute('aria-pressed', String(state === previewGripState));
  }
  for (const id of ['skin', 'background', 'accent', 'panel', 'console', 'edge', 'gripper-style', 'grip']) {
    $('robot-' + id).addEventListener?.('input', updateRobotPreview);
    $('robot-' + id).addEventListener?.('change', updateRobotPreview);
  }
  $('robot-skin').addEventListener?.('change', () => {
    const palette = previewPalettes[$('robot-skin').value];
    if (!palette) return;
    for (const key of ['accent', 'panel', 'console', 'edge']) $('robot-' + key).value = palette[key];
    $('robot-background').value = palette.background;
    updateRobotPreview();
  });
  for (const state of ['open', 'closed']) $('preview-grip-' + state).onclick = () => {
    previewGripState = state;
    updateRobotPreview();
  };
  function syncRobotProfiles(mission) {
    robots = [...builtInRobots, ...(mission.customRobots ?? [])];
    if (!robots.some(robot => robot.id === selectedRobot)) selectedRobot = robots[0].id;
    fillPicker($('robot-profile'), robots.map(robot => [robot.id, robot.title]), selectedRobot);
    const robot = robots.find(item => item.id === selectedRobot);
    $('robot-title').value = robot.title;
    $('robot-radius').value = robot.radius;
    $('robot-speed').value = robot.speed;
    $('robot-turn').value = robot.turnSpeed;
    $('robot-grip').value = robot.gripperReach ?? 0;
    const visual = robot.presentation ?? builtInRobots[0].presentation;
    $('robot-skin').value = visual.skin;
    $('robot-description').value = visual.description;
    $('robot-background').value = visual.background;
    $('robot-gripper-style').value = visual.gripperStyle;
    for (const key of ['accent', 'panel', 'console', 'edge']) $('robot-' + key).value = visual[key];
    robotGripImages = structuredClone(visual.gripperImages ?? {});
    updateRobotPreview();
    $('delete-robot-profile').disabled = !selectedRobot.startsWith('user-robot/');
  }

  function syncMissionSettings(mission) {
    syncRobotProfiles(mission);
    const allowed = mission.allowedRobotRefs ?? [mission.robotRef];
    fillChecks('allowed-robots', 'Allowed robots', robots.map(robot => [robot.id, robot.title ?? robot.id]), allowed);
    fillPicker($('default-robot'), robots.map(robot => [robot.id, robot.title ?? robot.id]), mission.robotRef);
    fillPicker($('test-robot'), robots.filter(robot => allowed.includes(robot.id))
      .map(robot => [robot.id, robot.title ?? robot.id]), mission.robotRef);
    $('mission-timer').value = mission.rules?.timerMode ?? 'count-up';
    $('countdown-seconds').value = mission.rules?.timeLimitSeconds ?? 60;
    $('fail-on-timeout').checked = mission.rules?.failOnTimeout ?? false;
    $('miss-limit').value = mission.rules?.missLimit ?? 0;
    syncTimerFields();
    syncRobotWarning();
  }

  function draw(options = {}) {
    const mission = draft.snapshot();
    syncLibraryEditor(mission);
    if (!options.keepDiagnostics) $('draft-diagnostics').hidden = true;
    const floor = activeFloor(mission);
    const floorIndex = mission.floors.indexOf(floor);
    $('edit-rename-floor').value = floor.label;
    $('move-floor-up').disabled = floorIndex === 0;
    $('move-floor-down').disabled = floorIndex === mission.floors.length - 1;
    grid.dataset.tool = toolPicker.value;
    $('tool-help').textContent = toolHelp[toolPicker.value];
    $('edit-heading-field').hidden = !['spawn', 'elevator'].includes(toolPicker.value);
    for (const name of Object.keys(toolHelp)) $('tool-' + name).setAttribute('aria-pressed', String(name === toolPicker.value));
    fillPicker($('mission-artwork-picker'), [['', 'Add a new image'],
      ...(mission.artwork ?? []).map(image => [image.id, image.title])]);
    $('edit-title').value = mission.title;
    $('resize-width').value = floor.tiles[0].length;
    $('resize-height').value = floor.tiles.length;
    syncInspector(mission, floor, options.entity);
    const image = mission.artwork?.find(entry => entry.id === $('mission-artwork-picker').value);
    if (artworkDetails.open && artworkDetailsChanged(image)) showImageDetails();
    syncTargetGroup(mission, options.group);
    syncObjective(mission, options.objective);
    syncMissionSettings(mission);
    $('edit-undo').disabled = !draft.canUndo();
    $('edit-redo').disabled = !draft.canRedo();
    $('edit-dirty').textContent = draft.dirty() ? 'Unsaved edits' : '';
    renderGuide();
    grid.replaceChildren();
    grid.style.gridTemplateColumns = 'repeat(' + floor.tiles[0].length + ', minmax(0, 1fr))';
    const markers = entitiesOf(mission).map(record => ({
      ...record.entity, ...planSymbols[record.type], key: record.key, label: describeEntity(record)[1]
    }));
    const width = floor.tiles[0].length;
    const cursor = options.focus === undefined ? planCursor : { floorId: floor.id, index: options.focus };
    const col = cursor?.index % width;
    const row = Math.floor(cursor?.index / width);
    const anchor = cursor?.floorId === floor.id && col > 0 && col < width - 1 &&
      row > 0 && row < floor.tiles.length - 1 ? cursor.index : width + 1;
    planCursor = { floorId: floor.id, index: anchor };
    const tiles = [];
    floor.tiles.forEach((row, y) => [...row].forEach((value, x) => {
      const button = document.createElement('button');
      const cellMarkers = markers.filter(entry => entry.floorId === floor.id &&
        Math.floor(entry.x) === x && Math.floor(entry.y) === y);
      if (firstEndpoint?.floorId === floor.id && firstEndpoint.x === x && firstEndpoint.y === y) {
        cellMarkers.push({ label: 'Pending elevator endpoint', symbol: 'E?' });
      }
      const boundary = x === 0 || y === 0 || x === row.length - 1 || y === floor.tiles.length - 1;
      button.type = 'button';
      button.dataset.cellX = String(x);
      button.dataset.cellY = String(y);
      button.className = value === '1' ? 'wall-tile' : 'floor-tile';
      if (options.issueCell === y * row.length + x) button.dataset.issue = 'true';
      button.disabled = boundary;
      button.tabIndex = y * width + x === anchor ? 0 : -1;
      const marker = cellMarkers[0];
      if (marker?.color) {
        button.dataset.marker = 'true';
        button.style.setProperty('--marker-color', marker.color);
      }
      if (cellMarkers.some(entry => entry.key && entry.key === $('inspect-entity').value)) {
        button.dataset.inspected = 'true';
      }
      button.textContent = cellMarkers.map(marker => marker.symbol).join('/') || (value === '1' ? '■' : '·');
      button.setAttribute('aria-label', [...cellMarkers.map(marker => marker.label), value === '1' ? 'Wall' : 'Open floor',
        'column ' + (x + 1), 'row ' + (y + 1)].filter(Boolean).join(', '));
      button.onclick = event => {
        if (event?.detail > 0 && ['wall', 'erase', 'pan'].includes(toolPicker.value)) return;
        try {
          if (toolPicker.value === 'inspect') {
            if (!marker?.key) {
              status.textContent = 'There is no entity on this tile.';
              return;
            }
            $('entity-panel').open = true;
            draw({ focus: y * width + x, entity: marker.key });
            status.textContent = $('inspect-selection').textContent;
            return;
          }
          const message = editTile(floor.id, x, y);
          if (!message) return;
          draw({ focus: y * row.length + x });
          status.textContent = message;
        } catch (error) {
          status.textContent = error.message;
        }
      };
      tiles.push(button);
      grid.append(button);
    }));
    if (options.focus !== undefined) tiles[anchor]?.focus();
  }

  grid.addEventListener('keydown', event => {
    const tile = event.target;
    const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !grid.contains(tile) || tile.dataset.cellX === undefined || !Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const floor = activeFloor();
    const width = floor.tiles[0].length;
    const [dx, dy] = offsets[event.key];
    const x = Number(tile.dataset.cellX) + dx;
    const y = Number(tile.dataset.cellY) + dy;
    if (x <= 0 || x >= width - 1 || y <= 0 || y >= floor.tiles.length - 1) return;
    const index = y * width + x;
    grid.children[planCursor.index].tabIndex = -1;
    planCursor = { floorId: floor.id, index };
    const next = grid.children[index];
    next.tabIndex = 0;
    next.focus();
  });

  function show() {
    showView('editor');
    if (!floorPicker.options.length) syncFloors();
    draw();
    document.querySelectorAll('[data-editor-tab]').forEach(button => {
      if (button.getAttribute('aria-selected') === 'true') button.focus();
    });
  }

  $('create-mission').onclick = () => {
    if (testing) endTest();
    else show();
  };
  $('new-mission').onclick = () => {
    selectEditorTab('mission');
    $('new-mission-options').hidden = false;
    $('new-one-floor').focus();
  };
  $('new-one-floor').onclick = () => applyEdit(() => chooseStarter('one-floor'));
  $('new-two-floor').onclick = () => applyEdit(() => chooseStarter('two-floor'));
  $('new-navigation').onclick = () => applyEdit(() => chooseStarter('navigation'));
  $('new-mission-cancel').onclick = () => {
    $('new-mission-options').hidden = true;
    $('new-mission').focus();
  };
  $('guide-next').onclick = () => applyEdit(advanceGuide);
  $('guide-back').onclick = () => {
    if (!guide || guide.index === 0) return;
    guide.index--;
    prepareGuideStep();
    draw();
  };
  $('guide-close').onclick = () => {
    guide = null;
    renderGuide();
    $('tool-' + toolPicker.value).focus();
  };
  $('edit-close').onclick = () => $('nav-play').click();
  $('edit-title').addEventListener('change', event => {
    draft.title(event.target.value);
    draw();
  });
  floorPicker.onchange = () => { interactions.cancel(); draw(); };
  for (const name of Object.keys(toolHelp)) {
    $('tool-' + name).onclick = () => {
      if (toolPicker.value === name) return;
      interactions.cancel();
      firstEndpoint = null;
      toolPicker.value = name;
      draw();
    };
  }
  $('apply-floor-name').onclick = () => applyEdit(() => {
    if (!draft.renameFloor(floorPicker.value, $('edit-rename-floor').value)) return;
    syncFloors();
    draw();
    status.textContent = 'Floor renamed.';
  });
  function reorder(direction) {
    applyEdit(() => {
      if (!draft.moveFloor(floorPicker.value, direction)) return;
      syncFloors();
      draw();
      status.textContent = 'Floor order updated.';
    });
  }
  $('move-floor-up').onclick = () => reorder(-1);
  $('move-floor-down').onclick = () => reorder(1);
  $('edit-add-floor').onclick = () => {
    try {
      const id = draft.addFloor($('edit-floor-name').value, Number($('edit-floor-width').value),
        Number($('edit-floor-height').value));
      $('edit-floor-name').value = '';
      syncFloors(id);
      draw();
      status.textContent = 'Floor added. Use a linked elevator pair to connect it to another floor.';
    } catch (error) {
      status.textContent = error.message;
    }
  };
  function changeHistory(action) {
    firstEndpoint = null;
    draft[action]();
    syncFloors();
    draw();
    status.textContent = action === 'undo' ? 'Edit undone.' : 'Edit restored.';
  }
  $('edit-undo').onclick = () => changeHistory('undo');
  $('edit-redo').onclick = () => changeHistory('redo');
  function applyEdit(action) {
    try {
      action();
    } catch (error) {
      status.textContent = error.message;
    }
  }

  $('apply-resize').onclick = () => applyEdit(() => {
    const width = Number($('resize-width').value);
    const height = Number($('resize-height').value);
    const assessment = draft.assessResize(floorPicker.value, width, height);
    if (!assessment.changed) return;
    if (assessment.removedWalls && !window.confirm('Resizing removes ' +
        assessment.removedWalls + ' interior wall tile(s). Continue?')) return;
    draft.resizeFloor(floorPicker.value, width, height);
    draw();
    status.textContent = 'Floor resized.';
  });
  $('inspect-entity').onchange = () => {
    draw({ entity: $('inspect-entity').value });
    $('inspect-entity').focus();
  };
  function inspectionLocation() {
    return { floorId: $('inspect-floor').value,
      x: Number($('inspect-x').value) - 1, y: Number($('inspect-y').value) - 1 };
  }
  function showEditedEntity(floorId, key) {
    syncFloors(floorId);
    draw({ entity: key });
  }
  $('apply-entity').onclick = () => applyEdit(() => {
    const location = inspectionLocation();
    const key = $('inspect-entity').value;
    draft.setEntity(key, {
      ...location,
      angle: Number($('inspect-heading').value), radius: Number($('inspect-radius').value),
      appearance: $('inspect-art').value
    });
    showEditedEntity(location.floorId, key);
    status.textContent = 'Entity properties updated.';
  });
  $('duplicate-entity').onclick = () => applyEdit(() => {
    const { floorId, x, y } = inspectionLocation();
    const key = draft.duplicateEntity($('inspect-entity').value, floorId, x, y);
    showEditedEntity(floorId, key);
    status.textContent = 'Entity duplicated.';
  });
  $('edit-target-group').onchange = () => syncTargetGroup(draft.snapshot());
  $('add-target-group').onclick = () => applyEdit(() => {
    draw({ group: draft.addTargetGroup() });
    status.textContent = 'Target group added.';
  });
  $('apply-target-group').onclick = () => applyEdit(() => {
    draft.setTargetGroup($('edit-target-group').value, {
      title: $('group-title').value, targets: checkedValues('group-targets')
    }, validateObjectives);
    draw();
    status.textContent = 'Target group updated.';
  });
  $('remove-target-group').onclick = () => applyEdit(() => {
    draft.removeTargetGroup($('edit-target-group').value);
    draw();
    status.textContent = 'Target group removed.';
  });
  $('objective-type').onchange = syncObjectiveFields;
  $('objective-group').onchange = syncObjectiveFields;
  $('edit-objective').onchange = () => syncObjective(draft.snapshot());
  $('add-objective').onclick = () => applyEdit(() => {
    draw({ objective: draft.addObjective() });
    status.textContent = 'Objective added.';
  });
  $('remove-objective').onclick = () => applyEdit(() => {
    draft.removeObjective($('edit-objective').value);
    draw();
    status.textContent = 'Objective removed.';
  });
  $('apply-objective').onclick = () => applyEdit(() => {
    draft.setObjective($('edit-objective').value, {
      title: $('objective-title').value, type: $('objective-type').value, countState: $('objective-state').value,
      groupId: $('objective-group').value, seconds: Number($('objective-duration').value),
      requiredCount: $('objective-count').value === '' ? NaN : Number($('objective-count').value),
      targets: checkedValues('objective-targets'), prerequisites: checkedValues('objective-prerequisites')
    }, validateObjectives);
    draw();
    status.textContent = 'Objective updated.';
  });
  $('robot-profile').onchange = () => {
    selectedRobot = $('robot-profile').value;
    syncRobotProfiles(draft.snapshot());
  };
  function saveRobotFromForm(copy) {
    const profile = { title: $('robot-title').value.trim(), radius: Number($('robot-radius').value),
      speed: Number($('robot-speed').value), turnSpeed: Number($('robot-turn').value),
      gripperReach: Number($('robot-grip').value),
      presentation: {
        skin: $('robot-skin').value, description: $('robot-description').value.trim(),
        background: $('robot-background').value, gripperStyle: $('robot-gripper-style').value,
        ...Object.fromEntries(['accent', 'panel', 'console', 'edge'].map(key => [key, $('robot-' + key).value])),
        ...(Object.keys(robotGripImages).length ? { gripperImages: robotGripImages } : {})
      } };
    const existing = !copy && selectedRobot.startsWith('user-robot/') ? selectedRobot : null;
    selectedRobot = draft.saveRobotProfile(profile, existing);
    draw();
    $('robot-editor-status').textContent = 'Robot saved to this mission.';
  }
  function robotAction(action) {
    try { action(); } catch (error) { $('robot-editor-status').textContent = error.message; }
  }
  for (const state of ['open', 'closed']) {
    $('robot-' + state + '-image').onchange = async () => {
      const input = $('robot-' + state + '-image');
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      try {
        if (file.size > 262144) throw Error('Gripper image exceeds 256 KB.');
        const bytes = new Uint8Array(await file.arrayBuffer());
        const header = inspectArtwork(bytes);
        if (header.width > 512 || header.height > 512) throw Error('Gripper images must be at most 512 pixels per side.');
        await decodeBrowserArtwork(bytes, { ...header, title: state + ' gripper' });
        robotGripImages[state] = { mime: header.mime, width: header.width, height: header.height, data: artworkToBase64(bytes) };
        updateRobotPreview();
        $('robot-editor-status').textContent = 'Gripper image ready. Save the robot to keep it.';
      } catch (error) { $('robot-editor-status').textContent = error.message; }
    };
  }
  $('clear-robot-images').onclick = () => {
    robotGripImages = {};
    updateRobotPreview();
    $('robot-editor-status').textContent = 'Custom gripper images cleared. Save the robot to keep the change.';
  };
  $('save-robot-profile').onclick = () => robotAction(() => saveRobotFromForm(false));
  $('copy-robot-profile').onclick = () => robotAction(() => saveRobotFromForm(true));
  $('new-robot-profile').onclick = () => {
    selectedRobot = builtInRobots[0].id;
    syncRobotProfiles(draft.snapshot());
    $('robot-title').value = 'My robot';
    $('robot-title').focus();
  };
  $('delete-robot-profile').onclick = () => applyEdit(() => {
    draft.removeRobotProfile(selectedRobot);
    selectedRobot = builtInRobots[0].id;
    draw();
    $('robot-editor-status').textContent = 'Custom robot removed.';
  });
  function selectedRobotProfile() { return robots.find(robot => robot.id === selectedRobot); }
  $('export-robot-json').onclick = () =>
    downloadMissionFile(JSON.stringify(robotTransfer(selectedRobotProfile()), null, 2), 'application/json', 'chibots-robot.json');
  $('export-robot-zip').onclick = () =>
    downloadMissionFile(writeRobotZip(selectedRobotProfile()), 'application/zip', 'chibots-robot.zip');
  $('import-robot').onchange = async () => {
    const input = $('import-robot');
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 1048576) throw Error('Robot file exceeds 1 MB.');
      const robot = file.name.toLowerCase().endsWith('.zip')
        ? readRobotZip(new Uint8Array(await file.arrayBuffer())) : readRobotTransfer(JSON.parse(await file.text()));
      selectedRobot = draft.saveRobotProfile(robot);
      draw();
      $('robot-editor-status').textContent = 'Robot imported as a custom copy.';
    } catch (error) { $('robot-editor-status').textContent = error.message; }
  };
  $('mission-timer').onchange = syncTimerFields;
  $('default-robot').onchange = syncRobotWarning;
  $('allowed-robots').addEventListener('change', syncRobotWarning);
  $('apply-mission-settings').onclick = () => applyEdit(() => {
    const timerMode = $('mission-timer').value;
    draft.setMissionSettings({
      robotRef: $('default-robot').value,
      allowedRobotRefs: checkedValues('allowed-robots'),
      rules: {
        timerMode,
        timeLimitSeconds: timerMode === 'countdown' ? Number($('countdown-seconds').value)
          : draft.snapshot().rules?.timeLimitSeconds ?? 60,
        failOnTimeout: timerMode === 'countdown' && $('fail-on-timeout').checked,
        missLimit: Number($('miss-limit').value)
      }
    }, validateSettings);
    draw();
    status.textContent = 'Mission settings updated.';
  });
  const libraryPicker = $('asset-library');
  const usagePicker = $('asset-usage');
  const libraryStatus = $('library-editor-status');
  function previewLibrary() {
    const mission = draft.snapshot();
    const kind = usagePicker.value;
    const base = libraryPicker.value || mission.artLibraryRef || 'generic-starter';
    const custom = base === mission.artLibraryRef
      ? (mission.artwork ?? []).find(item => item.id === mission.artLibraryOverrides?.[kind]) : undefined;
    const asset = custom ?? builtInArtwork.assets.find(item => item.id === base + '/' + kind);
    const preview = $('library-art-preview');
    preview.hidden = !asset;
    if (!asset) return;
    preview.src = 'data:' + asset.mime + ';base64,' + asset.data;
    $('library-art-credit').textContent = asset.creator + ' · ' + asset.license + '. ' + (asset.provenance ?? '');
  }
  function syncLibraryEditor(mission) {
    const kind = usagePicker.value || 'wall';
    fillPicker(libraryPicker, builtInArtwork.libraries.map(item => [item.id, item.title]), mission.artLibraryRef ?? 'generic-starter');
    fillPicker(usagePicker, libraryKinds.map(item => [item, item]), kind);
    previewLibrary();
  }
  usagePicker.onchange = previewLibrary;
  libraryPicker.onchange = previewLibrary;
  $('apply-library-art').onclick = () => applyEdit(() => {
    draft.setArtLibrary(libraryPicker.value, builtInArtwork.libraries);
    draw();
    libraryStatus.textContent = 'Entire library applied. Previous slot overrides were cleared.';
  });
  $('reset-library-art').onclick = () => applyEdit(() => {
    draft.resetLibraryImage(usagePicker.value);
    draw();
    libraryStatus.textContent = 'Theme image restored.';
  });
  $('library-image-file').onchange = async () => {
    const input = $('library-image-file');
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      if (libraryPicker.value !== draft.snapshot().artLibraryRef) throw Error('Apply the selected library before editing it.');
      if (file.size > artworkByteLimit) throw Error('Image exceeds 2 MB.');
      const metadata = { title: $('library-image-title').value.trim(),
        creator: $('library-image-creator').value.trim(), license: $('library-image-license').value.trim() };
      const bytes = new Uint8Array(await file.arrayBuffer());
      const record = normalizeArtwork({ ...metadata, id: 'user-art/art-1' }, bytes);
      await decodeBrowserArtwork(bytes, record);
      draft.setLibraryImage(usagePicker.value, metadata, bytes, normalizeArtwork, validateMissionArtwork, libraryKinds);
      draw();
      libraryStatus.textContent = 'Library slot replaced throughout the mission.';
    } catch (error) { libraryStatus.textContent = error.message; }
  };
  $('export-art-library').onclick = () => {
    try {
      const mission = draft.snapshot();
      const overrides = mission.artLibraryOverrides ?? {};
      const artwork = (mission.artwork ?? []).filter(item => Object.values(overrides).includes(item.id));
      const bundle = { format: 'chibots-art-library-v1', name: $('library-name').value.trim() || 'My artwork library',
        base: mission.artLibraryRef ?? 'generic-starter', overrides, artwork };
      downloadMissionFile(JSON.stringify(bundle, null, 2), 'application/json', 'chibots-art-library.json');
    } catch (error) { libraryStatus.textContent = error.message; }
  };
  $('export-art-library-zip').onclick = () => {
    try {
      const mission = draft.snapshot();
      const overrides = mission.artLibraryOverrides ?? {};
      const artwork = (mission.artwork ?? []).filter(item => Object.values(overrides).includes(item.id));
      const bundle = { format: 'chibots-art-library-v1', name: $('library-name').value.trim() || 'My artwork library',
        base: mission.artLibraryRef ?? 'generic-starter', overrides, artwork };
      downloadMissionFile(writeArtworkLibraryZip(bundle), 'application/zip', 'chibots-art-library.zip');
    } catch (error) { libraryStatus.textContent = error.message; }
  };
  $('import-art-library').onchange = async () => {
    const input = $('import-art-library');
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 18 * 1024 * 1024) throw Error('Library file is too large.');
      const bundle = file.name.toLowerCase().endsWith('.zip')
        ? readArtworkLibraryZip(new Uint8Array(await file.arrayBuffer())) : JSON.parse(await file.text());
      draft.importArtLibrary(bundle, builtInArtwork.libraries, libraryKinds, normalizeArtwork, artworkFromBase64, validateMissionArtwork);
      $('library-name').value = String(bundle.name ?? 'My artwork library').slice(0, 100);
      draw();
      libraryStatus.textContent = 'Library imported and applied.';
    } catch (error) { libraryStatus.textContent = error.message; }
  };

  $('edit-validate').onclick = () => {
    try {
      validateDraft();
      status.textContent = $('draft-diagnostics').hidden ? 'Draft can be test-played.' :
        'Draft can be test-played. Review the warnings below.';
    } catch (error) {
      status.textContent = error.message;
    }
  };
  function startTest(simulation, images, failures) {
    testPlay(simulation, images, failures);
    testing = true;
  }
  $('edit-test').onclick = async () => {
    const revision = draft.revision();
    try {
      const simulation = validateDraft($('test-robot').value || undefined);
      const decoded = simulation.artwork().size || simulation.libraryArtwork().size
        ? await decodeSessionArtwork(simulation) : { images: new Map(), failures: [] };
      if (revision !== draft.revision() || editor.hidden) return;
      startTest(simulation, decoded.images, decoded.failures);
    } catch (error) {
      status.textContent = error.message;
    }
  };
  function endTest() {
    if (!testing) return;
    exitTest();
    testing = false;
    show();
    status.textContent = 'Test ended. Your draft and undo history are intact.';
  }
  $('exit-test').onclick = endTest;

  const creatorInput = $('artwork-creator');
  const licensePicker = $('artwork-license');
  const licenseHelp = $('artwork-license-help');
  const licenseGuide = $('artwork-license-guide');
  creatorInput.value = rememberArtworkCreator();
  licensePicker.onchange = () => {
    $('artwork-license-details-field').hidden = licensePicker.value !== 'other';
  };
  licenseHelp.onclick = () => {
    licenseGuide.hidden = !licenseGuide.hidden;
    licenseHelp.setAttribute('aria-expanded', String(!licenseGuide.hidden));
  };

  const missionImages = $('mission-artwork-picker');
  const artworkDetails = $('my-artwork');
  const artworkStatus = $('my-artwork-status');
  let displayedImage;
  const artworkDetailsChanged = image => JSON.stringify(image) !== displayedImage;
  function showImageDetails() {
    const image = draft.snapshot().artwork?.find(entry => entry.id === missionImages.value);
    displayedImage = JSON.stringify(image);
    $('artwork-title').value = image?.title ?? '';
    creatorInput.value = image?.creator ?? rememberArtworkCreator();
    const license = image?.license ?? '';
    const known = ['', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0'].includes(license);
    licensePicker.value = known ? license : 'other';
    $('artwork-license-details').value = known ? '' : license;
    licensePicker.onchange();
    const preview = $('artwork-preview');
    preview.hidden = !image;
    if (image) preview.src = 'data:' + image.mime + ';base64,' + image.data;
    else preview.removeAttribute('src');
    $('artwork-credit').textContent = image ? image.width + ' × ' + image.height : '';
    $('save-artwork-credits').disabled = !image;
    $('apply-mission-artwork').disabled = !image || !$('inspect-entity').value.startsWith('target:');
  }
  artworkDetails.addEventListener('toggle', () => {
    if (!artworkDetails.open) return;
    const image = draft.snapshot().artwork?.find(entry => entry.id === missionImages.value);
    if (artworkDetailsChanged(image)) showImageDetails();
  });
  missionImages.onchange = showImageDetails;

  function artworkMetadata() {
    return {
      title: $('artwork-title').value.trim(), creator: creatorInput.value.trim(),
      license: artworkLicenseValue(licensePicker.value, $('artwork-license-details').value)
    };
  }
  function editArtwork(action) {
    artworkStatus.textContent = '';
    try {
      action();
    } catch (error) {
      artworkStatus.textContent = error.message;
    }
  }
  $('save-artwork-credits').onclick = () => editArtwork(() => {
    const mission = draft.snapshot();
    const image = mission.artwork?.find(entry => entry.id === missionImages.value);
    if (!image) return;
    const metadata = artworkMetadata();
    draft.updateArtwork(normalizeArtwork({ ...image, ...metadata }, artworkFromBase64(image.data)), validateMissionArtwork);
    rememberArtworkCreator(metadata.creator);
    draw();
    showImageDetails();
    artworkStatus.textContent = 'Artwork credits saved.';
  });
  $('apply-mission-artwork').onclick = () => editArtwork(() => {
    const key = $('inspect-entity').value;
    const id = missionImages.value;
    if (!key.startsWith('target:') || !id) return;
    draft.applyLibraryArtwork('target', floorPicker.value, key, id, ref => {
      if (!draft.snapshot().artwork?.some(entry => entry.id === ref)) throw Error('Select a mission image.');
    });
    draw({ entity: key });
    artworkStatus.textContent = 'Image applied to the selected target.';
  });

  const artworkPicker = $('artwork-file');
  artworkPicker.onchange = async () => {
    const file = artworkPicker.files[0];
    artworkPicker.value = '';
    const selected = missionImages.value;
    const revision = draft.revision();
    if (!file) return;
    if (file.size > artworkByteLimit) {
      artworkStatus.textContent = 'Choose a PNG or WebP image under 2 MB.';
      return;
    }
    try {
      const metadata = artworkMetadata();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const image = normalizeArtwork({ ...metadata, id: 'user-art/art-1' }, bytes);
      await decodeBrowserArtwork(bytes, image);
      if (revision !== draft.revision() || selected !== missionImages.value || editor.hidden) {
        throw Error('The draft or selected image changed. Select the image again.');
      }
      const knownIds = new Set((draft.snapshot().artwork ?? []).map(entry => entry.id));
      draft.attachArtwork(null, metadata, bytes, normalizeArtwork, validateMissionArtwork);
      const added = draft.snapshot().artwork.find(entry => !knownIds.has(entry.id));
      rememberArtworkCreator(metadata.creator);
      draw();
      missionImages.value = added.id;
      showImageDetails();
      artworkStatus.textContent = 'Image added to My Artwork.';
    } catch (error) {
      artworkStatus.textContent = error.message;
    }
  };

  $('edit-save').onclick = () => applyEdit(() => {
    const mission = draft.snapshot();
    if (mission.artwork?.length) {
      downloadMissionFile(exportMissionPackage(mission, 'artworkDraft'), 'application/zip', 'chibots-mission-draft.zip');
    } else downloadMissionFile(draft.exportDraft(), 'application/json', 'chibots-mission-draft.json');
    status.textContent = 'Download requested. Keep the draft file to reopen it later.';
  });
  $('edit-export-pack').onclick = () => applyEdit(() => {
    validateDraft();
    downloadMissionFile(exportMissionPackage(draft.snapshot()), 'application/zip', 'chibots-mission.zip');
    status.textContent = 'Mission ZIP download requested. Use Open mission ZIP to play it.';
  });

  const filePicker = $('edit-open');
  filePicker.onchange = async () => {
    const file = filePicker.files[0];
    filePicker.value = '';
    if (!file) return;
    const archive = /\.zip$/i.test(file.name ?? '');
    if (file.size > (archive ? missionZipLimit : 1024 * 1024)) {
      status.textContent = archive ? 'Choose a ZIP draft under 16 MB.' : 'Choose a JSON draft under 1 MB.';
      return;
    }
    try {
      const result = archive ? importMissionPackage(new Uint8Array(await file.arrayBuffer())) : null;
      if (result && result.kind !== 'artworkDraft') throw Error('Use Open mission ZIP to play exported missions.');
      if (result) await decodeMissionArtwork(validateMissionArtwork(result.mission), decodeBrowserArtwork);
      const source = result ? null : await file.text();
      if (draft.dirty() && !window.confirm('Replace your unsaved draft with the selected file?')) return;
      if (result) draft.openDraft(result.mission);
      else draft.replaceDraft(source);
      guide = null;
      $('new-mission-options').hidden = true;
      firstEndpoint = null;
      syncFloors();
      draw();
      const inspected = inspectDraft();
      status.textContent = inspected.issues.some(issue => issue.severity === 'error')
        ? 'Draft opened for repair. Fix the errors below before test play.' :
        inspected.issues.length ? 'Draft opened. Review the warnings below.' : 'Draft opened.';
    } catch (error) {
      status.textContent = 'Could not open draft. ' + error.message;
    }
  };
  window.addEventListener('beforeunload', event => {
    if (!draft.dirty()) return;
    event.preventDefault();
    event.returnValue = true;
  });
}
