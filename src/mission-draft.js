'use strict';

const draftFormatVersion = 1;
const draftHistoryLimit = 100;
const targetLibraryArtIds = () => (typeof module === 'object' ? require('./artwork-library.js').builtInArtwork : builtInArtwork)
  .assets.filter(asset => asset.usage === 'target').map(asset => asset.id);
const maxDraftFloors = 12;

function validFloorSize(width, height) {
  return [width, height].every(size => Number.isInteger(size) && size >= 5 && size <= 16);
}

function entitiesOf(mission) {
  return [
    { key: 'spawn', type: 'spawn', entity: mission.spawn },
    { key: 'zone', type: 'zone', entity: mission.zone },
    ...mission.targets.map(entity => ({ key: 'target:' + entity.id, type: 'target', entity })),
    ...mission.endpoints.map(entity => ({ key: 'elevator:' + entity.id, type: 'elevator', entity })),
    ...(mission.fixtures ?? []).map(entity => ({ key: 'fixture:' + entity.id, type: entity.type, entity }))
  ];
}

function draftCell(mission, floorId, x, y) {
  const floor = mission.floors.find(entry => entry.id === floorId);
  if (!floor || !Number.isInteger(x) || !Number.isInteger(y) || x < 1 || y < 1 ||
      y >= floor.tiles.length - 1 || x >= floor.tiles[y].length - 1) return null;
  return { floor, x, y };
}

function tilePose(floorId, x, y) {
  return { floorId, x: x + 0.5, y: y + 0.5 };
}

function sameTile(entity, point) {
  return entity.floorId === point.floorId && Math.floor(entity.x) === Math.floor(point.x) &&
    Math.floor(entity.y) === Math.floor(point.y);
}

function createMissionStarter(template, mode) {
  const mission = structuredClone(template);
  if (mode === 'two-floor') {
    mission.artLibraryRef = 'warehouse';
    delete mission.artLibraryOverrides;
    mission.title = 'My two-floor rescue';
    // The guide teaches the author to place a usable pair.
    mission.endpoints = [];
    return mission;
  }
  if (!['one-floor', 'navigation'].includes(mode)) throw Error('Choose a mission starter.');
  mission.title = 'My one-floor rescue';
  const startFloor = mission.spawn.floorId;
  mission.floors = mission.floors.filter(floor => floor.id === startFloor);
  mission.endpoints = [];
  const target = { ...mission.targets[0], floorId: startFloor, x: 4.5, y: 2.5 };
  if (mode === 'navigation') {
    mission.artLibraryRef = 'garage';
    delete mission.artLibraryOverrides;
    mission.title = 'My navigation challenge';
    mission.zone = { ...mission.zone, floorId: startFloor, x: 4.5, y: 2.5 };
    mission.targets = [];
    mission.objectives = [{ id: 'arrive', title: 'Reach the zone', type: 'visit-zone', zoneId: mission.zone.id }];
    return mission;
  }
  mission.targets = [target];
  mission.objectives = [{ ...mission.objectives[0], targets: [target.id], requiredCount: 1 }];
  return mission;
}

