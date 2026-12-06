/**
 * Pixel Companion 共享运行时 UI 核心（Antigravity & DeepSeek Harness 共用）
 * - 统一右键菜单、默认布局编辑悬浮栏、可视化自定义设置弹窗、摆件拖拽、亮/暗主题自适应与节流同步引擎
 * - 宿主仅需注入轻量适配器（DOM 识别、避让与流式状态桥），彻底消除双端重复代码
 */
(function (root) {
  'use strict';

  const W = typeof window !== 'undefined' ? window : root;
  const D = W?.document;
  if (!W || !D) return;

  const RUNTIME_KEY = '__agPixelCompanionRuntime';
  const STYLE_ID = 'ag-pixel-companion-css';
  const MENU_ID = 'ag-pc-menu';
  const EDITOR_ID = 'ag-pc-layout-editor';
  const SETTINGS_BACKDROP_ID = 'ag-pc-settings-backdrop';
  const BINDING_NAME = '__agPixelCompanionCall';

  // ── 角色与配置字典（与 Codex Pixel Companion 保持 100% 一致） ────────────
  const MINI_IDS = ['cowboy', 'shades', 'wizard'];
  const ACTOR_IDS = ['clawd', 'cat', 'dragon', 'whale', ...MINI_IDS];
  const MAIN_KEYS = { clawd: 'c', cat: 'k', dragon: 'd', whale: 'w' };
  const ACTOR_LABELS = {
    clawd: 'Clawd螃蟹',
    cat: '小紫猫',
    dragon: 'GPT白龙',
    whale: 'DeepSeek蓝鲸',
    cowboy: '牛仔迷你蟹',
    shades: '墨镜迷你蟹',
    wizard: '巫师迷你蟹',
  };
  const APPEARANCE_CHOICES = { original: '原版像素', soft: '柔光' };
  const POSE_CHOICES = { auto: '自动', idle: '站立', sleep: '睡脸', peek: '探头', happy: '笑脸', wow: '惊讶', flat: '趴平' };
  const MINI_POSE_CHOICES = { auto: '自动', idle: '站立', walkB: '迈步', trick: '招手' };
  const SYMBOL_CHOICES = { original: '角色原有特效', random: '随机', heart: '爱心', spark: '星芒', note: '音符' };
  const RAINBOW_CHOICES = { random: '随机', on: '始终开启', off: '关闭' };
  const HABITAT_CHOICES = { auto: '自动', cactus: '仙人掌', lamp: '小台灯', hourglass: '沙漏' };
  const MOTION_MODES = { auto: '随机动作', still: '安静待着' };
  const MINI_MOTIONS = { ...MOTION_MODES, walk: '散步', wave: '原地招手' };
  const MOTION_GROUPS = [
    {
      label: '散步与表情',
      choices: {
        walk: '散步', wave: '招手', stretch: '伸懒腰', yawn: '打哈欠',
        spinHop: '旋转跳', jiggle: '摇晃', tilt: '歪头', salute: '敬礼',
        pet: '高兴', worry: '担心', sulk: '生闷气', angry: '生气',
      },
    },
    {
      label: '道具与日常',
      choices: {
        write: '写字', polish: '擦杯子', eat: '吃饭', eatFish: '吃小鱼',
        nightSip: '慢慢喝咖啡', letter: '拆信', plant: '浇花', butterfly: '追蝴蝶',
        readAlong: '读书', feedDonut: '吃甜甜圈', feedCoffee: '喝热咖啡',
      },
    },
    {
      label: '演出与彩蛋',
      choices: {
        chatGreet: '打招呼', catRub: '贴贴', lookNod: '点头', cheerSticks: '挥荧光棒',
        rickroll: '麦克风演出', onFire: '火焰', siren: '警报灯',
      },
    },
    {
      label: '主题小剧场',
      choices: {
        slashPlan: '看蓝图', slashGoal: '燃起斗志', slashBoost: '冰晶与护目镜', slashTeam: '挥旗',
        slashBrowser: '冲浪', slashCompact: '压缩云朵', slashSchedule: '翻沙漏', slashGrill: '聚光灯',
        slashLearnBook: '打开书本', slashLearnBulb: '点亮灯泡',
      },
    },
  ];
  const SIGNATURE_MOTIONS = {
    clawd: { carry: '张钳托举', balance: '张钳保持平衡' },
    cat: { groom: '理毛', chaseDot: '追光点', catStretch: '猫咪伸展', yawnStretch: '打哈欠伸懒腰' },
    dragon: { dragonFlame: '白龙喷火' },
    whale: { whaleSpout: '蓝鲸喷水' },
  };
  const SHARED_MOTIONS = Object.assign({}, ...MOTION_GROUPS.map(({ choices }) => choices));
  const ACTOR_DEFAULTS = { appearance: 'original', effect: true, pose: 'auto', idle: 'auto', symbol: 'random' };
  const DEFAULT_BEHAVIOR = {
    roamMinutes: 9.5,
    restMinutes: 4.5,
    actionIntervalSec: 1.3,
    walkIntervalSec: 4.8,
    weights: { gesture: 50, effect: 40, jump: 45, toss: 20, snack: 30, theater: 45, rainbow: 35 },
    symbolWeights: { original: 25, heart: 25, spark: 25, note: 25 },
  };
  const BEHAVIOR_PRESETS = {
    balanced: {
      label: '均衡默认',
      value: {
        roamMinutes: 9.5, restMinutes: 4.5, actionIntervalSec: 1.3, walkIntervalSec: 4.8,
        weights: { gesture: 50, effect: 40, jump: 45, toss: 20, snack: 30, theater: 45, rainbow: 35 },
        symbolWeights: { original: 25, heart: 25, spark: 25, note: 25 },
      },
    },
    lively: {
      label: '热闹活泼',
      value: {
        roamMinutes: 15, restMinutes: 2, actionIntervalSec: 0.8, walkIntervalSec: 2.5,
        weights: { gesture: 60, effect: 55, jump: 70, toss: 35, snack: 40, theater: 75, rainbow: 55 },
        symbolWeights: { original: 25, heart: 30, spark: 30, note: 15 },
      },
    },
    calm: {
      label: '安静陪伴',
      value: {
        roamMinutes: 5, restMinutes: 8, actionIntervalSec: 3.5, walkIntervalSec: 9,
        weights: { gesture: 55, effect: 30, jump: 15, toss: 0, snack: 35, theater: 25, rainbow: 20 },
        symbolWeights: { original: 40, heart: 25, spark: 20, note: 15 },
      },
    },
    fxShow: {
      label: '特效狂欢',
      value: {
        roamMinutes: 12, restMinutes: 2.5, actionIntervalSec: 0.9, walkIntervalSec: 4,
        weights: { gesture: 25, effect: 95, jump: 30, toss: 10, snack: 25, theater: 45, rainbow: 90 },
        symbolWeights: { original: 15, heart: 35, spark: 35, note: 15 },
      },
    },
  };
  const DEFAULT_CONFIG = {
    mascot: 'quad-minis',
    minis: [...MINI_IDS],
    pot: null,
    habitat: 'auto',
    rainbow: 'random',
    presentation: {},
    positions: {},
    stacks: {},
    behavior: DEFAULT_BEHAVIOR,
  };

  const NO_TR_ATTRS = [
    ['translate', 'no'],
    ['data-no-translate', 'true'],
    ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'],
    ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', ''],
    ['data-ag-owned', '1'],
    ['data-ag-pc-owned', '1'],
  ];

  const markOwned = (el) => {
    if (!el?.setAttribute) return el;
    for (const [k, v] of NO_TR_ATTRS) el.setAttribute(k, v);
    return el;
  };

  const allowed = (choices, value, fallback) =>
    typeof value === 'string' && Object.prototype.hasOwnProperty.call(choices, value) ? value : fallback;

  const isFn = (v) => typeof v === 'function';
  const qs = (p, s) => { try { return p?.querySelector?.(s) || null; } catch { return null; } };
  const qa = (p, s) => { try { return Array.from(p?.querySelectorAll?.(s) || []); } catch { return []; } };
  const cl = (el, s) => { try { return el?.closest?.(s) || null; } catch { return null; } };
  const ga = (el, a) => { try { return el?.getAttribute?.(a); } catch { return null; } };
  const ha = (el, a) => { try { return Boolean(el?.hasAttribute?.(a)); } catch { return false; } };
  const sa = (el, a, v) => { try { if (el && ga(el, a) !== String(v)) el.setAttribute(a, String(v)); } catch {} };
  const ra = (el, a) => { try { if (el && ha(el, a)) el.removeAttribute(a); } catch {} };

  /**
   * 规范化配置对象（与 Codex Pixel Companion 保持一致字段和约束）
   */
  function normalizeConfig(input, rigMod) {
    const parseSpec = rigMod?.parseMascotSpec;
    const encodeSpec = rigMod?.encodeMascotSpec;
    const roster = (isFn(parseSpec) && (parseSpec(input?.mascot) ?? parseSpec(DEFAULT_CONFIG.mascot))) || {
      c: 1, k: 1, d: 1, w: 1, minis: true,
    };
    const minis = roster.minis ? MINI_IDS.filter((id) => !Array.isArray(input?.minis) || input.minis.includes(id)) : [];
    const mascot = isFn(encodeSpec) ? encodeSpec({ ...roster, minis: minis.length > 0 }) : DEFAULT_CONFIG.mascot;
    const presentation = {};
    for (const id of ACTOR_IDS) {
      const value = input?.presentation?.[id];
      if (!value || typeof value !== 'object') continue;
      const mini = MINI_IDS.includes(id);
      presentation[id] = {
        appearance: allowed(APPEARANCE_CHOICES, value.appearance, ACTOR_DEFAULTS.appearance),
        effect: value.effect !== false,
        pose: allowed(mini ? MINI_POSE_CHOICES : POSE_CHOICES, value.pose, ACTOR_DEFAULTS.pose),
        idle: allowed(
          mini ? MINI_MOTIONS : { ...MOTION_MODES, ...SIGNATURE_MOTIONS[id], ...SHARED_MOTIONS },
          value.idle,
          ACTOR_DEFAULTS.idle
        ),
        symbol: allowed(SYMBOL_CHOICES, value.symbol, ACTOR_DEFAULTS.symbol),
      };
    }
    let pot = null;
    if (Number.isInteger(input?.pot?.bottom)) {
      const bottom = Math.max(0, Math.min(1000, input.pot.bottom));
      if (Number.isFinite(input.pot.x)) pot = { x: Math.max(0, Math.min(1, input.pot.x)), bottom };
      else if (Number.isInteger(input.pot.right)) pot = { right: Math.max(0, Math.min(2000, input.pot.right)), bottom };
    }
    const positions = {};
    for (const id of ACTOR_IDS) {
      const value = input?.positions?.[id];
      if (Number.isFinite(value)) positions[id] = Math.max(0, Math.min(1, value));
    }
    const stacks = {};
    for (const id of ACTOR_IDS) {
      const holder = input?.stacks?.[id];
      if (!ACTOR_IDS.includes(holder) || Object.values(stacks).includes(holder)) continue;
      let ancestor = holder;
      while (ancestor && ancestor !== id) ancestor = stacks[ancestor];
      if (ancestor !== id) stacks[id] = holder;
    }
    const clampNum = (v, lo, hi, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
    };
    const bIn = input?.behavior && typeof input.behavior === 'object' ? input.behavior : {};
    const wIn = bIn.weights && typeof bIn.weights === 'object' ? bIn.weights : {};
    const swIn = bIn.symbolWeights && typeof bIn.symbolWeights === 'object' ? bIn.symbolWeights : {};
    const behavior = {
      roamMinutes: Math.round(clampNum(bIn.roamMinutes, 0.5, 30, DEFAULT_BEHAVIOR.roamMinutes) * 2) / 2,
      restMinutes: Math.round(clampNum(bIn.restMinutes, 0.5, 20, DEFAULT_BEHAVIOR.restMinutes) * 2) / 2,
      actionIntervalSec: Math.round(clampNum(bIn.actionIntervalSec, 0.5, 10, DEFAULT_BEHAVIOR.actionIntervalSec) * 10) / 10,
      walkIntervalSec: Math.round(clampNum(bIn.walkIntervalSec, 1, 20, DEFAULT_BEHAVIOR.walkIntervalSec) * 2) / 2,
      weights: {
        gesture: Math.round(clampNum(wIn.gesture, 0, 100, DEFAULT_BEHAVIOR.weights.gesture)),
        effect: Math.round(clampNum(wIn.effect, 0, 100, DEFAULT_BEHAVIOR.weights.effect)),
        jump: Math.round(clampNum(wIn.jump, 0, 100, DEFAULT_BEHAVIOR.weights.jump)),
        toss: Math.round(clampNum(wIn.toss, 0, 100, DEFAULT_BEHAVIOR.weights.toss)),
        snack: Math.round(clampNum(wIn.snack, 0, 100, DEFAULT_BEHAVIOR.weights.snack)),
        theater: Math.round(clampNum(wIn.theater, 0, 100, DEFAULT_BEHAVIOR.weights.theater)),
        rainbow: Math.round(clampNum(wIn.rainbow, 0, 100, DEFAULT_BEHAVIOR.weights.rainbow)),
      },
      symbolWeights: {
        original: Math.round(clampNum(swIn.original, 0, 100, DEFAULT_BEHAVIOR.symbolWeights.original)),
        heart: Math.round(clampNum(swIn.heart, 0, 100, DEFAULT_BEHAVIOR.symbolWeights.heart)),
        spark: Math.round(clampNum(swIn.spark, 0, 100, DEFAULT_BEHAVIOR.symbolWeights.spark)),
        note: Math.round(clampNum(swIn.note, 0, 100, DEFAULT_BEHAVIOR.symbolWeights.note)),
      },
    };
    return {
      mascot: mascot === 'off' ? DEFAULT_CONFIG.mascot : mascot,
      minis: mascot === 'off' ? [...MINI_IDS] : minis,
      pot,
      habitat: allowed(HABITAT_CHOICES, input?.habitat, DEFAULT_CONFIG.habitat),
      rainbow: ['on', 'off', 'random'].includes(input?.rainbow) ? input.rainbow : DEFAULT_CONFIG.rainbow,
      presentation,
      positions,
      stacks,
      behavior,
    };
  }

  function isHiddenEl(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.hidden || ha(el, 'hidden') || ga(el, 'aria-hidden') === 'true') return true;
    const cls = String(el.className || '');
    if (/(?:^|\s)(?:hidden|sr-only|grid-rows-\[0fr\]|h-0|max-h-0)(?:\s|$)/.test(cls)) return true;
    try {
      const cs = W.getComputedStyle?.(el);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true;
      if (cs && cs.display !== 'contents') {
        const r = el.getBoundingClientRect?.();
        if (r && (r.height <= 1 || r.width <= 1)) return true;
      }
    } catch {}
    return false;
  }

  const DARK_CLASSES = ['theme-dark', 'dark-theme', 'vscode-dark', 'dsh-dark', 'dark'];
  const LIGHT_CLASSES = ['theme-light', 'light-theme', 'vscode-light', 'dsh-light', 'light'];
  const DARK_TOKENS = ['dark', 'night', 'dim'];
  const LIGHT_TOKENS = ['light', 'day', 'bright'];
  const THEME_READ_ATTRS = ['data-ag-cs-theme', 'data-theme', 'data-color-scheme', 'data-ds-theme', 'data-ds-color-scheme', 'data-mode'];
  const SLASH_CMD_RE = /^\/(plan|goal|boost|teamwork|swarm|browser|compact|schedule|grill-me|learn)(?:\s|$)/i;

  function createPixelCompanionRuntime(host, opts = {}) {
    const rigMod = opts.rigMod || root.__agPixelCompanionRig;
    if (!rigMod || !isFn(rigMod.mountDualMascotStage)) {
      return { ok: false, status: 'missing-rig' };
    }

    try { W[RUNTIME_KEY]?.destroy?.(); } catch {}

    if (opts.cssText) {
      let styleEl = D.getElementById(STYLE_ID);
      if (!styleEl) {
        styleEl = markOwned(D.createElement('style'));
        styleEl.id = STYLE_ID;
        (D.head || D.documentElement).appendChild(styleEl);
      }
      if (styleEl.textContent !== opts.cssText) styleEl.textContent = opts.cssText;
    }

    let destroyed = false;
    let config = normalizeConfig(opts.initialConfig || DEFAULT_CONFIG, rigMod);
    let currentCard = null;
    let stageEl = null;
    let rig = null;
    let draft = null;
    let habitatPosition = config.pot;
    let habitatDrag = null;
    let habitatReturnTimer = 0;
    let resizeObserver = null;
    let domObserver = null;
    let pollTimer = 0;
    let syncTimer = 0;
    let syncRaf = 0;
    let lastSyncAt = 0;
    let isEditingLayout = false;

    const THEME_ATTR = host.themeAttr || 'data-ag-pc-theme';
    let lastCamp = host.defaultCamp || 'gemini';
    let lastRunning = false;
    let lastActivityAt = 0;
    let lastSlashAt = 0;
    let lastSlashCmd = '';
    let lastHoverWakeAt = 0;
    const touchedClearanceEls = new Set();

    const reducedMotionMq = isFn(W.matchMedia) ? W.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reducedMotion = Boolean(reducedMotionMq?.matches);
    const colorSchemeMq = isFn(W.matchMedia) ? W.matchMedia('(prefers-color-scheme: dark)') : null;

    const detectClientTheme = () => {
      const nodes = [D.documentElement, D.body].filter(Boolean);
      for (const el of nodes) {
        const clist = el.classList;
        if (clist) {
          if (DARK_CLASSES.some((c) => clist.contains(c))) return 'dark';
          if (LIGHT_CLASSES.some((c) => clist.contains(c))) return 'light';
        }
        for (const attr of THEME_READ_ATTRS) {
          const raw = (ga(el, attr) || '').toLowerCase();
          if (!raw) continue;
          if (DARK_TOKENS.some((t) => raw.includes(t))) return 'dark';
          if (LIGHT_TOKENS.some((t) => raw.includes(t))) return 'light';
        }
      }
      if (ha(D.documentElement, 'data-ds-dark-theme')) return 'dark';
      for (const el of [D.body, D.documentElement].filter(Boolean)) {
        try {
          const bg = W.getComputedStyle?.(el)?.backgroundColor || '';
          const m = bg.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
          if (!m) continue;
          const alpha = /rgba\(/.test(bg) ? Number(bg.split(',')[3] || 1) : 1;
          if (!Number.isFinite(alpha) || alpha < 0.2) continue;
          return (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) < 128 ? 'dark' : 'light';
        } catch {}
      }
      return colorSchemeMq?.matches ? 'dark' : 'light';
    };

    const syncThemeAttr = () => {
      const theme = detectClientTheme();
      if (ga(D.documentElement, THEME_ATTR) !== theme) sa(D.documentElement, THEME_ATTR, theme);
      return theme;
    };
    syncThemeAttr();

    // ── 配置持久化（180ms 防抖，避免拖动滑块触发高频 IPC/磁盘写入） ────
    let pendingSaveTimer = 0;
    const persistConfig = (nextCfg) => {
      if (isFn(opts.onSaveConfig)) {
        try { opts.onSaveConfig(nextCfg); return; } catch (err) { console.warn('[pixel-companion] 配置保存失败', err); }
      }
      if (typeof W[BINDING_NAME] !== 'function') return;
      try {
        W[BINDING_NAME](JSON.stringify({ action: 'save-config', config: nextCfg }));
      } catch {}
    };

    const setConfig = (patch) => {
      const next = normalizeConfig({ ...config, ...patch }, rigMod);
      config = next;
      applyStageConfig(next);
      clearTimeout(pendingSaveTimer);
      pendingSaveTimer = setTimeout(() => persistConfig(next), 180);
      return next;
    };

    // ── 挂载选项与共享 UI ────────────────────────────────────────────────
    const mountOptions = {
      camp: lastCamp,
      keepTowerSilhouettes: true,
      prismTower: true,
      freeRoam: true,
      retainFrameWhenHidden: false,
      presentation: config.presentation,
      positions: config.positions,
      stacks: config.stacks,
      rainbow: config.rainbow,
      behavior: config.behavior,
      reducedMotion,
      isPropDragging: () => Boolean(habitatDrag?.moved),
    };
    mountOptions.onPlace = (id, position) => {
      if (draft) draft.positions[id] = position;
    };

    const PROP_SEL = '.ag-v2-habitat-prop';
    const ACTOR_SEL = '.ag-v2-mascot-actor, .ag-v2-mini-crab-canvas, .ag-v2-habitat-prop';

    const habitatCenter = (width) => {
      if (Number.isFinite(habitatPosition?.x)) return habitatPosition.x * width;
      if (habitatPosition && Number.isFinite(habitatPosition.right)) return width - 12 - habitatPosition.right;
      return 22;
    };

    const positionHabitat = () => {
      if (!stageEl || !rig) return;
      const prop = qs(stageEl, PROP_SEL);
      if (!prop || stageEl.clientWidth < 32) return;
      const width = stageEl.clientWidth;
      const bottom = Math.max(0, Math.min(stageEl.clientHeight - 30, habitatPosition?.bottom ?? 2));
      const cx = Math.max(14, Math.min(width - 14, habitatCenter(width)));
      prop.style.left = 'auto';
      prop.style.right = (width - 12 - cx) + 'px';
      prop.style.bottom = bottom + 'px';
      // 摆件在左半侧时，伙伴在摆件右侧走动；若用户拖至右侧则取消左侧硬限制
      const nextRoamLeft = cx < width * 0.45 ? Math.round(cx + 12) : undefined;
      if (mountOptions.roamLeft !== nextRoamLeft) {
        mountOptions.roamLeft = nextRoamLeft;
        try { rig.refreshPlacement?.(); } catch {}
      }
    };

    mountOptions.onReturnHome = () => {
      if (!draft && !habitatDrag && habitatPosition !== config.pot) {
        const prop = stageEl && qs(stageEl, PROP_SEL);
        if (prop) {
          clearTimeout(habitatReturnTimer);
          prop.dataset.returning = '1';
          habitatReturnTimer = setTimeout(() => { delete prop.dataset.returning; }, 900);
        }
        habitatPosition = config.pot;
      }
      W.requestAnimationFrame(positionHabitat);
    };

    // ── 角色外观与 Rig 同步 ──────────────────────────────────────────────
    let lastMountedKey = '';
    const applyStageConfig = (next) => {
      if (!stageEl) return;
      const rosterKey = `${next.mascot}|${next.minis.join(',')}`;
      const needsMount = !rig || rosterKey !== lastMountedKey;
      const prevPres = mountOptions.presentation || {};
      const prevBehavior = mountOptions.behavior || DEFAULT_BEHAVIOR;
      const habitatChanged = mountOptions._habitat !== next.habitat;

      if (!habitatDrag && !draft) habitatPosition = next.pot;
      mountOptions.presentation = next.presentation;
      mountOptions.positions = draft?.positions ?? next.positions;
      mountOptions.stacks = draft?.stacks ?? next.stacks;
      mountOptions.rainbow = next.rainbow;
      mountOptions.behavior = next.behavior;
      mountOptions._habitat = next.habitat;
      mountOptions.mascot = next.mascot;
      mountOptions.miniCrabIds = next.minis;
      mountOptions.camp = lastCamp;
      mountOptions.reducedMotion = reducedMotion;

      if (needsMount) {
        try { rig?.dispose?.(); } catch {}
        rig = null;
        if (next.mascot !== 'off') {
          try {
            rig = rigMod.mountDualMascotStage(stageEl, mountOptions);
            lastMountedKey = rosterKey;
          } catch {
            rig = null;
            lastMountedKey = '';
          }
        }
      }

      if (rig && (needsMount || habitatChanged)) {
        try { rig.setHabitatPreview?.(next.habitat); } catch {}
      }

      if (rig) {
        for (const actorEl of qa(stageEl, '[data-mascot-id], [data-mini-crab]')) {
          const id = actorEl.dataset.mascotId || actorEl.dataset.miniCrab;
          actorEl.dataset.appearance = next.presentation[id]?.appearance ?? 'original';
        }
        if (!needsMount && prevPres !== next.presentation) {
          try { rig.refreshPresentation?.(); } catch {}
          for (const id of Object.keys(prevPres)) {
            if (prevPres[id]?.effect === false && next.presentation[id]?.effect !== false) {
              try { rig.previewCharacter?.(id); } catch {}
            }
          }
        }
        if (!needsMount) {
          if (prevBehavior !== next.behavior) { try { rig.refreshBehavior?.(prevBehavior); } catch {} }
        }
      }
      W.requestAnimationFrame(positionHabitat);
    };

    const arrange = (command) => {
      if (!rig) return;
      if (command === 'stack') {
        rig.triggerDemo?.('wake');
        const layout = rig.getLayoutSnapshot?.();
        const members = [...(layout?.actors || []), ...(layout?.miniPileEnabled ? (layout?.minis || []) : [])];
        const base = members[0]?.id;
        if (!base || layout?.towers?.some((t) => t.length === members.length)) return;
        rig.triggerDemo?.('unstack');
        for (const member of members.slice(1)) rig.stackOnto?.(member.id, base);
      } else if (command === 'home') {
        rig.returnHome?.();
      }
      W.requestAnimationFrame(positionHabitat);
    };

    const teamAction = (action) => {
      if (!rig) return;
      if (action === 'rainbow') rig.playRainbow?.();
      else rig.triggerDemo?.(action);
      if (action === 'campSwitch') {
        const snap = rig.getLayoutSnapshot?.();
        if (snap?.camp) {
          lastCamp = snap.camp;
          mountOptions.camp = snap.camp;
        }
      }
      if (action === 'unstack') W.requestAnimationFrame(positionHabitat);
    };

    const getInteractionState = () => {
      const state = rig?.getLayoutSnapshot?.();
      const count = (state?.actors?.length ?? 0) + (state?.minis?.length ?? 0);
      return {
        dozing: state?.dozing === true,
        tower: Boolean(state?.towers?.length),
        fullTower: state?.towers?.some((members) => members.length === count) === true,
      };
    };

    // ── 悬浮右键菜单 UI ──────────────────────────────────────────────────
    const menuEl = markOwned(D.createElement('div'));
    menuEl.id = MENU_ID;
    menuEl.dataset.pcMenu = '1';
    menuEl.setAttribute('aria-label', '伙伴设置');
    menuEl.hidden = true;
    D.body.appendChild(menuEl);

    let menuOrigin = null;
    const menuLevels = [];

    const closeMenu = () => {
      if (menuEl.hidden) return;
      menuEl.hidden = true;
      menuOrigin = null;
      menuLevels.length = 0;
    };

    const fitMenu = () => {
      if (menuEl.hidden || !menuOrigin) return;
      const { x, y } = menuOrigin;
      const width = menuEl.offsetWidth;
      const height = menuEl.offsetHeight;
      const preferredX = x + width + 10 <= W.innerWidth ? x + 6 : x - width - 6;
      const preferredY = y + height + 10 <= W.innerHeight ? y - 6 : Math.max(8, y - height + 18);
      menuEl.style.left = Math.max(8, Math.min(W.innerWidth - width - 8, preferredX)) + 'px';
      menuEl.style.top = Math.max(8, Math.min(W.innerHeight - height - 8, preferredY)) + 'px';
    };

    const backMenu = () => {
      if (menuLevels.length < 2) { closeMenu(); return; }
      menuLevels.pop();
      drawMenu();
    };

    const makeMenuButton = (label) => {
      const btn = markOwned(D.createElement('button'));
      btn.type = 'button';
      btn.className = 'ag-pc-menu-item';
      const span = markOwned(D.createElement('span'));
      span.className = 'ag-pc-menu-label';
      span.textContent = label;
      btn.appendChild(span);
      return btn;
    };

    const drawMenu = () => {
      const current = menuLevels[menuLevels.length - 1];
      if (!current) return;
      menuEl.toggleAttribute('data-compact', current.entries.length >= 9);
      const list = [];
      if (menuLevels.length > 1) {
        const back = makeMenuButton(current.label);
        back.dataset.back = '';
        back.addEventListener('click', (e) => { e.stopPropagation(); backMenu(); });
        list.push(back);
      }
      for (const entry of current.entries) {
        if (entry.type === 'separator') {
          const sep = D.createElement('div');
          sep.className = 'ag-pc-menu-sep';
          list.push(sep);
          continue;
        }
        const btn = makeMenuButton(entry.label);
        btn.disabled = entry.enabled === false;
        if (typeof entry.checked === 'boolean') btn.dataset.checked = String(entry.checked);
        if (entry.submenu) {
          btn.dataset.branch = '';
          btn.setAttribute('aria-haspopup', 'true');
        }
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (entry.submenu) {
            menuLevels.push({ label: entry.label, entries: entry.submenu });
            drawMenu();
          } else {
            const fn = entry.click;
            closeMenu();
            if (isFn(fn)) fn();
          }
        });
        list.push(btn);
      }
      menuEl.replaceChildren(...list);
      menuEl.scrollTop = 0;
      fitMenu();
    };

    const openCompanionMenu = (id, clientX, clientY) => {
      if (isEditingLayout || !rig) return;
      const context = getInteractionState();
      const roster = rigMod.parseMascotSpec(config.mascot);
      const checked = (actor) => (MAIN_KEYS[actor] ? Boolean(roster[MAIN_KEYS[actor]]) : config.minis.includes(actor));
      const count = ACTOR_IDS.filter(checked).length;

      const toggleActor = (actor, label) => ({
        label,
        type: 'checkbox',
        checked: checked(actor),
        enabled: count > 1 || !checked(actor),
        click: () => {
          const next = { ...rigMod.parseMascotSpec(config.mascot) };
          const key = MAIN_KEYS[actor];
          const enabled = key ? !next[key] : !config.minis.includes(actor);
          const minis = MINI_IDS.filter((m) => (m === actor ? enabled : config.minis.includes(m)));
          if (key) next[key] = enabled;
          setConfig({ mascot: rigMod.encodeMascotSpec({ ...next, minis: minis.length > 0 }), minis });
        },
      });

      const radioRows = (choices, value, choose) =>
        Object.entries(choices).map(([key, label]) => ({
          label,
          type: 'radio',
          checked: value === key,
          click: () => choose(key),
        }));

      const rosterMenu = {
        label: '登场伙伴',
        submenu: [
          ...ACTOR_IDS.map((actor) => toggleActor(actor, ACTOR_LABELS[actor])),
          { type: 'separator' },
          { label: '全员登场', click: () => setConfig({ mascot: 'quad-minis', minis: [...MINI_IDS] }) },
        ],
      };

      const teamBtn = (label, command, enabled = true) => ({ label, enabled, click: () => teamAction(command) });
      const interactions = [
        { label: '叠叠乐', enabled: count > 1, random: !context.fullTower, click: () => arrange('stack') },
        { ...teamBtn('落地集合', 'unstack'), random: context.tower === true },
        teamBtn('伙伴小剧场', 'theater'),
        teamBtn('彩虹彩蛋', 'rainbow', checked('cat') && config.rainbow !== 'off' && config.presentation.cat?.effect !== false),
        teamBtn('换位领队', 'campSwitch', Object.keys(MAIN_KEYS).filter(checked).length > 1),
        { ...teamBtn('一起打盹', 'doze'), random: context.dozing !== true },
        { ...teamBtn('醒醒啦', 'wake'), random: context.dozing === true },
      ];

      const chooseInteraction = () => {
        const usable = interactions.filter((item) => item.enabled !== false && item.random !== false);
        const chosen = usable[Math.floor(Math.random() * usable.length)];
        chosen?.click?.();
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
        { label: '编辑默认布局…', click: () => beginLayoutEdit() },
        { label: '自定义设置…', click: () => openSettingsModal() },
      ];

      if (ACTOR_IDS.includes(id)) {
        const current = config.presentation[id] ?? ACTOR_DEFAULTS;
        const update = (patch) => setConfig({ presentation: { ...config.presentation, [id]: { ...current, ...patch } } });
        const mini = MINI_IDS.includes(id);
        const actorAction = (label, action) => ({ label, click: () => rig?.performCharacter?.(id, action) });
        const chooseIdle = (idle) => {
          update({ idle });
          if (idle !== 'auto' && idle !== 'still') rig?.performCharacter?.(id, idle);
        };
        actions.unshift(
          toggleActor(id, ACTOR_LABELS[id] + '登场'),
          {
            label: '外观与造型',
            submenu: [
              ...radioRows(APPEARANCE_CHOICES, current.appearance, (appearance) => update({ appearance })),
              { type: 'separator' },
              {
                label: '待机造型',
                submenu: radioRows(mini ? MINI_POSE_CHOICES : POSE_CHOICES, current.pose, (pose) => update({ pose })),
              },
            ],
          },
          {
            label: '动作',
            submenu: [
              actorAction('喂甜甜圈', 'donut'),
              actorAction('喝咖啡', 'coffee'),
              actorAction('抛起来', 'toss'),
              { type: 'separator' },
              {
                label: '待机动作',
                submenu: mini
                  ? radioRows(MINI_MOTIONS, current.idle, chooseIdle)
                  : [
                      ...radioRows(MOTION_MODES, current.idle, chooseIdle),
                      { label: '专属动作', submenu: radioRows(SIGNATURE_MOTIONS[id], current.idle, chooseIdle) },
                      ...MOTION_GROUPS.map(({ label, choices }) => ({
                        label,
                        submenu: radioRows(choices, current.idle, chooseIdle),
                      })),
                    ],
              },
            ],
          },
          { label: '角色特效', type: 'checkbox', checked: current.effect, click: () => update({ effect: !current.effect }) },
          ...(id === 'cat'
            ? [{ label: '彩虹形态', submenu: radioRows(RAINBOW_CHOICES, config.rainbow, (rainbow) => setConfig({ rainbow })) }]
            : []),
          {
            label: '特效样式',
            submenu: [
              ...radioRows(SYMBOL_CHOICES, current.symbol, (symbol) => {
                update({ symbol, effect: true });
                if (current.effect) rig?.previewCharacter?.(id);
              }),
              { label: '预览特效', enabled: current.effect, click: () => rig?.previewCharacter?.(id) },
            ],
          },
          { type: 'separator' }
        );
      } else {
        actions.unshift({
          label: '摆件造型',
          submenu: radioRows(HABITAT_CHOICES, config.habitat, (habitat) => setConfig({ habitat })),
        });
      }

      menuOrigin = { x: clientX, y: clientY };
      menuLevels.splice(0, menuLevels.length, { entries: actions });
      menuEl.hidden = false;
      drawMenu();
    };

    // ── 默认布局编辑悬浮栏 ───────────────────────────────────────────────
    const editorEl = markOwned(D.createElement('section'));
    editorEl.id = EDITOR_ID;
    editorEl.setAttribute('aria-labelledby', 'ag-pc-layout-instruction');
    editorEl.hidden = true;
    const editorText = markOwned(D.createElement('p'));
    editorText.id = 'ag-pc-layout-instruction';
    editorText.textContent = '拖动伙伴和摆件排布局';
    const editorActions = markOwned(D.createElement('div'));
    editorActions.className = 'ag-pc-layout-actions';
    const cancelBtn = markOwned(D.createElement('button'));
    cancelBtn.type = 'button';
    cancelBtn.id = 'ag-pc-layout-cancel';
    cancelBtn.textContent = '取消';
    const saveBtn = markOwned(D.createElement('button'));
    saveBtn.type = 'button';
    saveBtn.id = 'ag-pc-layout-save';
    saveBtn.textContent = '保存布局';
    const statusOut = markOwned(D.createElement('output'));
    statusOut.id = 'ag-pc-layout-status';
    statusOut.setAttribute('role', 'status');
    editorActions.append(cancelBtn, saveBtn);
    editorEl.append(editorText, editorActions, statusOut);
    D.body.appendChild(editorEl);

    const beginLayoutEdit = () => {
      if (!rig || draft || !stageEl) return;
      closeMenu();
      isEditingLayout = true;
      draft = { positions: { ...config.positions }, stacks: { ...config.stacks }, pot: config.pot };
      mountOptions.editingLayout = true;
      mountOptions.positions = draft.positions;
      mountOptions.stacks = draft.stacks;
      habitatPosition = draft.pot;
      clearTimeout(habitatReturnTimer);
      const prop = qs(stageEl, PROP_SEL);
      if (prop) delete prop.dataset.returning;
      rig.showHome?.(true);
      W.requestAnimationFrame(positionHabitat);
      statusOut.textContent = '';
      editorEl.hidden = false;
      sa(D.documentElement, 'data-ag-pc-layout-editing', '1');
    };

    const endLayoutEdit = (savedCfg = config) => {
      draft = null;
      isEditingLayout = false;
      mountOptions.editingLayout = false;
      habitatPosition = savedCfg.pot;
      editorEl.hidden = true;
      ra(D.documentElement, 'data-ag-pc-layout-editing');
      applyStageConfig(savedCfg);
      rig?.showHome?.();
    };

    saveBtn.addEventListener('click', () => {
      if (!rig || !stageEl) return;
      saveBtn.disabled = cancelBtn.disabled = true;
      try {
        const width = stageEl.clientWidth || 1;
        const center = Math.max(14, Math.min(width - 14, habitatCenter(width)));
        const captured = rig.captureLayout?.() || { positions: {}, stacks: {} };
        const saved = setConfig({
          positions: { ...config.positions, ...captured.positions },
          stacks: captured.stacks,
          pot: { x: center / width, bottom: habitatPosition?.bottom ?? 2 },
        });
        endLayoutEdit(saved);
      } catch (err) {
        statusOut.textContent = '布局保存失败，请重试';
        console.error('[pixel-companion] save layout failed:', err);
      } finally {
        saveBtn.disabled = cancelBtn.disabled = false;
      }
    });

    cancelBtn.addEventListener('click', () => endLayoutEdit(config));

    // ── 自定义设置弹窗（周期时长与特效/动作触发概率实时调节） ───────────
    const settingsBackdrop = markOwned(D.createElement('div'));
    settingsBackdrop.id = SETTINGS_BACKDROP_ID;
    settingsBackdrop.hidden = true;
    const settingsModal = markOwned(D.createElement('div'));
    settingsModal.id = 'ag-pc-settings-modal';
    settingsBackdrop.appendChild(settingsModal);
    D.body.appendChild(settingsBackdrop);

    let settingsPhaseTimer = 0;
    const sliderRefs = new Map();
    let phaseTextEl = null;

    const formatDurationText = (ms) => {
      const totalSec = Math.max(0, Math.round(ms / 1000));
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      return m > 0 ? `${m}分${String(s).padStart(2, '0')}秒` : `${s}秒`;
    };

    const updateSettingsReadouts = () => {
      const b = config.behavior || DEFAULT_BEHAVIOR;
      const syncTiming = (key, val, unit) => {
        const ref = sliderRefs.get(key);
        if (!ref) return;
        ref.input.value = String(val);
        ref.val.textContent = `${val} ${unit}`;
        ref.val.removeAttribute('data-off');
      };
      syncTiming('roamMinutes', b.roamMinutes, '分钟');
      syncTiming('restMinutes', b.restMinutes, '分钟');
      syncTiming('actionIntervalSec', b.actionIntervalSec, '秒');
      syncTiming('walkIntervalSec', b.walkIntervalSec, '秒');

      const syncWeightGroup = (prefix, map) => {
        const total = Object.values(map).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
        for (const [k, raw] of Object.entries(map)) {
          const ref = sliderRefs.get(`${prefix}.${k}`);
          if (!ref) continue;
          const v = Math.max(0, Number(raw) || 0);
          ref.input.value = String(v);
          if (v <= 0) {
            ref.val.textContent = '已关闭';
            ref.val.setAttribute('data-off', '1');
          } else {
            const pct = total > 0 ? Math.round((v / total) * 100) : 0;
            ref.val.textContent = `${pct}% (${v})`;
            ref.val.removeAttribute('data-off');
          }
        }
      };
      syncWeightGroup('w', b.weights);
      syncWeightGroup('sw', b.symbolWeights);

      if (phaseTextEl && rig) {
        const snap = rig.getLayoutSnapshot?.();
        const phaseMap = { roam: '自由活动中', rest: '默认布局休息中', return: '返回默认布局中', edit: '布局编辑中' };
        const pLabel = phaseMap[snap?.cyclePhase] || '运行中';
        const rem = Number.isFinite(snap?.cycleRemainingMs) ? ` · 剩余 ${formatDurationText(snap.cycleRemainingMs)}` : '';
        phaseTextEl.textContent = `当前：${pLabel}${rem}`;
      }
    };

    const patchBehavior = (patchFn) => {
      const cur = config.behavior || DEFAULT_BEHAVIOR;
      const nextB = {
        ...cur,
        weights: { ...cur.weights },
        symbolWeights: { ...cur.symbolWeights },
      };
      patchFn(nextB);
      setConfig({ behavior: nextB });
      updateSettingsReadouts();
    };

    const buildSettingsUi = () => {
      sliderRefs.clear();
      settingsModal.replaceChildren();

      // 头部
      const header = markOwned(D.createElement('div'));
      header.className = 'ag-pc-set-header';
      const title = markOwned(D.createElement('h3'));
      title.className = 'ag-pc-set-title';
      title.textContent = '像素伙伴 · 自定义设置';
      const closeBtn = markOwned(D.createElement('button'));
      closeBtn.type = 'button';
      closeBtn.className = 'ag-pc-set-close';
      closeBtn.setAttribute('aria-label', '关闭');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', closeSettingsModal);
      header.append(title, closeBtn);

      // 快捷预设栏
      const presetBar = markOwned(D.createElement('div'));
      presetBar.className = 'ag-pc-set-presets';
      const presetLbl = markOwned(D.createElement('span'));
      presetLbl.className = 'ag-pc-set-presets-label';
      presetLbl.textContent = '快捷预设：';
      presetBar.appendChild(presetLbl);
      for (const preset of Object.values(BEHAVIOR_PRESETS)) {
        const pBtn = markOwned(D.createElement('button'));
        pBtn.type = 'button';
        pBtn.className = 'ag-pc-preset-btn';
        pBtn.textContent = preset.label;
        pBtn.addEventListener('click', () => {
          setConfig({
            behavior: {
              ...preset.value,
              weights: { ...preset.value.weights },
              symbolWeights: { ...preset.value.symbolWeights },
            },
          });
          updateSettingsReadouts();
        });
        presetBar.appendChild(pBtn);
      }

      // 主体区域
      const body = markOwned(D.createElement('div'));
      body.className = 'ag-pc-set-body';

      const makeSection = (heading, hint) => {
        const sec = markOwned(D.createElement('div'));
        sec.className = 'ag-pc-set-section';
        const head = markOwned(D.createElement('div'));
        head.className = 'ag-pc-set-section-head';
        const h = markOwned(D.createElement('div'));
        h.className = 'ag-pc-set-section-title';
        h.textContent = heading;
        head.appendChild(h);
        if (hint) {
          const sp = markOwned(D.createElement('span'));
          sp.className = 'ag-pc-set-section-hint';
          sp.textContent = hint;
          head.appendChild(sp);
        }
        sec.appendChild(head);
        return sec;
      };

      const addSlider = (sec, key, label, min, max, step, onChange) => {
        const row = markOwned(D.createElement('label'));
        row.className = 'ag-pc-slider-row';
        const name = markOwned(D.createElement('span'));
        name.className = 'ag-pc-slider-name';
        name.textContent = label;
        const input = markOwned(D.createElement('input'));
        input.type = 'range';
        input.className = 'ag-pc-slider-input';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.addEventListener('input', () => onChange(Number(input.value)));
        const val = markOwned(D.createElement('span'));
        val.className = 'ag-pc-slider-val';
        row.append(name, input, val);
        sec.appendChild(row);
        sliderRefs.set(key, { input, val });
      };

      // 区块 1：切换周期与节奏
      const timingSec = makeSection('切换周期与节奏', '数值实时生效，自动微幅随机抖动更自然');
      addSlider(timingSec, 'roamMinutes', '自由活动时长', 0.5, 30, 0.5, (v) => patchBehavior((b) => { b.roamMinutes = v; }));
      addSlider(timingSec, 'restMinutes', '默认布局休息时长', 0.5, 20, 0.5, (v) => patchBehavior((b) => { b.restMinutes = v; }));
      addSlider(timingSec, 'actionIntervalSec', '动作/特效切换间隔', 0.5, 10, 0.1, (v) => patchBehavior((b) => { b.actionIntervalSec = v; }));
      addSlider(timingSec, 'walkIntervalSec', '散步换位间隔', 1, 20, 0.5, (v) => patchBehavior((b) => { b.walkIntervalSec = v; }));

      // 区块 2：动作与特效触发概率权重
      const actionSec = makeSection('各类互动与特效触发概率', '拉到最左为关闭，右侧显示实际占比');
      const actionDefs = [
        ['gesture', '日常表情与专属动作'],
        ['effect', '角色头顶特效展示'],
        ['jump', '跳跃与跨塔叠叠乐'],
        ['theater', '伙伴双人小剧场'],
        ['snack', '喂甜甜圈 / 喝咖啡'],
        ['rainbow', '小紫猫随机彩虹彩蛋'],
        ['toss', '偶尔自行抛起弹跳'],
      ];
      for (const [k, label] of actionDefs) {
        addSlider(actionSec, `w.${k}`, label, 0, 100, 5, (v) => patchBehavior((b) => { b.weights[k] = v; }));
      }

      // 区块 3：随机特效样式权重
      const symSec = makeSection('随机特效样式占比', '角色特效样式为「随机」时按此比例抽取');
      const symDefs = [
        ['original', '角色原有专属特效'],
        ['heart', '爱心特效 ♥'],
        ['spark', '星芒特效 ✦'],
        ['note', '音符特效 ♪'],
      ];
      for (const [k, label] of symDefs) {
        addSlider(symSec, `sw.${k}`, label, 0, 100, 5, (v) => patchBehavior((b) => { b.symbolWeights[k] = v; }));
      }

      body.append(timingSec, actionSec, symSec);

      // 底部操作栏
      const footer = markOwned(D.createElement('div'));
      footer.className = 'ag-pc-set-footer';
      const phaseBox = markOwned(D.createElement('div'));
      phaseBox.className = 'ag-pc-set-phase-box';
      phaseTextEl = markOwned(D.createElement('span'));
      phaseTextEl.className = 'ag-pc-set-phase-text';
      const switchPhaseBtn = markOwned(D.createElement('button'));
      switchPhaseBtn.type = 'button';
      switchPhaseBtn.className = 'ag-pc-set-btn';
      switchPhaseBtn.textContent = '立即切换活动/休息';
      switchPhaseBtn.addEventListener('click', () => {
        try { rig?.togglePhase?.(); } catch {}
        updateSettingsReadouts();
      });
      phaseBox.append(phaseTextEl, switchPhaseBtn);

      const footerActions = markOwned(D.createElement('div'));
      footerActions.className = 'ag-pc-set-footer-actions';
      const resetBtn = markOwned(D.createElement('button'));
      resetBtn.type = 'button';
      resetBtn.className = 'ag-pc-set-btn';
      resetBtn.textContent = '恢复默认';
      resetBtn.addEventListener('click', () => {
        setConfig({
          behavior: {
            ...DEFAULT_BEHAVIOR,
            weights: { ...DEFAULT_BEHAVIOR.weights },
            symbolWeights: { ...DEFAULT_BEHAVIOR.symbolWeights },
          },
        });
        updateSettingsReadouts();
      });
      const doneBtn = markOwned(D.createElement('button'));
      doneBtn.type = 'button';
      doneBtn.className = 'ag-pc-set-btn ag-pc-set-btn-primary';
      doneBtn.textContent = '完成';
      doneBtn.addEventListener('click', closeSettingsModal);
      footerActions.append(resetBtn, doneBtn);
      footer.append(phaseBox, footerActions);

      settingsModal.append(header, presetBar, body, footer);
    };

    const closeSettingsModal = () => {
      if (settingsBackdrop.hidden) return;
      settingsBackdrop.hidden = true;
      clearInterval(settingsPhaseTimer);
      settingsPhaseTimer = 0;
    };

    const openSettingsModal = () => {
      closeMenu();
      if (!settingsModal.childElementCount) buildSettingsUi();
      settingsBackdrop.hidden = false;
      updateSettingsReadouts();
      clearInterval(settingsPhaseTimer);
      settingsPhaseTimer = setInterval(updateSettingsReadouts, 1000);
    };

    settingsBackdrop.addEventListener('pointerdown', (ev) => {
      if (ev.target === settingsBackdrop) closeSettingsModal();
    });

    // ── 摆件独立拖拽 ──────────────────────────────────────────────────────
    const onStagePointerDown = (event) => {
      const prop = cl(event.target, PROP_SEL);
      if (event.button !== 0 || !prop || !stageEl) return;
      const style = W.getComputedStyle(prop);
      const right = parseFloat(style.right) || 0;
      const bottom = parseFloat(style.bottom) || 0;
      if (prop.dataset.returning) {
        prop.style.right = `${right}px`;
        prop.style.bottom = `${bottom}px`;
      }
      clearTimeout(habitatReturnTimer);
      delete prop.dataset.returning;
      habitatDrag = {
        prop,
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        latestX: event.clientX,
        latestY: event.clientY,
        rafId: 0,
        stageW: stageEl.clientWidth || 1,
        stageH: stageEl.clientHeight || 270,
        right,
        bottom,
        moved: false,
      };
      try { prop.setPointerCapture(event.pointerId); } catch {}
      event.preventDefault();
      event.stopPropagation();
    };

    const onWinPointerMove = (event) => {
      if (habitatDrag && habitatDrag.id === event.pointerId && stageEl) {
        const curDx = event.clientX - habitatDrag.x;
        const curDy = event.clientY - habitatDrag.y;
        if (!habitatDrag.moved && Math.hypot(curDx, curDy) < 2) return;
        if (!habitatDrag.moved) {
          habitatDrag.moved = true;
          habitatDrag.prop.dataset.dragging = '1';
        }
        const width = habitatDrag.stageW || stageEl.clientWidth || 1;
        const height = habitatDrag.stageH || stageEl.clientHeight || 270;
        habitatPosition = {
          x: Math.max(14, Math.min(width - 14, width - 12 - habitatDrag.right + curDx)) / width,
          bottom: Math.max(0, Math.min(height - 30, Math.round(habitatDrag.bottom - curDy))),
        };
        positionHabitat();
        return;
      }
      if (D.documentElement?.hasAttribute?.('data-ag-cs-mascot-drag')) return;
      // 柔和流光反射联动（低频，仅鼠标接近输入框上沿时更新）
      if (rig && stageEl && !isEditingLayout && !D.hidden) {
        const now = performance.now();
        if (now - lastRimMoveAt >= 90) {
          lastRimMoveAt = now;
          const rect = stageEl.getBoundingClientRect?.();
          if (rect && rect.width > 0) {
            const dy = Math.abs(event.clientY - rect.bottom);
            if (dy < 160 && event.clientX >= rect.left - 80 && event.clientX <= rect.right + 80) {
              const strength = Math.max(0, Math.min(0.65, (1 - dy / 160) * 0.65));
              const dark = detectClientTheme() === 'dark';
              try {
                rig.setRimLight?.({ active: true, localX: event.clientX - rect.left, strength, toneKey: 'default', dark });
              } catch {}
            } else {
              try { rig.setRimLight?.(null); } catch {}
            }
          }
        }
      }
    };
    let lastRimMoveAt = 0;

    const finishHabitatDrag = (event) => {
      if (!habitatDrag || habitatDrag.id !== event.pointerId) return;
      if (habitatDrag.rafId) {
        try { W.cancelAnimationFrame(habitatDrag.rafId); } catch {}
        habitatDrag.rafId = 0;
      }
      delete habitatDrag.prop.dataset.dragging;
      if (habitatDrag.moved && draft) draft.pot = habitatPosition;
      habitatDrag = null;
    };

    // ── 舞台挂载、事件驱动同步与低功耗轮询 ────────────────────────────────
    const notifyMascot = (eventName, payload) => {
      try { rig?.notify?.(eventName, payload || {}); } catch {}
    };

    const clearClearance = () => {
      for (const el of touchedClearanceEls) {
        ra(el, 'data-ag-pc-queued');
        ra(el, 'data-ag-pc-takeover');
      }
      touchedClearanceEls.clear();
      ra(D.documentElement, 'data-ag-pc-takeover-open');
      ra(D.documentElement, 'data-ag-pc-model-menu');
    };

    const onStageHoverMove = () => {
      const now = Date.now();
      if (now - lastHoverWakeAt < 400) return;
      lastHoverWakeAt = now;
      notifyMascot('activity', {});
    };

    const hostCtx = {
      W, D, qs, qa, cl, ga, ha, sa, ra, isHiddenEl,
      touchedClearanceEls,
      clearClearance,
      notifyMascot,
      getStage: () => stageEl,
      getRig: () => rig,
      getLastCamp: () => lastCamp,
      setLastCamp: (c) => { lastCamp = c; mountOptions.camp = c; },
      setLastRunning: (r) => { lastRunning = r; },
      getReducedMotion: () => reducedMotion,
      scheduleSync: () => scheduleSync(),
      dispatchSlashOrSend(text) {
        const clean = String(text || '').trim();
        const m = SLASH_CMD_RE.exec(clean);
        if (m) {
          const cmd = m[1].toLowerCase();
          const now = Date.now();
          if (cmd !== lastSlashCmd || now - lastSlashAt >= 800) {
            lastSlashCmd = cmd;
            lastSlashAt = now;
            notifyMascot('slash-cmd', { cmd });
          }
          return;
        }
        notifyMascot('send', {});
      },
    };

    const ensureStageAttached = (card) => {
      if (!card) {
        if (currentCard) {
          ra(currentCard, 'data-ag-pc-anchor');
          currentCard = null;
        }
        if (stageEl?.parentNode) stageEl.parentNode.removeChild(stageEl);
        try { rig?.syncPowerState?.(); } catch {}
        ra(D.documentElement, 'data-ag-pc-has-companion');
        return false;
      }

      if (!stageEl) {
        stageEl = markOwned(D.createElement('div'));
        stageEl.className = 'ag-pc-stage';
        stageEl.setAttribute('aria-label', '像素伙伴');
        stageEl.addEventListener('pointerdown', onStagePointerDown);
        stageEl.addEventListener('pointermove', onStageHoverMove, { passive: true });
        resizeObserver = new ResizeObserver(() => {
          try { rig?.refreshPlacement?.(); } catch {}
          if (currentCard && isFn(host.applyStageGeometry)) host.applyStageGeometry(currentCard, stageEl, true);
          W.requestAnimationFrame(positionHabitat);
        });
        resizeObserver.observe(stageEl);
      }

      let reattached = false;
      if (stageEl.parentNode !== card) {
        if (currentCard) ra(currentCard, 'data-ag-pc-anchor');
        sa(card, 'data-ag-pc-anchor', 'composer');
        card.appendChild(stageEl);
        currentCard = card;
        reattached = true;
      }
      sa(D.documentElement, 'data-ag-pc-has-companion', '1');

      if (!rig) {
        applyStageConfig(config);
      } else if (reattached) {
        try { rig.syncPowerState?.(); } catch {}
        try { rig.refreshPlacement?.(); } catch {}
        W.requestAnimationFrame(positionHabitat);
      }
      if (isFn(host.applyStageGeometry)) host.applyStageGeometry(card, stageEl, reattached);
      return true;
    };

    const runSync = () => {
      syncRaf = 0;
      if (destroyed || D.hidden) return;
      lastSyncAt = Date.now();

      const primaryCard = host.findPrimaryCard(hostCtx);
      if (!ensureStageAttached(primaryCard)) {
        clearClearance();
        return;
      }

      const shouldPeek = !isEditingLayout && Boolean(host.syncClearanceAndPeek(primaryCard, hostCtx));
      if (shouldPeek) sa(stageEl, 'data-ag-pc-peek', '1');
      else ra(stageEl, 'data-ag-pc-peek');

      host.syncState(primaryCard, shouldPeek, hostCtx);
    };

    // 120ms 尾节流，避免 AI 流式输出期间每帧全量扫描 DOM 导致主线程抖动
    const scheduleSync = () => {
      if (destroyed || D.hidden || syncRaf || syncTimer) return;
      const elapsed = Date.now() - lastSyncAt;
      if (elapsed >= 120) {
        syncRaf = W.requestAnimationFrame(runSync);
      } else {
        syncTimer = setTimeout(() => {
          syncTimer = 0;
          if (!destroyed && !D.hidden && !syncRaf) syncRaf = W.requestAnimationFrame(runSync);
        }, 120 - elapsed);
      }
    };

    const onDocInput = (ev) => {
      if (destroyed || !ev?.target) return;
      host.onDocInput?.(ev, hostCtx);
    };

    const onWinKeyDown = (ev) => {
      if (destroyed || !ev) return;
      if (ev.key === 'Escape') {
        if (!settingsBackdrop.hidden) { ev.preventDefault(); closeSettingsModal(); return; }
        if (!menuEl.hidden) { ev.preventDefault(); backMenu(); return; }
        if (isEditingLayout && !cancelBtn.disabled) { ev.preventDefault(); cancelBtn.click(); return; }
      }
      if (!menuEl.hidden && menuEl.contains(D.activeElement)) {
        if (ev.key === 'ArrowLeft') { ev.preventDefault(); backMenu(); return; }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)) {
          const items = qa(menuEl, 'button:enabled');
          if (!items.length) return;
          ev.preventDefault();
          const idx = items.indexOf(D.activeElement);
          const next = ev.key === 'Home' ? 0 : ev.key === 'End' ? items.length - 1
            : (idx + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          items[next].focus({ preventScroll: true });
          return;
        }
      }
      host.onWinKeyDown?.(ev, hostCtx);
    };

    const onWinClick = (ev) => {
      if (destroyed || !ev?.target?.closest) return;
      if (cl(ev.target, `#${MENU_ID}, #${EDITOR_ID}, #${SETTINGS_BACKDROP_ID}`)) return;
      host.onWinClick?.(ev, hostCtx);
    };

    const onDocPointerDownCapture = (ev) => {
      if (destroyed) return;
      if (!menuEl.hidden) {
        const insideMenu = Boolean(cl(ev.target, `#${MENU_ID}`));
        const onActorRightClick = ev.button === 2 && Boolean(stageEl && stageEl.contains(ev.target) && cl(ev.target, ACTOR_SEL));
        if (!insideMenu && !onActorRightClick) closeMenu();
      }
      const now = Date.now();
      if (now - lastActivityAt >= 1800) {
        lastActivityAt = now;
        notifyMascot('activity', {});
      }
    };

    const onContextMenuCapture = (ev) => {
      if (destroyed || !stageEl || !stageEl.contains(ev.target)) return;
      const hit = cl(ev.target, ACTOR_SEL);
      if (!hit) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (!isEditingLayout) {
        const id = hit.dataset.mascotId || hit.dataset.miniCrab || null;
        openCompanionMenu(id, ev.clientX, ev.clientY);
      }
    };

    const onWinResize = () => {
      if (!menuEl.hidden) fitMenu();
      if (currentCard && stageEl && isFn(host.applyStageGeometry)) host.applyStageGeometry(currentCard, stageEl, true);
      scheduleSync();
    };

    const onReducedMotionChange = (ev) => {
      reducedMotion = Boolean(ev?.matches);
      mountOptions.reducedMotion = reducedMotion;
      try { rig?.setState?.({ reducedMotion }); } catch {}
    };

    const onColorSchemeChange = () => { syncThemeAttr(); };

    const onDocCopy = () => {
      if (!destroyed) host.onDocCopy?.(hostCtx);
    };

    const syncPollPower = () => {
      if (destroyed) return;
      if (D.hidden) {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = 0; }
      } else if (!pollTimer) {
        pollTimer = setInterval(() => { if (!D.hidden) runSync(); }, 5000);
      }
    };

    const onVisibilityChange = () => {
      if (destroyed) return;
      syncPollPower();
      if (!D.hidden) {
        syncThemeAttr();
        scheduleSync();
      }
      try { rig?.syncPowerState?.(); } catch {}
    };

    D.addEventListener('input', onDocInput, true);
    D.addEventListener('pointerdown', onDocPointerDownCapture, true);
    if (isFn(host.onDocCopy)) D.addEventListener('copy', onDocCopy, true);
    D.addEventListener('visibilitychange', onVisibilityChange);
    W.addEventListener('keydown', onWinKeyDown, true);
    W.addEventListener('click', onWinClick, true);
    W.addEventListener('contextmenu', onContextMenuCapture, true);
    W.addEventListener('pointermove', onWinPointerMove);
    W.addEventListener('pointerup', finishHabitatDrag);
    W.addEventListener('pointercancel', finishHabitatDrag);
    W.addEventListener('lostpointercapture', finishHabitatDrag);
    W.addEventListener('resize', onWinResize);
    if (reducedMotionMq) {
      if (isFn(reducedMotionMq.addEventListener)) reducedMotionMq.addEventListener('change', onReducedMotionChange);
      else if (isFn(reducedMotionMq.addListener)) reducedMotionMq.addListener(onReducedMotionChange);
    }
    if (colorSchemeMq) {
      if (isFn(colorSchemeMq.addEventListener)) colorSchemeMq.addEventListener('change', onColorSchemeChange);
      else if (isFn(colorSchemeMq.addListener)) colorSchemeMq.addListener(onColorSchemeChange);
    }

    const themeObserver = new MutationObserver(() => { syncThemeAttr(); });
    try {
      const tAttrs = host.themeAttrsObserved || ['class', 'style', 'data-theme', 'data-ag-cs-theme', 'data-color-scheme', 'data-ds-theme', 'data-ds-dark-theme', 'data-mode'];
      themeObserver.observe(D.documentElement, { attributes: true, attributeFilter: tAttrs });
      if (D.body) themeObserver.observe(D.body, { attributes: true, attributeFilter: tAttrs });
    } catch {}

    domObserver = new MutationObserver((records) => {
      if (D.hidden || syncRaf || syncTimer) return;
      for (let i = 0; i < records.length; i++) {
        const tgt = records[i].target;
        if (tgt && (tgt === stageEl || tgt === menuEl || tgt === editorEl || tgt === settingsBackdrop || stageEl?.contains?.(tgt) || menuEl.contains(tgt) || editorEl.contains(tgt) || settingsBackdrop.contains(tgt))) {
          continue;
        }
        scheduleSync();
        return;
      }
    });
    if (D.body) {
      domObserver.observe(D.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: host.domAttrsObserved || ['class', 'hidden', 'aria-hidden'],
      });
    }

    syncPollPower();
    runSync();

    const api = {
      version: opts.version || '1.0.0',
      codeHash: opts.codeHash || '',
      applyExternalConfig(rawCfg) {
        if (destroyed) return;
        const next = normalizeConfig(rawCfg, rigMod);
        if (JSON.stringify(next) === JSON.stringify(config)) return;
        config = next;
        if (!isEditingLayout) applyStageConfig(next);
        if (!settingsBackdrop.hidden) updateSettingsReadouts();
      },
      getStatus() {
        return {
          ok: !destroyed,
          attached: Boolean(stageEl && stageEl.isConnected),
          mascot: config.mascot,
          habitat: config.habitat,
          rainbow: config.rainbow,
          camp: lastCamp,
          streaming: lastRunning,
        };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearTimeout(pendingSaveTimer);
        clearTimeout(habitatReturnTimer);
        clearTimeout(syncTimer);
        if (syncRaf && isFn(W.cancelAnimationFrame)) W.cancelAnimationFrame(syncRaf);
        clearInterval(settingsPhaseTimer);
        clearInterval(pollTimer);
        try { domObserver?.disconnect?.(); } catch {}
        try { themeObserver?.disconnect?.(); } catch {}
        try { resizeObserver?.disconnect?.(); } catch {}
        D.removeEventListener('input', onDocInput, true);
        D.removeEventListener('pointerdown', onDocPointerDownCapture, true);
        if (isFn(host.onDocCopy)) D.removeEventListener('copy', onDocCopy, true);
        D.removeEventListener('visibilitychange', onVisibilityChange);
        W.removeEventListener('keydown', onWinKeyDown, true);
        W.removeEventListener('click', onWinClick, true);
        W.removeEventListener('contextmenu', onContextMenuCapture, true);
        W.removeEventListener('pointermove', onWinPointerMove);
        W.removeEventListener('pointerup', finishHabitatDrag);
        W.removeEventListener('pointercancel', finishHabitatDrag);
        W.removeEventListener('lostpointercapture', finishHabitatDrag);
        W.removeEventListener('resize', onWinResize);
        if (reducedMotionMq) {
          if (isFn(reducedMotionMq.removeEventListener)) reducedMotionMq.removeEventListener('change', onReducedMotionChange);
          else if (isFn(reducedMotionMq.removeListener)) reducedMotionMq.removeListener(onReducedMotionChange);
        }
        if (colorSchemeMq) {
          if (isFn(colorSchemeMq.removeEventListener)) colorSchemeMq.removeEventListener('change', onColorSchemeChange);
          else if (isFn(colorSchemeMq.removeListener)) colorSchemeMq.removeListener(onColorSchemeChange);
        }
        try { rig?.dispose?.(); } catch {}
        rig = null;
        if (stageEl) {
          stageEl.removeEventListener('pointerdown', onStagePointerDown);
          stageEl.removeEventListener('pointermove', onStageHoverMove);
          stageEl.remove();
          stageEl = null;
        }
        menuEl.remove();
        editorEl.remove();
        settingsBackdrop.remove();
        if (currentCard) {
          ra(currentCard, 'data-ag-pc-anchor');
          ra(currentCard, 'data-ag-pc-menu-open');
          currentCard = null;
        }
        host.onDestroyExtra?.(hostCtx);
        clearClearance();
        ra(D.documentElement, 'data-ag-pc-has-companion');
        ra(D.documentElement, 'data-ag-pc-layout-editing');
        ra(D.documentElement, THEME_ATTR);
        D.getElementById(STYLE_ID)?.remove();
        if (W[RUNTIME_KEY] === api) {
          try { delete W[RUNTIME_KEY]; } catch {}
        }
      },
    };

    W[RUNTIME_KEY] = api;
    return { ok: true, status: 'mounted', version: api.version };
  }

  root.__agPixelCompanionCore = {
    createRuntime: createPixelCompanionRuntime,
    isHiddenEl,
    qs, qa, cl, ga, ha, sa, ra, isFn,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
