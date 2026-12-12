// SPDX-License-Identifier: GPL-3.0-only
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
companion.moveMotionPreference(reducedMotionQuery.matches);
reducedMotionQuery.addEventListener('change', (event) => companion.moveMotionPreference(event.matches));

const stage = createStage(document.querySelector('#stage'));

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
  // 弹窗/审批卡片探头避让期间彻底让出点击，避免拦截 OpenCode 下拉菜单或审批按钮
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