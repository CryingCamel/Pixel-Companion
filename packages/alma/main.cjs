// SPDX-License-Identifier: GPL-3.0-only
const { app, BrowserWindow, ipcMain, Menu, nativeTheme, net, protocol, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  clientTheme, clientFrame, foregroundClientRect, findClientWindow,
  isClientWindowOpen, isClientVisible, isClientMinimized,
  keepAboveClient, keepOffTaskbar, isLayerVisible, clipImageFromWindow,
  watchClientWindow, watchMenuMouseDown,
} = require('./windows.cjs');
const { trackComposer } = require('./composer.cjs');
const { createAlmaBridge } = require('./alma-bridge.cjs');
const { companionBounds, localObstacle, startDrop, dropFrame, sameRect, projectComposer } = require('./layout.cjs');
const rigFile = fs.existsSync(path.join(__dirname, 'vendor', 'dual-mascot-rig.js'))
  ? path.join(__dirname, 'vendor', 'dual-mascot-rig.js')
  : path.resolve(__dirname, '..', '..', 'shared', 'dual-mascot-rig.js');
const { encodeMascotSpec, parseMascotSpec } = require(rigFile);

const overlayUrl = 'alma-pixel-companion://app/overlay.html';
const settingsUrl = 'alma-pixel-companion://app/settings.html';
const pages = new Set([
  '/overlay.html', '/stage.css', '/stage.js', '/overlay.js',
  '/theme.css', '/theme.js', '/settings.html', '/settings.css', '/settings.js',
]);
const { normalizeBehavior, timings, weights, symbolWeights, presets } = require('./behavior.cjs');

const miniIds = ['cowboy', 'shades', 'wizard'];
const actorIds = ['clawd', 'cat', 'dragon', 'whale', ...miniIds];
const appearanceChoices = { original: '原版像素', soft: '柔光' };
const poseChoices = { auto: '自动', idle: '站立', sleep: '睡脸', peek: '探头', happy: '笑脸', wow: '惊讶', flat: '趴平' };
const miniPoseChoices = { auto: '自动', idle: '站立', walkB: '迈步', trick: '招手' };
const symbolChoices = { original: '角色原有特效', random: '随机', heart: '爱心', spark: '星芒', note: '音符' };
const rainbowChoices = { random: '随机', on: '始终开启', off: '关闭' };
const habitatChoices = { auto: '自动', cactus: '仙人掌', lamp: '小台灯', hourglass: '沙漏' };
const motionModes = { auto: '随机动作', still: '安静待着' };
const miniMotions = { ...motionModes, walk: '散步', wave: '原地招手' };
const motionGroups = [
  { label: '散步与表情', choices: { walk: '散步', wave: '招手', stretch: '伸懒腰', yawn: '打哈欠', spinHop: '旋转跳', jiggle: '摇晃', tilt: '歪头', salute: '敬礼', pet: '高兴', worry: '担心', sulk: '生闷气', angry: '生气' } },
  { label: '道具与日常', choices: { write: '写字', polish: '擦杯子', eat: '吃饭', eatFish: '吃小鱼', nightSip: '慢慢喝咖啡', letter: '拆信', plant: '浇花', butterfly: '追蝴蝶', readAlong: '读书', feedDonut: '吃甜甜圈', feedCoffee: '喝热咖啡' } },
  { label: '演出与彩蛋', choices: { chatGreet: '打招呼', catRub: '贴贴', lookNod: '点头', cheerSticks: '挥荧光棒', rickroll: '麦克风演出', onFire: '火焰', siren: '警报灯' } },
  { label: '主题小剧场', choices: { slashPlan: '看蓝图', slashGoal: '燃起斗志', slashBoost: '冰晶与护目镜', slashTeam: '挥旗', slashBrowser: '冲浪', slashCompact: '压缩云朵', slashSchedule: '翻沙漏', slashGrill: '聚光灯', slashLearnBook: '打开书本', slashLearnBulb: '点亮灯泡' } },
];
const signatureMotions = {
  clawd: { carry: '张钳托举', balance: '张钳保持平衡' },
  cat: { groom: '理毛', chaseDot: '追光点', catStretch: '猫咪伸展', yawnStretch: '打哈欠伸懒腰' },
  dragon: { dragonFlame: '白龙喷火' },
  whale: { whaleSpout: '蓝鲸喷水' },
};
const sharedMotions = Object.assign({}, ...motionGroups.map(({ choices }) => choices));
const actorDefaults = { appearance: 'original', effect: true, pose: 'auto', idle: 'auto', symbol: 'random' };
const defaults = {
  mascot: 'quad-minis', minis: miniIds, pot: null, habitat: 'hourglass', rainbow: 'random',
  behavior: normalizeBehavior(), presentation: {}, positions: {}, stacks: {},
};

const SLASH_CMD_RE = /^\/([a-z][a-z0-9-]*)(?:\s|$)/i;
const STOP_BTN_RE = /^(?:停止生成|停止|中断|取消生成|stop(?:\s+generating)?|cancel|abort)$/i;

function allowed(choices, value, fallback) {
  return typeof value === 'string' && Object.hasOwn(choices, value) ? value : fallback;
}

