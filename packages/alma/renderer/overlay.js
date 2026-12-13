// SPDX-License-Identifier: GPL-3.0-only
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
companion.moveMotionPreference(reducedMotionQuery.matches);
reducedMotionQuery.addEventListener('change', (event) => companion.moveMotionPreference(event.matches));

const stageEl = document.querySelector('#stage');
const stage = createStage(stageEl);
let stageZoomFactor = 1;
let floorDip = 0;
let floorStageHeightDip = 270;
let liftY = 0;
let liftTargetY = 0;
let liftVel = 0;
let liftMode = 'spring'; // 'spring' (上升过冲回弹) | 'drop' (重力下落+二次弹性回弹)
let liftBounces = 0;
let liftRaf = 0;
let liftLastTs = 0;

function applyStageFloorVars(yCss) {
  const clamped = Math.max(0, yCss);
  const hCss = Math.max(84, floorStageHeightDip / stageZoomFactor);
  document.documentElement.style.setProperty('--stage-height', hCss.toFixed(2) + 'px');
  document.documentElement.style.setProperty('--stage-lift', clamped.toFixed(2) + 'px');
}

function stepFloorPhysics(ts) {
  liftRaf = 0;
  const dt = Math.min(0.032, Math.max(0.004, (ts - liftLastTs) / 1000));
  liftLastTs = ts;

  if (liftMode === 'drop') {
    // 重力加速下落，撞到输入框顶边后按真实恢复系数做 2 次干脆的弹性回弹
    const gravity = 4200;
    liftVel -= gravity * dt;
    liftY += liftVel * dt;
    if (liftY <= liftTargetY) {
      liftY = liftTargetY;
      const impact = Math.abs(liftVel);
      if (impact > 95 && liftBounces < 2) {
        const restitution = liftBounces === 0 ? 0.36 : 0.26;
        liftVel = Math.min(340, impact * restitution);
        liftBounces += 1;
      } else {
        liftVel = 0;
        applyStageFloorVars(liftTargetY);
        return;
      }
    }
    applyStageFloorVars(liftY);
    liftRaf = requestAnimationFrame(stepFloorPhysics);
    return;
  }

  // 上升（如上传图片/多行扩高）：欠阻尼弹簧，快速跟升并在顶部带轻快过冲回弹
  const stiffness = 480;
  const damping = 22;
  const disp = liftY - liftTargetY;
  const acc = -stiffness * disp - damping * liftVel;
  liftVel += acc * dt;
  liftY += liftVel * dt;
  if (Math.abs(liftY - liftTargetY) < 0.35 && Math.abs(liftVel) < 4) {
    liftY = liftTargetY;
    liftVel = 0;
    applyStageFloorVars(liftTargetY);
    return;
  }
  applyStageFloorVars(liftY);
  liftRaf = requestAnimationFrame(stepFloorPhysics);
}

function setStageFloor({ floorOffset = 0, stageHeight = 270, animate = false } = {}) {
  floorDip = Number.isFinite(floorOffset) ? Math.max(0, floorOffset) : 0;
  floorStageHeightDip = Number.isFinite(stageHeight) ? Math.max(84, stageHeight) : 270;
  const nextTarget = floorDip / stageZoomFactor;
  const delta = nextTarget - liftY;
  liftTargetY = nextTarget;

  if (!animate || reducedMotionQuery.matches || Math.abs(delta) < 3) {
    if (liftRaf) { cancelAnimationFrame(liftRaf); liftRaf = 0; }
    liftY = nextTarget;
    liftVel = 0;
    liftBounces = 0;
    applyStageFloorVars(liftY);
    return;
  }

  if (delta < 0) {
    // 删掉附件或清空换行：重力下落 + 弹性回弹
    liftMode = 'drop';
    liftBounces = 0;
    if (liftVel > 0) liftVel *= 0.2;
  } else {
    // 上传附件或换行撑高：弹簧跃升 + 顶部柔和回弹
    liftMode = 'spring';
    liftBounces = 0;
    liftVel = Math.max(liftVel, Math.min(260, delta * 3.4));
  }

  if (!liftRaf) {
    liftLastTs = performance.now();
    liftRaf = requestAnimationFrame(stepFloorPhysics);
  }
}

