'use strict';

function setupMissionEditor({ template, robots, references, validate, validateSettings, testPlay, exitTest, showView }) {
  const editor = $('editor');
  const draft = createMissionDraft(template);
  const floorPicker = $('edit-floor');
  const grid = $('edit-grid');
  const viewport = $('edit-plan');
  const toolPicker = $('edit-tool');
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
    layout: ['Draw your floor plan', 'Use Paint wall or Erase wall to shape the room. Keep a clear route between the start, target, and delivery zone. You can undo any edit.'],
    entities: ['Place mission entities', 'Place the robot start and zone. Add targets if the mission calls for rescue. Use Entity properties to adjust positions or appearances.'],
    elevator: ['Connect the floors', 'Choose Place linked elevator pair. Try column 5, row 3 on both floors. Set the heading to East on Ground Floor and West on Upper Floor, then tap the tile on each floor.'],
    objectives: ['Review objectives', 'Open Mission objectives to confirm the objective type and what counts as success. Use Validate to check your mission.'],
    test: ['Test and save', 'Select Test play to try the mission. End the test to return to this draft, then select Download draft. Open draft lets you reopen the saved file.']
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
    if (tool) $('edit-tool').value = tool;
    if (step === 'objectives') $('objective-panel').open = true;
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
        message: 'Place a linked elevator pair before testing this two-floor mission.', field: 'edit-tool' });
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
    $('duplicate-entity').hidden = !['target', 'obstacle', 'door'].includes(record?.type);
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
    const art = (mission.artwork ?? []).find(entry => entry.id === entity?.appearanceRef) ??
      builtInArtwork.assets.find(entry => entry.id === entity?.appearanceRef && entry.usage === 'target');
    fillPicker($('inspect-art'), [['core/person', 'Gold target'], ['core/marker', 'Blue target'],
      ...builtInArtwork.assets.filter(entry => entry.usage === 'target')
        .map(entry => [entry.id, builtInArtwork.libraries.find(library => library.id === entry.library).title + ' target']),
      ...(mission.artwork ?? []).map(entry => [entry.id, entry.title])],
    entity?.appearanceRef ?? (entity?.definitionRef === 'core/marker-target' ? 'core/marker' : 'core/person'));
    $('custom-artwork').hidden = record?.type !== 'target';
    const preview = $('artwork-preview');
    preview.hidden = !art;
    if (art) {
      preview.src = 'data:' + art.mime + ';base64,' + art.data;
      $('artwork-credit').textContent = art.title + ' · ' + art.creator + ' · ' + art.license;
    } else {
      preview.removeAttribute?.('src');
      $('artwork-credit').textContent = '';
    }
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

  function syncMissionSettings(mission) {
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
    if (!options.keepDiagnostics) $('draft-diagnostics').hidden = true;
    const floor = activeFloor(mission);
    const floorIndex = mission.floors.indexOf(floor);
    $('edit-rename-floor').value = floor.label;
    $('move-floor-up').disabled = floorIndex === 0;
    $('move-floor-down').disabled = floorIndex === mission.floors.length - 1;
    grid.dataset.tool = toolPicker.value;
    $('edit-title').value = mission.title;
    $('resize-width').value = floor.tiles[0].length;
    $('resize-height').value = floor.tiles.length;
    syncInspector(mission, floor, options.entity);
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
    if (!libraryPicker.options.length) {
      fillPicker(libraryPicker, builtInArtwork.libraries.map(library => [library.id, library.title]), 'generic-starter');
      usagePicker.value = 'wall';
      syncLibraryPicker();
    }
    draw();
    $('edit-title').focus();
  }

  $('create-mission').onclick = () => {
    if (testing) endTest();
    else show();
  };
  $('new-mission').onclick = () => {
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
    $('edit-tool').focus();
  };
  $('edit-close').onclick = () => $('nav-play').click();
  $('edit-title').addEventListener('change', event => {
    draft.title(event.target.value);
    draw();
  });
  floorPicker.onchange = () => { interactions.cancel(); draw(); };
  toolPicker.onchange = () => { interactions.cancel(); firstEndpoint = null; draw(); };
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
  const assetPicker = $('asset-pick');
  function syncLibraryPicker() {
    const available = builtInArtwork.assets.filter(asset =>
      asset.library === libraryPicker.value && asset.usage === usagePicker.value);
    fillPicker(assetPicker, available.map(asset => [asset.id, asset.title]));
    const asset = available.find(entry => entry.id === assetPicker.value);
    if (!asset) return;
    $('library-art-preview').src = 'data:' + asset.mime + ';base64,' + asset.data;
    $('library-art-credit').textContent = asset.creator + ' · ' + asset.license + '. ' + asset.provenance;
  }
  libraryPicker.onchange = syncLibraryPicker;
  usagePicker.onchange = syncLibraryPicker;
  assetPicker.onchange = syncLibraryPicker;

  function applyLibrary(ref) {
    applyEdit(() => {
      draft.applyLibraryArtwork(usagePicker.value, floorPicker.value, $('inspect-entity').value,
        ref, getLibraryArtwork);
      draw();
      status.textContent = ref ? 'Built-in artwork applied.' : 'Default artwork restored.';
    });
  }
  $('apply-library-art').onclick = () => applyLibrary(assetPicker.value);
  $('reset-library-art').onclick = () => applyLibrary(undefined);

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

  const artworkPicker = $('artwork-file');
  artworkPicker.onchange = async () => {
    const file = artworkPicker.files[0];
    artworkPicker.value = '';
    const selected = $('inspect-entity').value;
    const revision = draft.revision();
    if (!file || !selected.startsWith('target:')) return;
    if (file.size > artworkByteLimit) {
      status.textContent = 'Choose a PNG or WebP image under 2 MB.';
      return;
    }
    try {
      const metadata = {
        title: $('artwork-title').value.trim(), creator: creatorInput.value.trim(),
        license: artworkLicenseValue(licensePicker.value, $('artwork-license-details').value)
      };
      const bytes = new Uint8Array(await file.arrayBuffer());
      const image = normalizeArtwork({ ...metadata, id: 'user-art/art-1' }, bytes);
      await decodeBrowserArtwork(bytes, image);
      if (revision !== draft.revision() || selected !== $('inspect-entity').value || editor.hidden) {
        throw Error('The selected draft or target changed. Select the image again.');
      }
      draft.attachArtwork(selected.slice('target:'.length), metadata, bytes, normalizeArtwork, validateMissionArtwork);
      creatorInput.value = rememberArtworkCreator(metadata.creator);
      draw({ entity: selected });
      status.textContent = 'Custom artwork applied to the selected target.';
    } catch (error) {
      status.textContent = error.message;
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