function parseCampAndTier({ providerID = '', modelID = '', modelName = '', variant = '', fallbackCamp = 'claude' }) {
  const idText = `${providerID} ${modelID}`.toLowerCase();
  const fullText = `${idText} ${modelName}`.toLowerCase();
  let camp = '';
  if (/\bclaude\b|\banthropic\b|\bsonnet\b|\bopus\b|\bhaiku\b/.test(idText)) camp = 'claude';
  else if (/\bdeepseek\b/.test(idText)) camp = 'deepseek';
  else if (/\bgemini\b|\bgoogle\b|\bgemma\b/.test(idText)) camp = 'gemini';
  else if (/\bgpt\b|\bopenai\b|\bo1\b|\bo3\b|\bo4\b|\bcodex\b|\bqwen\b|\bkimi\b|\bmoonshot\b|\bxai\b|\bgrok\b/.test(idText)) camp = 'gpt';

  if (!camp) {
    if (/\bclaude\b|\banthropic\b|\bsonnet\b|\bopus\b|\bhaiku\b/.test(fullText)) camp = 'claude';
    else if (/\bdeepseek\b/.test(fullText)) camp = 'deepseek';
    else if (/\bgemini\b|\bgoogle\b|\bgemma\b/.test(fullText)) camp = 'gemini';
    else if (/\bgpt\b|\bopenai\b|\bo1\b|\bo3\b|\bo4\b|\bcodex\b|\bqwen\b|\bkimi\b|\bmoonshot\b|\bxai\b|\bgrok\b/.test(fullText)) camp = 'gpt';
  }
  if (!camp) camp = fallbackCamp || 'claude';

  const vText = `${variant} ${modelName}`.toLowerCase();
  let tier = 'medium';
  if (/\bxhigh\b|\bextra[\s-]?high\b|超高|极高|超深/.test(vText)) tier = 'xhigh';
  else if (/\bhigh\b|\bmax\b|\bthinking\b|深度思考|高思考/.test(vText)) tier = 'high';
  else if (/\blow\b|\blite\b|\bminimal\b|低思考|极低|最低/.test(vText)) tier = 'low';
  else if (/\bmedium\b|\bmed\b|中思考|中等/.test(vText)) tier = 'medium';

  const sig = `${camp}:${tier}:${providerID}/${modelID || modelName}`.toLowerCase();
  return { camp, tier, sig };
}

const managed = process.argv.includes('--managed');
const hostArgument = process.argv.find((arg) => /^--host-window=\d+$/.test(arg));
const hostWindow = hostArgument && BigInt(hostArgument.split('=')[1]);