function assertEditableDraft(mission) {
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const list = (value, limit) => Array.isArray(value) && value.length <= limit;
  const id = value => typeof value === 'string' && value.length > 0 && value.length <= 120;
  const point = value => object(value) && id(value.floorId) && [value.x, value.y].every(Number.isFinite);
  const identifiers = (entries, optional = false) => {
    const ids = entries.map(entry => entry.id).filter(value => !(optional && value === undefined));
    return ids.every(id) && new Set(ids).size === ids.length;
  };
  if (!object(mission) || typeof mission.title !== 'string' || !list(mission.floors, maxDraftFloors) ||
      !mission.floors.length || !mission.floors.every(floor => object(floor) && typeof floor.label === 'string' &&
        list(floor.tiles, 32) && floor.tiles.length >= 3 &&
        floor.tiles.every(row => typeof row === 'string' && /^[01]{3,32}$/.test(row) && row.length === floor.tiles[0].length)) ||
      !identifiers(mission.floors)) {
    throw Error('The draft needs 1–12 named floors with unique IDs and rectangular 3–32 tile grids.');
  }
  const fixtures = mission.fixtures ?? [];
  const groups = mission.targetGroups ?? [];
  if (!point(mission.spawn) || !point(mission.zone) || !id(mission.zone.id) ||
      !list(mission.targets, 256) || !list(mission.endpoints, 128) || !list(fixtures, 256) ||
      ![...mission.targets, ...mission.endpoints, ...fixtures].every(point) ||
      !identifiers([...mission.targets, ...mission.endpoints, ...fixtures]) ||
      !fixtures.every(entry => ['obstacle', 'door', 'closed-door', 'window', 'furniture', 'object'].includes(entry.type))) {
    throw Error('The draft needs editable spawn, zone and entity records with unique entity IDs.');
  }
  const idList = value => list(value, 256) && value.every(id);
  if (!list(mission.objectives, 12) || !mission.objectives.every(entry => object(entry) &&
      (entry.targets === undefined || idList(entry.targets)) &&
      (entry.prerequisites === undefined || idList(entry.prerequisites))) || !identifiers(mission.objectives) ||
      !list(groups, 12) || !groups.every(group => object(group) && typeof group.title === 'string' && idList(group.targets)) ||
      !identifiers(groups) || (mission.allowedRobotRefs !== undefined && !idList(mission.allowedRobotRefs)) ||
      (mission.rules !== undefined && !object(mission.rules))) {
    throw Error('The draft contains unsupported objective, target group, or robot settings records.');
  }
}