const actorSelector = '.ag-v2-mascot-actor, .ag-v2-mini-crab-canvas, .ag-v2-habitat-prop';
const menu = document.querySelector('#companion-menu');
const editor = document.querySelector('#layout-editor');
const saveLayout = document.querySelector('#layout-save');
const cancelLayout = document.querySelector('#layout-cancel');
const layoutStatus = document.querySelector('#layout-status');
let menuOrigin;
const levels = [];
let lastHoverWakeAt = 0;

function closeMenu(notify = true) {
  if (menu.hidden) return;
  menu.hidden = true;
  menuOrigin = null;
  levels.length = 0;
  document.documentElement.removeAttribute('data-context-menu');
  if (notify) companion.closeMenu();
}

function fitMenu() {
  if (menu.hidden) return;
  const { x, y } = menuOrigin;
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  const preferred = x + width + 8 <= innerWidth ? x + 5 : x - width - 5;
  menu.style.left = Math.max(5, Math.min(innerWidth - width - 5, preferred)) + 'px';
  menu.style.top = Math.max(5, Math.min(innerHeight - height - 5, y - 6)) + 'px';
}

function drawMenu() {
  const current = levels.at(-1);
  menu.toggleAttribute('data-compact', current.entries.length >= 9);
  const list = [];
  if (levels.length > 1) {
    const back = document.createElement('button');
    back.type = 'button';
    back.dataset.back = '';
    back.setAttribute('role', 'menuitem');
    back.append(document.createElement('span'));
    back.firstChild.textContent = current.label;
    back.addEventListener('click', backMenu);
    list.push(back);
  }
  for (const entry of current.entries) {
    if (entry.type === 'separator') {
      const sep = document.createElement('hr');
      sep.setAttribute('role', 'separator');
      list.push(sep);
      continue;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = entry.enabled === false;
    button.append(document.createElement('span'));
    button.firstChild.textContent = entry.label;
    button.setAttribute('role', entry.type === 'checkbox' || entry.type === 'radio' ? 'menuitem' + entry.type : 'menuitem');
    if (typeof entry.checked === 'boolean') button.setAttribute('aria-checked', String(entry.checked));
    if (entry.submenu) {
      button.dataset.branch = '';
      button.setAttribute('aria-haspopup', 'menu');
    }
    button.addEventListener('click', () => {
      if (entry.submenu) {
        levels.push({ label: entry.label, entries: entry.submenu });
        drawMenu();
      } else {
        companion.pickMenu(entry.action);
        closeMenu(false);
      }
    });
    list.push(button);
  }
  menu.replaceChildren(...list);
  menu.scrollTop = 0;
  fitMenu();
}

function backMenu() {
  if (levels.length < 2) {
    closeMenu();
    return;
  }
  levels.pop();
  drawMenu();
}

function openMenu(data) {
  menuOrigin = data.origin;
  levels.splice(0, levels.length, { entries: data.entries });
  document.documentElement.setAttribute('data-context-menu', '');
  menu.hidden = false;
  drawMenu();
}

menu.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' || event.key === 'ArrowLeft') {
    event.preventDefault();
    backMenu();
  } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
    const items = [...menu.querySelectorAll('button:enabled')];
    if (!items.length) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next].focus({ preventScroll: true });
  }
});
window.addEventListener('resize', fitMenu);

function endLayout(config) {
  stage.endLayout(config);
  editor.hidden = true;
  document.documentElement.removeAttribute('data-layout-editing');
}

saveLayout.addEventListener('click', async () => {
  saveLayout.disabled = cancelLayout.disabled = true;
  try {
    endLayout(await companion.saveLayout(stage.getLayout()));
  } catch (error) {
    console.error(error);
    layoutStatus.textContent = '布局保存失败，请重试';
  } finally {
    saveLayout.disabled = cancelLayout.disabled = false;
  }
});

cancelLayout.addEventListener('click', () => {
  companion.cancelLayout();
  endLayout();
});

companion.onEditLayout(() => {
  closeMenu(false);
  if (!stage.beginLayout()) { companion.cancelLayout(); return; }
  layoutStatus.textContent = '';
  editor.hidden = false;
  document.documentElement.setAttribute('data-layout-editing', '');
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !editor.hidden && !cancelLayout.disabled) cancelLayout.click();
});

let dragPointer = null;