app.setName('Alma Pixel Companion');
protocol.registerSchemesAsPrivileged([
  { scheme: 'alma-pixel-companion', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let overlay;
let config;
let configFile;
let settingsWindow;
let currentTheme;
let nextThemeSample = 0;
let lastHostTheme = null;
let quitting = false;
let timer;
let pointerTimer;
let capturing = false;
let pointerHit = false;
let ignoringMouse = null;
let nextPointerQuery = 0;
let pendingPointer = null;
let lastPolledX = NaN;
let lastPolledY = NaN;
let activeMenu = null;
let stopMenuMouse = null;
let editingLayout = false;
let lastObstacle = null;
let previewImage = null;
let imageClip = null;
let reducedMotion = false;
let drop = null;
let dropTimer;
let clientSession = null;
let nextHostSearch = 0;
let stopClientWatch;
let lastFrame = null;
let lastPlacement = null;
let lastAppliedBounds = null;
let lastStageFloor = null;
let widthLimit = Infinity;
let followingWindow = false;
let hostInForeground = false;
let currentZoom = 1;
const waitingUntil = Date.now() + 30000;

// ── 实时聊天框 & Alma 本地服务联动状态 ────────────────────────────────────────
let latestTelemetry = null;
let activeThreadKey = null;
let lastCamp = 'claude';
let lastModelSig = '';
let lastTier = '';
let lastOrchestrator = null;
let lastHostStateJson = '';
let lastUiaRunning = false;
let uiaRunStartedAt = 0;
let prevPromptKey = null;
let prevPromptLen = -1;
let prevPromptTail = '';
let lastTypingSentAt = 0;
let draftCache = { key: null, head: '', at: 0 };
let lastSendNotifiedAt = 0;

function sendHostNotify(event, payload = {}) {
  send('host-notify', { event, payload });
}

function dispatchSlashOrSend(rawText) {
  const now = Date.now();
  if (now - lastSendNotifiedAt < 900) return;
  lastSendNotifiedAt = now;
  const clean = String(rawText || '').trim();
  const match = SLASH_CMD_RE.exec(clean);
  if (match) {
    sendHostNotify('slash-cmd', { cmd: match[1].toLowerCase() });
  } else {
    sendHostNotify('send', {});
  }
}

const bridge = createAlmaBridge({
  onStateChange: () => syncHostState(),
  onNotify: (event, payload) => {
    if (event === 'inbox-send') {
      const text = payload?.text || (Date.now() - draftCache.at < 4000 ? draftCache.head : '');
      dispatchSlashOrSend(text);
      return;
    }
    sendHostNotify(event, payload);
  },
  onModelHint: (_info, fromEvent) => syncHostState(fromEvent),
  onThemeHint: () => syncTheme(true),
});

const composer = trackComposer(placeOverlay, {
  onTelemetry: handleTelemetry,
});

function handleTelemetry(t) {
  latestTelemetry = t;
  const now = Date.now();

  if (t.threadTitle !== activeThreadKey) {
    activeThreadKey = t.threadTitle;
    bridge.setActiveThreadTitle(t.threadTitle);
  }

  // 打字检测（基于同会话下 promptLen / promptTail 变化）
  const key = t.threadTitle || '__default__';
  if (t.promptLen >= 0) {
    const sameThread = prevPromptKey === key;
    if (sameThread && prevPromptLen >= 0) {
      if (t.promptLen > 0 && (t.promptLen !== prevPromptLen || t.promptTail !== prevPromptTail)) {
        draftCache = { key, head: t.promptHead, at: now };
        if (now - lastTypingSentAt >= 90) {
          lastTypingSentAt = now;
          send('host-typing', t.promptTail || t.promptHead || '');
        }
      } else if (prevPromptLen > 0 && t.promptLen === 0) {
        if (STOP_BTN_RE.test(String(t.submitName || '').trim())) {
          dispatchSlashOrSend(draftCache.key === key ? draftCache.head : '');
        }
      }
    } else if (t.promptLen > 0) {
      draftCache = { key, head: t.promptHead, at: now };
    }
    prevPromptKey = key;
    prevPromptLen = t.promptLen;
    prevPromptTail = t.promptTail;
  }

  // 当 WebSocket 未连上时，通过 UIA 停止/发送按钮兜底运行状态与完成庆典
  const uiaRunning = STOP_BTN_RE.test(String(t.submitName || '').trim());
  if (!bridge.isConnected()) {
    if (uiaRunning && !lastUiaRunning) {
      uiaRunStartedAt = now;
      if (draftCache.key === key && now - draftCache.at < 4000) {
        dispatchSlashOrSend(draftCache.head);
      }
    } else if (!uiaRunning && lastUiaRunning) {
      const elapsed = uiaRunStartedAt > 0 ? now - uiaRunStartedAt : 0;
      uiaRunStartedAt = 0;
      if (elapsed >= 15000) sendHostNotify('aura-complete', { durationMs: elapsed });
      else if (elapsed >= 600) sendHostNotify('complete', { durationMs: elapsed });
    }
  }
  lastUiaRunning = uiaRunning;

  syncHostState(true);
}

function syncHostState(allowTransitionNotify = false) {
  const serverModel = bridge.getModel();
  const uiaModelName = latestTelemetry?.modelName || '';
  const uiaVariant = latestTelemetry?.variant || '';

  const hasModelInput = Boolean(serverModel?.providerID || serverModel?.modelID || uiaModelName);
  let curTier = lastTier || 'medium';
  let modelShifted = false;
  if (hasModelInput) {
    const parsed = parseCampAndTier({
      providerID: serverModel?.providerID || '',
      modelID: serverModel?.modelID || '',
      modelName: uiaModelName,
      variant: serverModel?.variant || uiaVariant,
      fallbackCamp: lastCamp,
    });
    curTier = parsed.tier;
    if (!lastModelSig) {
      lastModelSig = parsed.sig;
      lastCamp = parsed.camp;
    } else if (parsed.sig !== lastModelSig) {
      lastModelSig = parsed.sig;
      lastCamp = parsed.camp;
      modelShifted = true;
    }
  }

  const isOrch = bridge.isOrchestrating();
  const streamTier = (curTier === 'high' || curTier === 'xhigh' || isOrch) ? 3 : 2;
  const uiaRunning = STOP_BTN_RE.test(String(latestTelemetry?.submitName || '').trim());
  // 仅当明确匹配到当前可见会话 ID 时才叠加服务端 running 状态，避免后台会话串到空白新对话
  const streaming = (bridge.isConnected() && bridge.hasResolvedThread())
    ? (bridge.isRunning() || uiaRunning)
    : uiaRunning;
  const hasError = bridge.hasResolvedThread() ? bridge.hasError() : false;
  const shouldPeek = Boolean(latestTelemetry?.yieldMenu);

  const nextState = {
    camp: lastCamp,
    streaming,
    streamTier,
    hasError,
    yieldMode: shouldPeek ? 'peek' : 'none',
    orchestrator: isOrch,
    reducedMotion,
  };

  const json = JSON.stringify(nextState);
  if (json !== lastHostStateJson) {
    lastHostStateJson = json;
    send('host-state', nextState);
  }

  if (allowTransitionNotify) {
    if (modelShifted) sendHostNotify('model-shift', {});
    if (lastOrchestrator !== null && lastOrchestrator !== isOrch) {
      sendHostNotify('orchestrator', { on: isOrch });
    }
    if (lastTier && lastTier !== curTier && (curTier === 'high' || curTier === 'xhigh')) {
      sendHostNotify('effort-tier', { tier: curTier });
    }
  }
  lastOrchestrator = isOrch;
  if (hasModelInput) lastTier = curTier;
}

function normalizeConfig(input) {
  const roster = parseMascotSpec(input?.mascot) ?? parseMascotSpec(defaults.mascot);
  const minis = roster.minis ? miniIds.filter((id) => !Array.isArray(input?.minis) || input.minis.includes(id)) : [];
  const mascot = encodeMascotSpec({ ...roster, minis: minis.length > 0 });
  const presentation = {};
  for (const id of actorIds) {
    const value = input?.presentation?.[id];
    if (!value) continue;
    const mini = miniIds.includes(id);
    presentation[id] = {
      appearance: allowed(appearanceChoices, value.appearance, actorDefaults.appearance),
      effect: value.effect !== false,
      pose: allowed(mini ? miniPoseChoices : poseChoices, value.pose, actorDefaults.pose),
      idle: allowed(mini ? miniMotions : { ...motionModes, ...signatureMotions[id], ...sharedMotions }, value.idle, actorDefaults.idle),
      symbol: allowed(symbolChoices, value.symbol, actorDefaults.symbol),
    };
  }
  let pot = null;
  if (Number.isInteger(input?.pot?.bottom)) {
    const bottom = Math.max(0, Math.min(1000, input.pot.bottom));
    if (Number.isFinite(input.pot.x)) pot = { x: Math.max(0, Math.min(1, input.pot.x)), bottom };
    else if (Number.isInteger(input.pot.right)) pot = { right: Math.max(0, Math.min(2000, input.pot.right)), bottom };
  }
  const positions = {};
  for (const id of actorIds) {
    const value = input?.positions?.[id];
    if (Number.isFinite(value)) positions[id] = Math.max(0, Math.min(1, value));
  }
  const stacks = {};
  for (const id of actorIds) {
    const holder = input?.stacks?.[id];
    if (!actorIds.includes(holder) || Object.values(stacks).includes(holder)) continue;
    let ancestor = holder;
    while (ancestor && ancestor !== id) ancestor = stacks[ancestor];
    if (ancestor !== id) stacks[id] = holder;
  }
  return {
    mascot: mascot === 'off' ? defaults.mascot : mascot,
    minis: mascot === 'off' ? miniIds : minis,
    pot,
    habitat: allowed(habitatChoices, input?.habitat, defaults.habitat),
    rainbow: ['on', 'off', 'random'].includes(input?.rainbow) ? input.rainbow : defaults.rainbow,
    behavior: normalizeBehavior(input?.behavior),
    presentation,
    positions,
    stacks,
  };
}

function writeConfig(value) {
  const temporary = configFile + '.tmp';
  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(temporary, configFile);
}

function seedDefaultConfig() {
  if (fs.existsSync(configFile)) return;
  const localCfg = path.join(__dirname, 'config.default.json');
  const sharedCfg = path.resolve(__dirname, '..', '..', 'shared', 'config.default.json');
  const bundled = fs.existsSync(localCfg) ? localCfg : sharedCfg;
  try {
    if (!fs.existsSync(bundled)) return;
    fs.mkdirSync(path.dirname(configFile), { recursive: true });
    fs.copyFileSync(bundled, configFile);
  } catch {}
}

function readConfig() {
  let stored;
  try {
    stored = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) return normalizeConfig();
    if (error.code !== 'ENOENT') throw error;
  }
  const next = normalizeConfig(stored);
  if (!stored?.behavior) writeConfig({ ...(stored ?? next), behavior: next.behavior });
  return next;
}

function setConfig(patch) {
  const next = normalizeConfig({ ...config, ...patch });
  writeConfig(next);
  config = next;
  send('config', config);
  return config;
}

function send(channel, value) {
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send(channel, value);
}

function syncMouseInput() {
  const ignore = !hostInForeground || !(pointerHit || capturing || activeMenu);
  if (ignore !== ignoringMouse) {
    overlay.setIgnoreMouseEvents(ignore);
    ignoringMouse = ignore;
  }
  syncPointerPolling();
}

function localPointer() {
  const point = screen.getCursorScreenPoint();
  const bounds = overlay.getContentBounds();
  const x = point.x - bounds.x;
  const y = point.y - bounds.y;
  if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) return null;
  return { x, y };
}

function syncPointerPolling() {
  const active = Boolean(hostInForeground && overlay && !overlay.isDestroyed() && overlay.isVisible() && !capturing && !activeMenu);
  if (active && !pointerTimer) {
    pointerTimer = setInterval(pollPointer, 20);
  } else if (!active && pointerTimer) {
    clearInterval(pointerTimer);
    pointerTimer = null;
    lastPolledX = lastPolledY = NaN;
  }
}

function pollPointer() {
  if (!overlay || overlay.isDestroyed()) return;
  const point = hostInForeground && overlay.isVisible() && !capturing && !activeMenu && localPointer();
  if (!point) {
    lastPolledX = lastPolledY = NaN;
    pendingPointer = null;
    pointerHit = false;
    syncMouseInput();
    return;
  }
  const now = performance.now();
  if (pendingPointer) {
    if (now - pendingPointer.sentAt < 120) return;
    pointerHit = false;
    syncMouseInput();
  }
  if (point.x === lastPolledX && point.y === lastPolledY) return;
  lastPolledX = point.x;
  lastPolledY = point.y;
  const id = ++nextPointerQuery;
  pendingPointer = { id, point, sentAt: now };
  const zoom = overlay.webContents.getZoomFactor();
  send('overlay-pointer', { id, x: point.x / zoom, y: point.y / zoom });
}

function syncTheme(force = false) {
  const now = performance.now();
  if (!force && now < nextThemeSample) return;
  nextThemeSample = now + 8000;
  const apiTheme = bridge.getTheme();
  if (apiTheme === 'dark' || apiTheme === 'light') {
    lastHostTheme = apiTheme;
  } else if (clientSession && (hostInForeground || lastHostTheme === null)) {
    lastHostTheme = clientTheme(clientSession, hostInForeground);
  }
  const theme = lastHostTheme ?? (nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
  if (currentTheme === theme && !force) return;
  currentTheme = theme;
  send('pc-theme', theme);
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.setBackgroundColor(theme === 'dark' ? '#1e2028' : '#fbfbfc');
    settingsWindow.webContents.send('pc-theme', theme);
  }
}

function openSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  const frame = clientSession && clientFrame(clientSession);
  const host = frame ? screen.screenToDipRect(null, frame) : overlay.getBounds();
  const area = screen.getDisplayMatching(host).workArea;
  const width = Math.min(540, area.width);
  const height = Math.min(664, area.height);
  const center = (origin, extent, size, low, room) => Math.max(low, Math.min(low + room - size, Math.round(origin + (extent - size) / 2)));
  const win = createWindow({
    title: '伙伴自定义设置', frame: false, width, height, skipTaskbar: false,
    x: center(host.x, host.width, width, area.x, area.width), y: center(host.y, host.height, height, area.y, area.height),
    minWidth: Math.min(380, width), minHeight: Math.min(300, height), maximizable: false, minimizable: false,
    backgroundColor: currentTheme === 'dark' ? '#1e2028' : '#fbfbfc',
  });
  settingsWindow = win;
  let mayClose = false;
  win.on('close', (event) => {
    if (quitting || mayClose || win.webContents.isDestroyed() || win.webContents.isCrashed()) return;
    event.preventDefault();
    win.webContents.send('settings-request-close');
  });
  win.once('closed', () => { settingsWindow = null; send('settings-watch', false); });
  win.webContents.once('did-fail-load', () => { mayClose = true; win.close(); });
  win.once('ready-to-show', () => { if (!win.isDestroyed()) win.show(); });
  win.loadURL(settingsUrl).catch(() => { if (!win.isDestroyed()) { mayClose = true; win.close(); } });
}

