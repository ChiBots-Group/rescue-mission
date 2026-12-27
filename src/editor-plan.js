'use strict';

const planSymbols = Object.freeze({
  spawn: { symbol: 'S', label: 'Robot start', color: '#f6d36b' },
  zone: { symbol: 'D', label: 'Delivery or goal zone', color: '#83e2ae' },
  elevator: { symbol: 'E', label: 'Elevator', color: '#c9afff' },
  target: { symbol: 'T', label: 'Target', color: '#b8deff' },
  obstacle: { symbol: 'X', label: 'Solid obstacle', color: '#ffc28e' },
  door: { symbol: 'P', label: 'Decorative doorway', color: '#e8eeeb' },
  'closed-door': { symbol: 'C', label: 'Closed door', color: '#e8b59a' },
  window: { symbol: 'W', label: 'Window', color: '#95cde2' },
  furniture: { symbol: 'F', label: 'Furniture', color: '#d2af8a' },
  object: { symbol: 'O', label: 'Object', color: '#e5b77c' }
});

const planLegend = types => types.map(type => {
  const { symbol, label } = planSymbols[type];
  return symbol + ' · ' + label;
}).join('   /   ');

function wallLine(start, end) {
  const points = [];
  let { x, y } = start;
  const dx = Math.abs(end.x - x);
  const dy = -Math.abs(end.y - y);
  const sx = x < end.x ? 1 : -1;
  const sy = y < end.y ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    points.push({ x, y });
    if (x === end.x && y === end.y) return points;
    const doubled = 2 * error;
    if (doubled >= dy) { error += dy; x += sx; }
    if (doubled <= dx) { error += dx; y += sy; }
  }
}

function setupPlanInteraction({ viewport, grid, tool, activeFloor, commitStroke }) {
  let gesture = null;
  const zoom = $('edit-zoom');

  function applyZoom() {
    grid.style.width = zoom.value + '%';
    $('edit-zoom-value').textContent = zoom.value + '%';
  }
  zoom.addEventListener('input', applyZoom);
  $('edit-fit').onclick = () => {
    zoom.value = '100';
    applyZoom();
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  };
  viewport.addEventListener('keydown', event => {
    if (event.target !== viewport) return;
    const offsets = { ArrowUp: [0, -48], ArrowDown: [0, 48], ArrowLeft: [-48, 0], ArrowRight: [48, 0] };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const [left, top] = offsets[event.key];
    viewport.scrollBy(left, top);
  });

  function tileAt(event) {
    const tile = document.elementFromPoint(event.clientX, event.clientY)?.closest('button[data-cell-x]');
    if (!tile || !grid.contains(tile) || tile.disabled) return null;
    return { x: Number(tile.dataset.cellX), y: Number(tile.dataset.cellY) };
  }

  function extendStroke(point) {
    const state = gesture;
    if (!point) {
      state.previous = null;
      return;
    }
    for (const cell of wallLine(state.previous ?? point, point)) {
      const key = cell.y + ':' + cell.x;
      if (state.cells.has(key)) continue;
      const tile = grid.children[cell.y * state.width + cell.x];
      if (!tile || tile.disabled) continue;
      state.cells.set(key, cell);
      tile.classList.add(state.mode === 'wall' ? 'pending-wall' : 'pending-erase');
      state.preview.add(tile);
    }
    state.previous = point;
  }

  function finish(commit) {
    if (!gesture) return;
    const state = gesture;
    gesture = null;
    if (grid.hasPointerCapture(state.pointerId)) grid.releasePointerCapture(state.pointerId);
    for (const tile of state.preview ?? []) tile.classList.remove('pending-wall', 'pending-erase');
    if (commit && state.cells?.size) commitStroke(state.floorId, [...state.cells.values()], state.mode === 'wall');
  }

  grid.addEventListener('pointerdown', event => {
    const mode = tool.value;
    if (gesture || event.button !== 0 || !['wall', 'erase', 'pan'].includes(mode)) return;
    const point = mode === 'pan' ? null : tileAt(event);
    if (mode !== 'pan' && !point) return;
    event.preventDefault();
    gesture = { pointerId: event.pointerId, mode };
    if (mode === 'pan') {
      Object.assign(gesture, {
        x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop
      });
    } else {
      const floor = activeFloor();
      Object.assign(gesture, {
        floorId: floor.id, width: floor.tiles[0].length, cells: new Map(), preview: new Set()
      });
      extendStroke(point);
    }
    grid.setPointerCapture(event.pointerId);
  });
  grid.addEventListener('pointermove', event => {
    if (gesture?.pointerId !== event.pointerId) return;
    if (gesture.mode === 'pan') {
      viewport.scrollLeft = gesture.left + gesture.x - event.clientX;
      viewport.scrollTop = gesture.top + gesture.y - event.clientY;
    } else extendStroke(tileAt(event));
  });
  grid.addEventListener('pointerup', event => {
    if (gesture?.pointerId !== event.pointerId) return;
    if (gesture.cells) extendStroke(tileAt(event));
    finish(true);
  });
  for (const eventName of ['pointercancel', 'lostpointercapture']) {
    grid.addEventListener(eventName, event => {
      if (gesture?.pointerId === event.pointerId) finish(false);
    });
  }
  return Object.freeze({ cancel: () => finish(false) });
}

if (typeof module === 'object') module.exports = { wallLine };