function setDragPointer(id) {
  if (dragPointer === id) return;
  dragPointer = id;
  document.documentElement.toggleAttribute('data-pointer-drag', id !== null);
  companion.overlayDrag(id !== null);
}

companion.onOverlayPointer(({ id, x, y }) => {
  // 弹窗/菜单/审批卡片探头避让期间彻底让出点击，避免拦截 Alma 下拉菜单或交互按钮
  if (stage.isPeeking() && menu.hidden && editor.hidden) {
    companion.overlayHit(id, false);
    return;
  }
  const hit = document.elementFromPoint(x, y)?.closest(actorSelector + ', #layout-editor');
  if (hit && menu.hidden && editor.hidden) {
    const now = Date.now();
    if (now - lastHoverWakeAt >= 400) {
      lastHoverWakeAt = now;
      stage.notify('activity');
    }
  }
  companion.overlayHit(id, Boolean(hit));
});

window.addEventListener('pointerdown', (event) => {
  if (!menu.hidden) {
    const button = event.target.closest('#companion-menu button');
    if (!button && (event.button !== 2 || !event.target.closest(actorSelector))) {
      closeMenu();
      event.preventDefault();
      event.stopPropagation();
    }
    return;
  }
  if (event.button === 0 && event.target.closest(actorSelector)) {
    setDragPointer(event.pointerId);
  }
}, true);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  window.addEventListener(type, (event) => {
    if (event.pointerId !== dragPointer) return;
    setDragPointer(null);
  }, true);
}
window.addEventListener('pointermove', (event) => {
  // 鼠标一旦移出宠物命中区且未在拖拽/开菜单，立即释放点击穿透（<1ms 恢复操作 Alma 附件与输入框）
  if (dragPointer !== null || !menu.hidden || !editor.hidden) return;
  if (!event.target?.closest?.(actorSelector + ', #layout-editor')) {
    companion.overlayHit(-1, false);
  }
}, { passive: true });
document.addEventListener('pointerleave', () => {
  if (dragPointer === null && menu.hidden && editor.hidden) companion.overlayHit(-1, false);
});
document.addEventListener('visibilitychange', () => setDragPointer(null));

companion.onMenuOpen(openMenu);
companion.onMenuClose(() => closeMenu(false));
companion.onConfig((config) => { stage.update(config); if (cycleTimer) reportCycle(); });
companion.onObstacle((obstacle) => stage.setObstacle(obstacle));
companion.onArrange((command) => stage.arrange(command));
companion.onPreviewEffect((id) => stage.preview(id));
companion.onCharacterAction(({ id, action }) => stage.characterAction(id, action));
companion.onHostState((state) => {
  stage.setHostState(state);
  document.documentElement.setAttribute('data-pc-peek', state?.yieldMode === 'peek' ? '1' : '0');
});
companion.onHostNotify(({ event, payload }) => stage.notify(event, payload));
companion.onHostTyping((text) => stage.onUserType(text));
companion.onStageZoom((zoom) => {
  const safe = Number.isFinite(zoom) && zoom > 0.2 ? zoom : 1;
  stageZoomFactor = safe;
  document.documentElement.style.setProperty('--pc-inv-zoom', (1 / safe).toFixed(4));
  setStageFloor({ floorOffset: floorDip, stageHeight: floorStageHeightDip, animate: false });
  stage.refreshLayout();
  fitMenu();
});
companion.onStageFloor((payload) => setStageFloor(payload));

let cycleTimer;
function reportCycle() { companion.reportCycle(stage.cycleStatus()); }
companion.onSettingsWatch((watch) => {
  clearInterval(cycleTimer);
  cycleTimer = undefined;
  if (watch) { reportCycle(); cycleTimer = setInterval(reportCycle, 500); }
});
companion.onTeamAction((action) => { stage.teamAction(action); if (cycleTimer) reportCycle(); });
companion.getConfig().then((config) => stage.update(config)).catch(console.error);

window.addEventListener('contextmenu', (event) => {
  const hit = event.target.closest(actorSelector);
  if (!hit) return;
  event.preventDefault();
  event.stopPropagation();
  if (editor.hidden) companion.openMenu(hit.dataset.mascotId || hit.dataset.miniCrab || null, event.clientX, event.clientY, stage.interactionState());
}, true);