function createWindow(options) {
  const window = new BrowserWindow({
    show: false,
    skipTaskbar: true,
    ...options,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window;
}

function createOverlay() {
  overlay = createWindow({
    title: 'Alma 像素伙伴浮层', width: 540, height: 270, frame: false, transparent: true,
    resizable: false, focusable: false, hasShadow: false,
  });
  syncMouseInput();
  overlay.on('hide', () => {
    capturing = false;
    pointerHit = false;
    pendingPointer = null;
    closeCompanionMenu();
    syncMouseInput();
  });
  keepOffTaskbar(overlay.getNativeWindowHandle());
  return overlay.loadURL(overlayUrl);
}

const actorLabels = {
  clawd: 'Clawd螃蟹', cat: '小紫猫', dragon: 'GPT白龙', whale: 'DeepSeek蓝鲸',
  cowboy: '牛仔迷你蟹', shades: '墨镜迷你蟹', wizard: '巫师迷你蟹',
};
const mainKeys = { clawd: 'c', cat: 'k', dragon: 'd', whale: 'w' };

function openCompanionMenu(id, x, y, context) {
  if (editingLayout || !hostInForeground || !overlay?.isVisible()) return;
  syncTheme(true);
  const roster = parseMascotSpec(config.mascot);
  const checked = (actor) => mainKeys[actor] ? Boolean(roster[mainKeys[actor]]) : config.minis.includes(actor);
  const count = actorIds.filter(checked).length;
  const toggle = (actor, label) => ({
    label, type: 'checkbox', checked: checked(actor), enabled: count > 1 || !checked(actor),
    click: () => {
      const next = { ...parseMascotSpec(config.mascot) };
      const key = mainKeys[actor];
      const enabled = key ? !next[key] : !config.minis.includes(actor);
      const minis = miniIds.filter((mini) => mini === actor ? enabled : config.minis.includes(mini));
      if (key) next[key] = enabled;
      setConfig({ mascot: encodeMascotSpec({ ...next, minis: minis.length > 0 }), minis });
    },
  });
  const rosterMenu = {
    label: '登场伙伴',
    submenu: [
      ...actorIds.map((actor) => toggle(actor, actorLabels[actor])),
      { type: 'separator' },
      { label: '全员登场', click: () => setConfig({ mascot: 'quad-minis', minis: miniIds }) },
    ],
  };
  const radioRows = (choices, value, choose) => Object.entries(choices).map(([key, label]) => ({
    label, type: 'radio', checked: value === key, click: () => choose(key),
  }));
  const team = (label, command, enabled = true) => ({ label, enabled, click: () => send('team-action', command) });
  const interactions = [
    { label: '叠叠乐', enabled: count > 1, random: !context?.fullTower, click: () => arrange('stack') },
    { ...team('落地集合', 'unstack'), random: context?.tower === true },
    team('伙伴小剧场', 'theater'),
    team('彩虹彩蛋', 'rainbow', checked('cat') && config.rainbow !== 'off' && config.presentation.cat?.effect !== false),
    team('换位领队', 'campSwitch', Object.keys(mainKeys).filter(checked).length > 1),
    { ...team('一起打盹', 'doze'), random: context?.dozing !== true },
    { ...team('醒醒啦', 'wake'), random: context?.dozing === true },
  ];
  const chooseInteraction = () => {
    const usable = interactions.filter((item) => item.enabled !== false && item.random !== false);
    const chosen = usable[Math.floor(Math.random() * usable.length)];
    if (!chosen) return;
    chosen.click();
  };
  const teamMenu = {
    label: '伙伴互动',
    submenu: [
      { label: '随机互动', click: chooseInteraction },
      ...interactions.map(({ random, ...item }) => item),
      { label: '回到默认布局', click: () => arrange('home') },
    ],
  };
  const actions = [
    teamMenu,
    rosterMenu,
    { label: '编辑默认布局…', click: () => { editingLayout = true; send('edit-layout'); } },
    { label: '自定义设置…', click: openSettings },
  ];

  if (actorIds.includes(id)) {
    const current = config.presentation[id] ?? actorDefaults;
    const update = (patch) => setConfig({ presentation: { ...config.presentation, [id]: { ...current, ...patch } } });
    const mini = miniIds.includes(id);
    const actorAction = (label, action) => ({ label, click: () => send('character-action', { id, action }) });
    const chooseIdle = (idle) => {
      update({ idle });
      if (idle !== 'auto' && idle !== 'still') send('character-action', { id, action: idle });
    };
    actions.unshift(
      toggle(id, actorLabels[id] + '登场'),
      {
        label: '外观与造型',
        submenu: [
          ...radioRows(appearanceChoices, current.appearance, (appearance) => update({ appearance })),
          { type: 'separator' },
          { label: '待机造型', submenu: radioRows(mini ? miniPoseChoices : poseChoices, current.pose, (pose) => update({ pose })) },
        ],
      },
      {
        label: '动作',
        submenu: [
          actorAction('喂甜甜圈', 'donut'), actorAction('喝咖啡', 'coffee'), actorAction('抛起来', 'toss'),
          { type: 'separator' },
          {
            label: '待机动作',
            submenu: mini ? radioRows(miniMotions, current.idle, chooseIdle) : [
              ...radioRows(motionModes, current.idle, chooseIdle),
              { label: '专属动作', submenu: radioRows(signatureMotions[id], current.idle, chooseIdle) },
              ...motionGroups.map(({ label, choices }) => ({ label, submenu: radioRows(choices, current.idle, chooseIdle) })),
            ],
          },
        ],
      },
      { label: '角色特效', type: 'checkbox', checked: current.effect, click: () => update({ effect: !current.effect }) },
      ...(id === 'cat' ? [{
        label: '彩虹形态',
        submenu: radioRows(rainbowChoices, config.rainbow, (rainbow) => setConfig({ rainbow })),
      }] : []),
      {
        label: '特效样式',
        submenu: [
          ...radioRows(symbolChoices, current.symbol, (symbol) => {
            update({ symbol, effect: true });
            if (current.effect) send('preview-effect', id);
          }),
          { label: '预览特效', enabled: current.effect, click: () => send('preview-effect', id) },
        ],
      },
      { type: 'separator' },
    );
  } else {
    actions.unshift({ label: '摆件造型', submenu: radioRows(habitatChoices, config.habitat, (habitat) => setConfig({ habitat })) });
  }
  const handlers = [];
  const describe = (items) => items.map(({ click, submenu, ...entry }) => ({
    ...entry,
    ...(click && entry.enabled !== false ? { action: handlers.push(click) - 1 } : {}),
    ...(submenu ? { submenu: describe(submenu) } : {}),
  }));
  activeMenu = handlers;
  if (!stopMenuMouse) stopMenuMouse = watchMenuMouseDown(overlay, () => {
    if (!activeMenu) return;
    const pointer = screen.getCursorScreenPoint();
    const bounds = overlay.getBounds();
    if (pointer.x >= bounds.x && pointer.x < bounds.x + bounds.width
      && pointer.y >= bounds.y && pointer.y < bounds.y + bounds.height) return;
    const menu = activeMenu;
    setImmediate(() => { if (activeMenu === menu) closeCompanionMenu(); });
  });
  stopDrop();
  syncMouseInput();
  send('menu-open', { entries: describe(actions), origin: { x, y } });
}

function closeCompanionMenu() {
  if (!activeMenu) return;
  activeMenu = null;
  stopMenuMouse?.();
  stopMenuMouse = null;
  send('menu-close');
  pollPointer();
}

function arrange(command) {
  send('arrange', command);
}

function stopDrop() {
  clearInterval(dropTimer);
  dropTimer = undefined;
  drop = null;
}

function hideOverlay() {
  stopDrop();
  lastAppliedBounds = null;
  lastStageFloor = null;
  if (overlay.isVisible()) overlay.hide();
  syncPointerPolling();
}

function updateImageClip(layer = overlay.getNativeWindowHandle()) {
  imageClip = clipImageFromWindow(layer, previewImage, imageClip);
}

function syncNarrowZoom(stageWidthDip) {
  if (!overlay || overlay.isDestroyed()) return;
  const raw = stageWidthDip >= 600 ? 1 : Math.max(0.76, stageWidthDip / 600);
  const nextZoom = Math.round(raw * 50) / 50;
  if (Math.abs(nextZoom - currentZoom) < 0.001) return;
  currentZoom = nextZoom;
  overlay.webContents.setZoomFactor(currentZoom);
  send('stage-zoom', currentZoom);
}

function boundsWithinTolerance(a, b, tol = 2) {
  return Boolean(a && b
    && Math.abs(a.x - b.x) <= tol
    && Math.abs(a.y - b.y) <= tol
    && Math.abs(a.width - b.width) <= tol
    && Math.abs(a.height - b.height) <= tol);
}

function positionOverlay(next, animate = true) {
  stopDrop();
  const winRect = { x: next.x, y: next.y, width: next.width, height: next.height };
  const previous = overlay.getBounds();
  const windowMoved = !sameRect(winRect, lastAppliedBounds) || !boundsWithinTolerance(previous, winRect, 2);
  if (windowMoved) {
    if (Object.keys(winRect).some((key) => previous[key] !== winRect[key])) {
      overlay.setBounds(winRect);
    }
    lastAppliedBounds = { ...winRect };
  }
  const floorState = {
    floorOffset: next.floorOffset,
    stageHeight: next.stageHeight,
    // 窗口本身没移动（例如增删附件/多行输入）且当前可见时，在渲染层跑 60/120fps GPU 弹簧升降回弹
    animate: Boolean(animate && !windowMoved && overlay.isVisible() && !reducedMotion),
  };
  if (!lastStageFloor
    || lastStageFloor.floorOffset !== floorState.floorOffset
    || lastStageFloor.stageHeight !== floorState.stageHeight) {
    lastStageFloor = { floorOffset: floorState.floorOffset, stageHeight: floorState.stageHeight };
    send('stage-floor', floorState);
  }
}

function attachClient(client) {
  if (!client || client.handle === clientSession?.handle) return;
  stopClientWatch?.();
  clientSession = client;
  lastHostTheme = null;
  nextThemeSample = 0;
  lastFrame = lastPlacement = lastAppliedBounds = lastStageFloor = null;
  widthLimit = Infinity;
  followingWindow = false;
  stopClientWatch = watchClientWindow(client, placeOverlay);
  syncTheme(true);
}

function readPlacement(frame, sample) {
  if (!sameRect(frame, lastFrame)) {
    lastFrame = frame;
    followingWindow = true;
  }
  const animate = !followingWindow;
  const projected = lastPlacement && projectComposer(lastPlacement, frame, widthLimit);
  const stale = followingWindow && sample && projected && !sameRect(projected.anchor, lastPlacement.anchor)
    && sameRect(sample.anchor, lastPlacement.anchor);
  if (sample && sameRect(sample.frame, frame) && !stale) {
    lastPlacement = sample;
    const left = sample.anchor.x - frame.x;
    const right = frame.width - left - sample.anchor.width;
    if (Math.min(left, right) > 32) widthLimit = sample.anchor.width;
    followingWindow = false;
    return { bounds: sample, animate };
  }
  return { bounds: projected, animate: false };
}

function placeOverlay() {
  if (!overlay || overlay.isDestroyed()) return;
  if (clientSession && !isClientWindowOpen(clientSession)) {
    if (!managed) {
      app.quit();
      return;
    }
    // 托管模式下窗口句柄销毁时先重置会话，等待重新附着或由 FollowAlma 回收
    stopClientWatch?.();
    stopClientWatch = null;
    clientSession = null;
    hideOverlay();
  }

  const foreground = foregroundClientRect();
  if (activeMenu && foreground?.handle !== clientSession?.handle) closeCompanionMenu();
  if (foreground) attachClient(foreground);
  if (!clientSession && Date.now() >= nextHostSearch) {
    nextHostSearch = Date.now() + 1000;
    attachClient(findClientWindow(hostWindow || null));
  }
  if (!clientSession && !managed && Date.now() > waitingUntil) app.quit();
  if (hostInForeground !== Boolean(foreground)) {
    hostInForeground = Boolean(foreground);
    if (!hostInForeground) {
      capturing = false;
      pointerHit = false;
      pendingPointer = null;
    }
    syncMouseInput();
    syncPointerPolling();
  }
  if (activeMenu || editingLayout || settingsWindow) syncTheme();
  if (!clientSession || !isClientVisible(clientSession)) {
    composer.read(null);
    followingWindow = true;
    stopDrop();
    if (!clientSession || !isClientMinimized(clientSession)) hideOverlay();
    return;
  }
  const frame = clientFrame(clientSession);
  if (!frame?.width || !frame.height) return;
  const sample = composer.read(clientSession.handle, frame, {
    foreground: hostInForeground,
    burst: followingWindow || Boolean(drop),
  });
  if (!composer.hasVisibleInput(clientSession.handle)) {
    hideOverlay();
    return;
  }
  previewImage = composer.imageBounds(clientSession.handle);
  const layer = overlay.getNativeWindowHandle();
  if (activeMenu) {
    updateImageClip(layer);
    return;
  }
  const { bounds, animate } = readPlacement(frame, sample);
  if (!bounds) {
    hideOverlay();
    return;
  }
  if (capturing && overlay.isVisible()) {
    updateImageClip(layer);
    keepAboveClient(layer, clientSession);
    return;
  }

  const anchor = screen.screenToDipRect(null, bounds.anchor);
  const blocked = bounds.blocked && screen.screenToDipRect(null, bounds.blocked);
  const work = screen.getDisplayMatching(anchor).workArea;
  const next = companionBounds(anchor, work);
  if (!next) {
    hideOverlay();
    return;
  }
  syncNarrowZoom(next.width);
  positionOverlay(next, animate);
  updateImageClip(layer);
  const rawObstacle = localObstacle(next.stageRect, blocked);
  const obstacle = rawObstacle && currentZoom !== 1
    ? {
        x: rawObstacle.x / currentZoom,
        y: rawObstacle.y / currentZoom,
        width: rawObstacle.width / currentZoom,
        height: rawObstacle.height / currentZoom,
      }
    : rawObstacle;
  const signature = JSON.stringify(obstacle);
  if (signature !== lastObstacle) {
    lastObstacle = signature;
    send('composer-obstacle', obstacle);
  }
  keepAboveClient(layer, clientSession);
  if (!isLayerVisible(layer)) {
    overlay.showInactive();
    keepAboveClient(layer, clientSession);
    if (lastStageFloor) send('stage-floor', { ...lastStageFloor, animate: false });
    lastHostStateJson = '';
    syncHostState(false);
  }
  syncPointerPolling();
}

function schedulePlaceOverlay() {
  if (quitting) return;
  clearTimeout(timer);
  const delay = (!clientSession || followingWindow || drop) ? 24 : hostInForeground ? 50 : 800;
  timer = setTimeout(() => {
    placeOverlay();
    schedulePlaceOverlay();
  }, delay);
}

function isSender(event) {
  return overlay && !overlay.isDestroyed() && event.sender === overlay.webContents
    && event.senderFrame === overlay.webContents.mainFrame && event.senderFrame.url === overlayUrl;
}

function settingsSender(event) {
  return settingsWindow && !settingsWindow.isDestroyed() && event.sender === settingsWindow.webContents
    && event.senderFrame === settingsWindow.webContents.mainFrame && event.senderFrame.url === settingsUrl;
}

function installIpc() {
  ipcMain.handle('get-theme', (event) => {
    if (!isSender(event) && !settingsSender(event)) throw new Error('Unknown window');
    syncTheme();
    return currentTheme;
  });
  ipcMain.handle('get-settings', (event) => {
    if (!settingsSender(event)) throw new Error('Unknown window');
    send('settings-watch', true);
    return { behavior: config.behavior, timings, weights, symbolWeights, presets };
  });
  ipcMain.handle('save-behavior', (event, value) => {
    if (!settingsSender(event)) throw new Error('Unknown window');
    return setConfig({ behavior: normalizeBehavior(value) }).behavior;
  });
  ipcMain.on('settings-toggle', (event) => { if (settingsSender(event)) send('team-action', 'togglePhase'); });
  ipcMain.on('settings-close', (event) => { if (settingsSender(event)) settingsWindow.destroy(); });
  ipcMain.on('cycle-status', (event, cycle) => {
    if (isSender(event) && settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.webContents.send('cycle-status', cycle);
  });
  ipcMain.handle('get-config', (event) => {
    if (isSender(event)) {
      setImmediate(() => {
        send('stage-zoom', currentZoom);
        if (lastStageFloor) send('stage-floor', { ...lastStageFloor, animate: false });
        lastHostStateJson = '';
        syncHostState(false);
      });
      return config;
    }
    throw new Error('Unknown window');
  });
  ipcMain.handle('save-layout', (event, layout) => {
    if (!isSender(event) || !editingLayout || !layout) throw new Error('Layout editing is inactive');
    const next = setConfig({ positions: { ...config.positions, ...layout.positions }, stacks: layout.stacks, pot: layout.pot });
    editingLayout = false;
    return next;
  });
  ipcMain.on('cancel-layout', (event) => { if (isSender(event)) editingLayout = false; });
  ipcMain.on('open-menu', (event, id, x, y, context) => {
    if (isSender(event) && (id === null || actorIds.includes(id)) && Number.isFinite(x) && Number.isFinite(y)) {
      openCompanionMenu(id, x, y, context);
    }
  });
  ipcMain.on('menu-pick', (event, index) => {
    if (!isSender(event) || !Number.isInteger(index)) return;
    const activate = activeMenu?.[index];
    if (!activate) return;
    closeCompanionMenu();
    activate();
  });
  ipcMain.on('menu-dismiss', (event) => { if (isSender(event)) closeCompanionMenu(); });
  ipcMain.on('motion-preference', (event, reduced) => {
    if (!isSender(event)) return;
    reducedMotion = reduced === true;
    syncHostState(false);
    if (reducedMotion && drop) {
      stopDrop();
      placeOverlay();
    }
  });
  ipcMain.on('overlay-hit', (event, id, hit) => {
    if (!isSender(event)) return;
    if (id === -1 && hit === false) {
      pendingPointer = null;
      if (pointerHit) {
        pointerHit = false;
        syncMouseInput();
      }
      return;
    }
    if (!pendingPointer || pendingPointer.id !== id) return;
    const { point } = pendingPointer;
    pendingPointer = null;
    if (hit === true) {
      const current = localPointer();
      if (!current || Math.abs(current.x - point.x) > 3 || Math.abs(current.y - point.y) > 3) return;
    }
    pointerHit = hit === true;
    syncMouseInput();
  });
  ipcMain.on('overlay-drag', (event, drag) => {
    if (!isSender(event)) return;
    capturing = hostInForeground && overlay.isVisible() && drag === true;
    if (capturing && drop) stopDrop();
    pollPointer();
  });
}

if (!app.requestSingleInstanceLock() || process.argv.includes('--stop')) {
  app.quit();
} else {
  app.on('second-instance', (_event, args) => {
    if (args.includes('--stop')) app.quit();
  });
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => {
    quitting = true;
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.destroy();
    stopMenuMouse?.();
    stopMenuMouse = null;
    stopClientWatch?.();
    clearTimeout(timer);
    clearInterval(pointerTimer);
    stopDrop();
    bridge.close();
    composer.close();
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    protocol.handle('alma-pixel-companion', (request) => {
      const url = new URL(request.url);
      const vendor = url.pathname === '/vendor/dual-mascot-rig.js';
      if (url.host !== 'app' || (!vendor && !pages.has(url.pathname))) return new Response(null, { status: 404 });
      const file = vendor ? rigFile : path.join(__dirname, 'renderer', url.pathname.slice(1));
      return net.fetch(pathToFileURL(file).href);
    });
    configFile = path.join(app.getPath('userData'), 'config.json');
    seedDefaultConfig();
    config = readConfig();
    installIpc();
    nativeTheme.on('updated', () => { lastHostTheme = null; syncTheme(true); });
    await createOverlay();
    bridge.start();
    placeOverlay();
    schedulePlaceOverlay();
  }).catch((error) => {
    console.error(error);
    app.quit();
  });
}