function createMissionDraft(template) {
  let world = structuredClone(template);
  let saved = JSON.stringify(world);
  const undo = [];
  const redo = [];
  let nextId = 1;
  let revision = 0;

  function remember(stack, value) {
    stack.push(value);
    if (stack.length > draftHistoryLimit) stack.shift();
  }

  function edit(update) {
    const next = structuredClone(world);
    update(next);
    if (JSON.stringify(next) === JSON.stringify(world)) return false;
    remember(undo, world);
    redo.length = 0;
    world = next;
    revision++;
    return true;
  }

  function moveHistory(source, destination) {
    if (!source.length) return false;
    remember(destination, world);
    world = source.pop();
    revision++;
    return true;
  }

  function paintStroke(floorId, cells, wall) {
    if (typeof wall !== 'boolean') return false;
    const points = cells.filter(({ x, y }) => draftCell(world, floorId, x, y));
    if (!points.length) return false;
    return edit(next => {
      const tiles = next.floors.find(floor => floor.id === floorId).tiles;
      for (const { x, y } of points) {
        tiles[y] = tiles[y].slice(0, x) + (wall ? '1' : '0') + tiles[y].slice(x + 1);
      }
    });
  }

  function paint(floorId, x, y, wall) {
    return paintStroke(floorId, [{ x, y }], wall);
  }

  function renameFloor(id, value) {
    const label = value.trim().slice(0, 40);
    if (!label) throw Error('Enter a floor name.');
    if (!world.floors.some(floor => floor.id === id)) throw Error('Choose a floor.');
    return edit(next => { next.floors.find(floor => floor.id === id).label = label; });
  }

  function moveFloor(id, direction) {
    const index = world.floors.findIndex(floor => floor.id === id);
    const destination = index + direction;
    if (index < 0 || ![-1, 1].includes(direction) || destination < 0 ||
        destination >= world.floors.length) return false;
    return edit(next => {
      const [floor] = next.floors.splice(index, 1);
      next.floors.splice(destination, 0, floor);
    });
  }

  function allocateId(prefix) {
    const ids = new Set([world.spawn, world.zone, ...world.floors, ...world.targets,
      ...world.endpoints, ...(world.fixtures ?? []), ...world.objectives, ...(world.targetGroups ?? [])].map(entity => entity.id));
    let id;
    do id = prefix + '-' + nextId++;
    while (ids.has(id));
    return id;
  }

  function addFloor(label, width = 7, height = 5) {
    if (world.floors.length >= maxDraftFloors) throw Error('This editor supports up to 12 floors.');
    const name = label.trim().slice(0, 40);
    if (!name) throw Error('Enter a name for the new floor.');
    if (!validFloorSize(width, height)) {
      throw Error('Floor width and height must be whole numbers from 5 to 16.');
    }
    const id = allocateId('floor');
    const tiles = Array.from({ length: height }, (_, row) =>
      row === 0 || row === height - 1 ? '1'.repeat(width) : '1' + '0'.repeat(width - 2) + '1');
    edit(next => next.floors.push({ id, label: name, tiles }));
    return id;
  }

  function requireOpenTile(floorId, x, y) {
    const cell = draftCell(world, floorId, x, y);
    if (cell?.floor.tiles[y][x] !== '0') throw Error('Choose an open interior tile.');
    return tilePose(floorId, x, y);
  }

  function checkPlacement(kind, pose, excludedKey) {
    const neighbors = entitiesOf(world).filter(({ key, entity }) => key !== excludedKey && sameTile(entity, pose));
    const solid = type => ['obstacle', 'closed-door', 'furniture', 'object'].includes(type);
    if (neighbors.some(({ type }) => solid(type)) || (solid(kind) && neighbors.length)) {
      throw Error('Solid obstacles need an empty tile away from other entities.');
    }
    if (['target', 'elevator', 'door'].includes(kind) && neighbors.some(({ type }) => type === kind)) {
      throw Error('This tile already has an entity of this type.');
    }
  }

  function addReusable(kind, pose, original) {
    checkPlacement(kind, pose);
    if (kind !== 'target' && (world.fixtures?.length ?? 0) >= 256) throw Error('This editor supports up to 256 fixtures.');
    const id = allocateId(kind);
    edit(next => {
      if (kind === 'target') {
        const defaults = { units: 1, definitionRef: 'core/victim' };
        next.targets.push({ ...defaults, ...original, ...pose, id });
        const objective = next.objectives.find(entry => entry.id === 'deliver-both');
        if (objective?.autoInclude !== false && objective?.countState === 'delivered' &&
            objective.zoneId === next.zone.id) {
          const requiresAll = objective.requiredCount === objective.targets.length;
          objective.targets.push(id);
          if (requiresAll) objective.requiredCount++;
        }
      } else {
        next.fixtures ??= [];
        next.fixtures.push({ ...pose, id, type: kind });
      }
    });
    return (kind === 'target' ? 'target:' : 'fixture:') + id;
  }

  function place(kind, floorId, x, y, heading = 0) {
    const pose = requireOpenTile(floorId, x, y);
    if (kind === 'spawn' || kind === 'zone') {
      checkPlacement(kind, pose, kind);
      return edit(next => Object.assign(next[kind], pose, kind === 'spawn' ? { heading } : {}));
    }
    if (['target', 'obstacle', 'door', 'closed-door', 'window', 'furniture', 'object'].includes(kind)) return addReusable(kind, pose);
    throw Error('Choose a supported placement tool.');
  }

  function duplicateEntity(key, floorId, x, y) {
    const record = entitiesOf(world).find(entry => entry.key === key);
    if (!record || !['target', 'obstacle', 'door', 'closed-door', 'window', 'furniture', 'object'].includes(record.type)) {
      throw Error('Only targets, obstacles, and decorative doors can be duplicated.');
    }
    return addReusable(record.type, requireOpenTile(floorId, x, y), record.entity);
  }

  function placePair(first, second, heading) {
    const source = requireOpenTile(first.floorId, first.x, first.y);
    const destination = requireOpenTile(second.floorId, second.x, second.y);
    if (source.floorId === destination.floorId) throw Error('Place the second elevator endpoint on another floor.');
    checkPlacement('elevator', source);
    checkPlacement('elevator', destination);
    const sourceId = allocateId('lift');
    const destinationId = allocateId('lift');
    const defaults = { bidirectional: true, capacity: 1, range: 0.9 };
    return edit(next => next.endpoints.push(
      { ...defaults, ...source, id: sourceId, destinationId, arrivalHeading: first.heading },
      { ...defaults, ...destination, id: destinationId, destinationId: sourceId, arrivalHeading: heading }
    ));
  }

  function remove(floorId, x, y) {
    const pose = tilePose(floorId, x, y);
    const fixture = (world.fixtures ?? []).find(entry => sameTile(entry, pose));
    if (fixture) return edit(next => { next.fixtures = next.fixtures.filter(entry => entry.id !== fixture.id); });
    const target = world.targets.find(entry => sameTile(entry, pose));
    if (target) {
      if (world.targets.length === 1 && world.objectives.every(objective => !objective.type || objective.type === 'rescue')) {
        throw Error('Add a non-rescue objective before removing the last target.');
      }
      return edit(next => {
        next.targets = next.targets.filter(entry => entry.id !== target.id);
        for (const group of next.targetGroups ?? []) {
          group.targets = group.targets.filter(id => id !== target.id);
        }
        for (const objective of next.objectives) {
          if (objective.type && objective.type !== 'rescue') continue;
          if (objective.groupId) {
            const group = next.targetGroups.find(entry => entry.id === objective.groupId);
            objective.requiredCount = Math.min(objective.requiredCount, group.targets.length);
          } else {
            objective.targets = objective.targets.filter(id => id !== target.id);
            objective.requiredCount = Math.min(objective.requiredCount, objective.targets.length);
          }
        }
      });
    }
    const endpoint = world.endpoints.find(entry => sameTile(entry, pose));
    if (endpoint) return edit(next => {
      next.endpoints = next.endpoints.filter(entry => entry.id !== endpoint.id && entry.id !== endpoint.destinationId);
    });
    throw Error('Choose a target, fixture, or elevator endpoint to remove. Use the placement tools to move the start or delivery zone.');
  }

  function assessResize(floorId, width, height) {
    if (!validFloorSize(width, height)) throw Error('Floor width and height must be whole numbers from 5 to 16.');
    const floor = world.floors.find(entry => entry.id === floorId);
    if (!floor) throw Error('Choose a floor to resize.');
    const truncatedEntities = entitiesOf(world).filter(({ entity }) => entity.floorId === floorId &&
      (entity.x >= width - 1 || entity.y >= height - 1));
    if (truncatedEntities.length) {
      throw Error('Move or remove these entities before resizing: ' + truncatedEntities.map(({ key }) => key).join(', ') + '.');
    }
    let removedWalls = 0;
    for (let y = 1; y < floor.tiles.length - 1; y++) {
      for (let x = 1; x < floor.tiles[y].length - 1; x++) {
        if ((x >= width - 1 || y >= height - 1) && floor.tiles[y][x] === '1') removedWalls++;
      }
    }
    const changed = width !== floor.tiles[0].length || height !== floor.tiles.length;
    return { changed, removedWalls };
  }

  function resizeFloor(floorId, width, height) {
    if (!assessResize(floorId, width, height).changed) return false;
    return edit(next => {
      const floor = next.floors.find(entry => entry.id === floorId);
      const old = floor.tiles;
      floor.tiles = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return '1';
        return y < old.length - 1 && x < old[0].length - 1 ? old[y][x] : '0';
      }).join(''));
    });
  }

  function setEntity(key, properties) {
    const record = entitiesOf(world).find(entry => entry.key === key);
    if (!record) throw Error('Choose an entity.');
    const { x, y, floorId = record.entity.floorId } = properties;
    const pose = requireOpenTile(floorId, x, y);
    checkPlacement(record.type, pose, key);
    const { angle, radius, appearance } = properties;
    const allowedHeadings = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const updated = sameTile(record.entity, pose) ? {} : { ...pose };
    if (record.type === 'spawn' || record.type === 'elevator') {
      if (!allowedHeadings.includes(angle)) throw Error('Choose a heading.');
      updated[record.type === 'spawn' ? 'heading' : 'arrivalHeading'] = angle;
    }
    if (record.type === 'zone' || record.type === 'elevator') {
      if (!Number.isFinite(radius) || radius < .25 || radius > 1.5) throw Error('Radius must be from 0.25 to 1.5 tiles.');
      updated[record.type === 'zone' ? 'radius' : 'range'] = radius;
    }
    if (record.type === 'target') {
      if (!['core/person', 'core/marker', ...(world.artwork ?? []).map(record => record.id), ...targetLibraryArtIds()].includes(appearance)) throw Error('Choose a target appearance.');
      updated.appearanceRef = appearance;
    }
    if (record.type === 'elevator' && world.endpoints.some(endpoint =>
      endpoint.id === record.entity.destinationId && endpoint.floorId === floorId)) {
      throw Error('Linked elevator endpoints must stay on different floors.');
    }
    return edit(next => Object.assign(entitiesOf(next).find(entry => entry.key === key).entity, updated));
  }

  function validateMissionObjectives(mission, validate) {
    return validate(mission.objectives, new Set(mission.targets.map(target => target.id)),
      new Set([mission.zone.id]), mission.targetGroups ?? []);
  }

  function addTargetGroup() {
    if ((world.targetGroups ?? []).length >= 12) throw Error('This editor supports up to 12 target groups.');
    const id = allocateId('group');
    edit(next => {
      next.targetGroups ??= [];
      next.targetGroups.push({ id, title: 'New target group', targets: [] });
    });
    return id;
  }

  function setTargetGroup(id, values, validate) {
    const title = values.title.trim().slice(0, 80);
    if (!title) throw Error('Enter a target group name.');
    return edit(next => {
      const group = (next.targetGroups ?? []).find(entry => entry.id === id);
      if (!group) throw Error('Choose a target group.');
      Object.assign(group, { title, targets: [...values.targets] });
      validateMissionObjectives(next, validate);
    });
  }

  function removeTargetGroup(id) {
    if (world.objectives.some(objective => objective.groupId === id)) {
      throw Error('Change objectives that use this group before removing it.');
    }
    return edit(next => {
      next.targetGroups = (next.targetGroups ?? []).filter(group => group.id !== id);
    });
  }

  function addObjective() {
    if (world.objectives.length >= 12) throw Error('This editor supports up to 12 objectives.');
    const id = allocateId('objective');
    edit(next => next.objectives.push(next.targets.length ?
      { id, title: 'New objective', targets: next.targets.map(target => target.id),
        requiredCount: 1, countState: 'delivered', zoneId: next.zone.id } :
      { id, title: 'New objective', type: 'visit-zone', zoneId: next.zone.id }));
    return id;
  }

  function setObjective(id, values, validate) {
    const title = values.title.trim().slice(0, 80);
    if (!title) throw Error('Enter an objective name.');
    return edit(next => {
      const index = next.objectives.findIndex(objective => objective.id === id);
      if (index < 0) throw Error('Choose an objective.');
      const type = values.type ?? 'rescue';
      const objective = { id, title, type, prerequisites: values.prerequisites ?? [], autoInclude: false };
      if (type === 'rescue') {
        objective.requiredCount = values.requiredCount;
        objective.countState = values.countState;
        if (values.groupId) objective.groupId = values.groupId;
        else objective.targets = values.targets;
        if (objective.countState === 'delivered') objective.zoneId = next.zone.id;
      } else if (type === 'visit-zone') objective.zoneId = next.zone.id;
      else if (type === 'survive') objective.seconds = values.seconds;
      next.objectives[index] = objective;
      validateMissionObjectives(next, validate);
    });
  }

  function removeObjective(id) {
    if (world.objectives.length <= 1) throw Error('Keep at least one objective.');
    if (!world.objectives.some(objective => objective.id === id)) throw Error('Choose an objective.');
    return edit(next => {
      next.objectives = next.objectives.filter(objective => objective.id !== id);
      for (const objective of next.objectives) {
        if (objective.prerequisites) objective.prerequisites = objective.prerequisites.filter(parent => parent !== id);
      }
    });
  }

  function saveRobotProfile(profile, existingId = null) {
    const validate = typeof module === 'object' ? require('./robot-library.js').validateRobotProfile : validateRobotProfile;
    const profiles = world.customRobots ?? [];
    const index = profiles.findIndex(item => item.id === existingId);
    if (existingId && index < 0) throw Error('Only custom robots can be updated.');
    if (index < 0 && profiles.length >= 12) throw Error('A mission can contain up to 12 custom robots.');
    let n = 1;
    while (profiles.some(item => item.id === 'user-robot/robot-' + n)) n++;
    const id = existingId ?? 'user-robot/robot-' + n;
    const record = validate({ ...profile, formatVersion: 1, kind: 'robot', id }, true);
    edit(next => {
      next.customRobots ??= [];
      if (index < 0) {
        next.customRobots.push(record);
        const allowed = next.allowedRobotRefs ?? [next.robotRef];
        if (allowed.length < 12) next.allowedRobotRefs = [...allowed, id];
      } else next.customRobots[index] = record;
    });
    return id;
  }

  function removeRobotProfile(id) {
    if (!(world.customRobots ?? []).some(item => item.id === id)) throw Error('Built-in robots cannot be removed.');
    return edit(next => {
      next.customRobots = next.customRobots.filter(item => item.id !== id);
      const allowed = (next.allowedRobotRefs ?? [next.robotRef]).filter(ref => ref !== id);
      if (!allowed.length) allowed.push('core/prototype-rover');
      next.allowedRobotRefs = allowed;
      if (next.robotRef === id) next.robotRef = allowed[0];
    });
  }

  function setMissionSettings(settings, validate) {
    return edit(next => {
      next.robotRef = settings.robotRef;
      next.allowedRobotRefs = [...settings.allowedRobotRefs];
      next.rules = { ...next.rules, ...settings.rules };
      validate(next);
    });
  }

  function title(value) {
    return edit(next => { next.title = value.trim().slice(0, 80); });
  }

  function exportDraft() {
    return JSON.stringify({ formatVersion: draftFormatVersion, kind: 'editorDraft', mission: world }, null, 2);
  }

  function replaceDraft(source) {
    const record = JSON.parse(source);
    if (!record || record.kind !== 'editorDraft' || record.formatVersion !== draftFormatVersion) {
      throw Error('Expected an editable mission draft with format version 1.');
    }
    const next = structuredClone(record.mission);
    assertEditableDraft(next);
    if (Object.hasOwn(next, 'artwork')) throw Error('Open image-bearing drafts as ZIP files.');
    world = next;
    revision++;
    saved = JSON.stringify(world);
    undo.length = 0;
    redo.length = 0;
  }

  function newDraft(starter) {
    world = structuredClone(starter);
    revision++;
    saved = JSON.stringify(world);
    undo.length = 0;
    redo.length = 0;
  }

  function applyLibraryArtwork(usage, floorId, entityKey, ref, lookup) {
    if (ref) lookup(ref, usage);
    return edit(next => {
      let record;
      let field = 'artworkRef';
      if (usage === 'floor' || usage === 'wall') {
        record = next.floors.find(floor => floor.id === floorId);
        field = usage === 'floor' ? 'floorArtRef' : 'wallArtRef';
      } else if (usage === 'robot') {
        record = next;
        field = 'robotArtRef';
      } else {
        const selected = entitiesOf(next).find(entry => entry.key === entityKey);
        if (selected?.type !== usage) throw Error('Select a ' + usage + ' in Entity properties first.');
        record = selected.entity;
        if (usage === 'target') field = 'appearanceRef';
      }
      if (!record) throw Error('Choose a floor or entity.');
      if (ref) record[field] = ref;
      else delete record[field];
    });
  }

  function setArtLibrary(id, libraries) {
    if (!libraries.some(library => library.id === id)) throw Error('Choose an artwork library.');
    return edit(next => {
      next.artLibraryRef = id;
      delete next.artLibraryOverrides;
      for (const floor of next.floors) { delete floor.wallArtRef; delete floor.floorArtRef; }
      for (const target of next.targets) delete target.appearanceRef;
      for (const entity of [...next.endpoints, ...(next.fixtures ?? []), next.zone]) delete entity.artworkRef;
      delete next.robotArtRef;
    });
  }

  function setLibraryImage(kind, metadata, bytes, normalize, validate, kinds) {
    if (!world.artLibraryRef || !kinds.includes(kind)) throw Error('Choose a library and artwork type.');
    const existing = new Set((world.artwork ?? []).map(entry => entry.id));
    let number = 1;
    while (existing.has('user-art/art-' + number)) number++;
    const record = normalize({ ...metadata, id: 'user-art/art-' + number }, bytes);
    return edit(next => {
      next.artwork ??= [];
      next.artwork.push(record);
      next.artLibraryOverrides ??= {};
      next.artLibraryOverrides[kind] = record.id;
      validate(next);
    });
  }

  function resetLibraryImage(kind) {
    return edit(next => { if (next.artLibraryOverrides) delete next.artLibraryOverrides[kind]; });
  }

  function importArtLibrary(bundle, libraries, kinds, normalize, fromBase64, validate) {
    if (bundle?.format !== 'chibots-art-library-v1' || !libraries.some(entry => entry.id === bundle.base) ||
        !bundle.overrides || !Array.isArray(bundle.artwork)) throw Error('Unsupported artwork library.');
    return edit(next => {
      const mapping = {};
      const used = new Set((next.artwork ?? []).map(entry => entry.id));
      for (const [kind, oldId] of Object.entries(bundle.overrides)) {
        const source = bundle.artwork.find(entry => entry.id === oldId);
        if (!kinds.includes(kind) || !source) throw Error('Invalid library artwork: ' + kind);
        let n = 1;
        while (used.has('user-art/art-' + n)) n++;
        const id = 'user-art/art-' + n;
        used.add(id);
        next.artwork ??= [];
        next.artwork.push(normalize({ ...source, id }, fromBase64(source.data)));
        mapping[kind] = id;
      }
      next.artLibraryRef = bundle.base;
      next.artLibraryOverrides = mapping;
      for (const floor of next.floors) { delete floor.wallArtRef; delete floor.floorArtRef; }
      for (const target of next.targets) delete target.appearanceRef;
      for (const entity of [...next.endpoints, ...(next.fixtures ?? []), next.zone]) delete entity.artworkRef;
      delete next.robotArtRef;
      validate(next);
    });
  }

  function attachArtwork(targetId, metadata, bytes, normalize, validate) {
    const target = world.targets.find(entry => entry.id === targetId);
    if (targetId !== null && !target) throw Error('Select a rescue target before adding artwork.');
    const existing = new Set((world.artwork ?? []).map(entry => entry.id));
    let number = 1;
    while (existing.has('user-art/art-' + number)) number++;
    const record = normalize({ ...metadata, id: 'user-art/art-' + number }, bytes);
    return edit(next => {
      next.artwork ??= [];
      next.artwork.push(record);
      if (target) next.targets.find(entry => entry.id === targetId).appearanceRef = record.id;
      validate(next);
    });
  }

  function updateArtwork(record, validate) {
    return edit(next => {
      const index = next.artwork?.findIndex(entry => entry.id === record.id) ?? -1;
      if (index < 0) throw Error('Select a mission image.');
      next.artwork[index] = record;
      validate(next);
    });
  }

  function openDraft(mission) {
    assertEditableDraft(mission);
    newDraft(mission);
  }

  function snapshot() { return structuredClone(world); }
  function dirty() { return JSON.stringify(world) !== saved; }

  return Object.freeze({
    snapshot, dirty, paint, paintStroke, renameFloor, moveFloor, title, addFloor, assessResize, resizeFloor, place, placePair, remove,
    setEntity, duplicateEntity, saveRobotProfile, removeRobotProfile, setMissionSettings, applyLibraryArtwork, setArtLibrary, setLibraryImage, resetLibraryImage, importArtLibrary, attachArtwork, updateArtwork, openDraft, revision: () => revision, addTargetGroup, setTargetGroup, removeTargetGroup, addObjective, setObjective, removeObjective, newDraft, exportDraft, replaceDraft,
    undo: () => moveHistory(undo, redo),
    redo: () => moveHistory(redo, undo),
    canUndo: () => Boolean(undo.length),
    canRedo: () => Boolean(redo.length)
  });
}

if (typeof module === 'object') module.exports = { createMissionDraft, createMissionStarter, assertEditableDraft, entitiesOf };
