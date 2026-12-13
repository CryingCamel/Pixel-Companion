// SPDX-License-Identifier: GPL-3.0-only
const mascotModule = globalThis.__agDualMascotRig;

function createStage(element) {
  let rig = null;
  let config = { mascot: 'off', minis: [], pot: null, presentation: {}, positions: {}, stacks: {} };
  let draft = null;
  let hostState = {
    camp: 'claude',
    streaming: false,
    streamTier: 2,
    hasError: false,
    yieldMode: 'none',
    orchestrator: false,
    reducedMotion: false,
  };

  const mountOptions = {
    camp: 'claude',
    keepTowerSilhouettes: true,
    prismTower: true,
    freeRoam: true,
    retainFrameWhenHidden: true,
  };
  mountOptions.onPlace = (id, position) => {
    if (draft) draft.positions[id] = position;
  };
  function clearOfObstacle(center, half, top, bottom, min, max) {
    const obstacle = mountOptions.obstacle;
    if (!obstacle || top >= obstacle.y + obstacle.height || bottom <= obstacle.y) return center;
    const left = Math.floor(obstacle.x - half - 6);
    const right = Math.ceil(obstacle.x + obstacle.width + half + 6);
    if (center <= left || center >= right) return center;
    if (left >= min && (right > max || center - left <= right - center)) return left;
    return right <= max ? right : center;
  }
  mountOptions.avoidObstacle = clearOfObstacle;

  let habitatPosition = null;
  let drag = null;
  mountOptions.isPropDragging = () => Boolean(drag);
  let habitatReturnTimer;
  const propSelector = '.ag-v2-habitat-prop';

  mountOptions.onReturnHome = () => {
    if (!draft && !drag && habitatPosition !== config.pot) {
      const prop = element.querySelector(propSelector);
      if (prop) {
        clearTimeout(habitatReturnTimer);
        prop.dataset.returning = '1';
        habitatReturnTimer = setTimeout(() => { delete prop.dataset.returning; }, 900);
      }
      habitatPosition = config.pot;
    }
    requestAnimationFrame(positionHabitat);
  };

  function habitatCenter(width) {
    if (Number.isFinite(habitatPosition?.x)) return habitatPosition.x * width;
    if (habitatPosition) return width - 12 - habitatPosition.right;
    return 22;
  }

  function positionHabitat() {
    const prop = element.querySelector(propSelector);
    if (!rig || !prop || drag || element.clientWidth < 32) return;
    const width = element.clientWidth;
    const bottom = Math.max(0, Math.min(element.clientHeight - 30, habitatPosition?.bottom ?? 2));
    const cx = Math.max(14, Math.min(width - 14, habitatCenter(width)));
    const safe = clearOfObstacle(cx, 12, -bottom - 30, -bottom, 14, width - 14);
    prop.style.left = 'auto';
    prop.style.right = (width - 12 - safe) + 'px';
    prop.style.bottom = bottom + 'px';
    const left = safe < width * 0.45 ? Math.round(safe + 12) : undefined;
    if (mountOptions.roamLeft !== left) {
      mountOptions.roamLeft = left;
      rig.refreshPlacement();
    }
  }

  const resize = new ResizeObserver(() => {
    rig?.refreshPlacement();
    requestAnimationFrame(positionHabitat);
  });
  resize.observe(element);

  element.addEventListener('pointerdown', (event) => {
    const prop = event.target.closest(propSelector);
    if (event.button !== 0 || !prop) return;
    const style = getComputedStyle(prop);
    const right = parseFloat(style.right);
    const bottom = parseFloat(style.bottom);
    if (prop.dataset.returning) {
      prop.style.right = `${right}px`;
      prop.style.bottom = `${bottom}px`;
    }
    clearTimeout(habitatReturnTimer);
    delete prop.dataset.returning;
    drag = {
      prop, id: event.pointerId, x: event.clientX, y: event.clientY,
      right, bottom, width: element.clientWidth, height: element.clientHeight,
      lastX: event.clientX, lastAt: performance.now(), tilt: 0, moved: false,
    };
    try { prop.setPointerCapture(event.pointerId); } catch {}
    event.preventDefault();
  });
  window.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 2) return;
    drag.moved = true;
    drag.prop.dataset.dragging = '1';
    const { width, height } = drag;
    const now = performance.now();
    const speed = (event.clientX - drag.lastX) * 16 / Math.max(8, now - drag.lastAt);
    drag.tilt += (Math.max(-12, Math.min(12, -speed * .65)) - drag.tilt) * .42;
    drag.lastX = event.clientX;
    drag.lastAt = now;
    habitatPosition = {
      x: Math.max(14, Math.min(width - 14, width - 12 - drag.right + dx)) / width,
      bottom: Math.max(0, Math.min(height - 30, Math.round(drag.bottom - dy))),
    };
    const tx = habitatPosition.x * width - (width - 12 - drag.right);
    const ty = drag.bottom - habitatPosition.bottom;
    drag.prop.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) rotate(' + drag.tilt.toFixed(2) + 'deg)';
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      delete drag.prop.dataset.dragging;
      if (drag.moved && draft) draft.pot = habitatPosition;
      drag.prop.style.transform = '';
      drag = null;
      positionHabitat();
    });
  }

  function applyHostStateToRig() {
    if (!rig) return;
    try {
      rig.setState({
        camp: hostState.camp,
        streaming: hostState.streaming,
        streamTier: hostState.streamTier,
        hasError: hostState.hasError,
        yieldMode: draft ? 'none' : hostState.yieldMode,
        orchestrator: hostState.orchestrator,
        reducedMotion: hostState.reducedMotion,
      });
    } catch {}
  }

  function update(next) {
    if (!next) return;
    const changed = next.mascot !== config.mascot || next.minis.join() !== config.minis.join();
    const previousBehavior = config.behavior;
    const previousPresentation = config.presentation;
    const habitatChanged = next.habitat !== config.habitat;
    const needsMount = changed || !rig;
    if (!drag && !draft && (needsMount || JSON.stringify(next.pot) !== JSON.stringify(config.pot))) habitatPosition = next.pot;
    config = next;
    mountOptions.camp = hostState.camp;
    mountOptions.behavior = next.behavior;
    mountOptions.presentation = next.presentation;
    mountOptions.positions = draft?.positions ?? next.positions;
    mountOptions.stacks = draft?.stacks ?? next.stacks;
    mountOptions.rainbow = next.rainbow;
    if (needsMount) {
      rig?.dispose();
      mountOptions.mascot = next.mascot;
      mountOptions.miniCrabIds = next.minis;
      rig = next.mascot === 'off' ? null : mascotModule.mountDualMascotStage(element, mountOptions);
      applyHostStateToRig();
    }
    if (needsMount || habitatChanged) rig?.setHabitatPreview(next.habitat);
    if (rig) {
      for (const actor of element.querySelectorAll('[data-mascot-id], [data-mini-crab]')) {
        const id = actor.dataset.mascotId || actor.dataset.miniCrab;
        actor.dataset.appearance = next.presentation[id]?.appearance ?? 'original';
      }
    }
    if (rig && !needsMount && JSON.stringify(previousBehavior) !== JSON.stringify(next.behavior)) rig.refreshBehavior(previousBehavior);
    if (rig && JSON.stringify(previousPresentation) !== JSON.stringify(next.presentation)) {
      rig.refreshPresentation();
      for (const id of Object.keys(previousPresentation)) {
        if (previousPresentation[id]?.effect === false && next.presentation[id]?.effect !== false) rig.previewCharacter(id);
      }
    }
    requestAnimationFrame(positionHabitat);
  }

  function setHostState(next) {
    if (!next || typeof next !== 'object') return;
    hostState = { ...hostState, ...next };
    if (hostState.camp) mountOptions.camp = hostState.camp;
    applyHostStateToRig();
  }

  function notify(event, payload = {}) {
    if (!rig || !event) return;
    try { rig.notify(event, payload); } catch {}
  }

  function onUserType(text) {
    if (!rig) return;
    try { rig.onUserType(text); } catch {}
  }

  function arrange(command) {
    if (!rig) return;
    if (command === 'stack') {
      rig.triggerDemo('wake');
      const layout = rig.getLayoutSnapshot();
      const members = [...layout.actors, ...(layout.miniPileEnabled ? layout.minis : [])];
      const base = members[0]?.id;
      if (layout.towers.some((tower) => tower.length === members.length)) return;
      rig.triggerDemo('unstack');
      for (const member of members.slice(1)) rig.stackOnto(member.id, base);
    } else if (command === 'home') rig.returnHome();
    requestAnimationFrame(positionHabitat);
  }

  function setObstacle(obstacle) {
    mountOptions.obstacle = obstacle;
    rig?.refreshPlacement();
    requestAnimationFrame(positionHabitat);
  }

  function teamAction(action) {
    if (!rig) return;
    if (action === 'togglePhase') rig.togglePhase();
    else if (action === 'rainbow') rig.playRainbow();
    else rig.triggerDemo(action);
    if (action === 'campSwitch') {
      const nextCamp = rig.getLayoutSnapshot().camp;
      mountOptions.camp = nextCamp;
      hostState.camp = nextCamp;
    }
    if (action === 'unstack') requestAnimationFrame(positionHabitat);
  }

  function beginLayout() {
    if (!rig || draft) return false;
    draft = { positions: { ...config.positions }, stacks: { ...config.stacks }, pot: config.pot };
    mountOptions.editingLayout = true;
    mountOptions.positions = draft.positions;
    mountOptions.stacks = draft.stacks;
    habitatPosition = draft.pot;
    clearTimeout(habitatReturnTimer);
    const prop = element.querySelector(propSelector);
    if (prop) delete prop.dataset.returning;
    applyHostStateToRig();
    rig.showHome(true);
    requestAnimationFrame(positionHabitat);
    return true;
  }

  function getLayout() {
    const width = element.clientWidth;
    const center = Math.max(14, Math.min(width - 14, habitatCenter(width)));
    return { ...rig.captureLayout(), pot: { x: center / width, bottom: habitatPosition?.bottom ?? 2 } };
  }

  function endLayout(saved = config) {
    draft = null;
    mountOptions.editingLayout = false;
    habitatPosition = saved.pot;
    update(saved);
    applyHostStateToRig();
    rig?.showHome();
  }

  function interactionState() {
    const state = rig?.getLayoutSnapshot();
    const count = (state?.actors.length ?? 0) + (state?.minis.length ?? 0);
    return {
      dozing: state?.dozing === true,
      tower: Boolean(state?.towers.length),
      fullTower: state?.towers.some((members) => members.length === count) === true,
    };
  }

  return {
    update, setHostState, notify, onUserType,
    arrange, setObstacle, teamAction, beginLayout, getLayout, endLayout, interactionState,
    cycleStatus: () => rig?.getCycleStatus(),
    characterAction: (id, action) => rig?.performCharacter(id, action),
    preview: (id) => rig?.previewCharacter(id),
    refreshLayout: () => { rig?.refreshPlacement(); requestAnimationFrame(positionHabitat); },
    isPeeking: () => !draft && hostState.yieldMode === 'peek',
  };
}