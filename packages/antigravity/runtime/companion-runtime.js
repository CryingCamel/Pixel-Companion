/**
 * Pixel Companion 运行时（Antigravity 适配版）
 * - 完整保留 Codex Pixel Companion 全部角色形象、逐只外观/动作/特效配置、右键菜单、默认布局编辑与自由漫游物理
 * - 深度接入 Antigravity 聊天框实时联动：主输入框锚定、模型阵营识别与交接、流式输出/完成/长任务/报错、打字反应、
 *   斜杠命令主题小剧场、代码复制、文件变更、上下文水位、流光反射及弹出层 peek 避让
 * - 与 Obsidian Prism 零冲突共存（完全独立命名空间，不污染 __agDualMascotRig）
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

  /**
   * 判定当前页面是否为真正的 Antigravity 工作台/会话页面
   */
  function isAntigravityHostDom() {
    if (!D.body) return false;
    if (qs(D, '[data-testid="agent-input-box"], [data-testid="conversation-view"], .agy-home, .surface-composer-card')) {
      return true;
    }
    if (/\bantigravity\b/i.test(D.title || '')) return true;
    return false;
  }

  /**
   * 解析主输入框模型按钮文案 -> 阵营 camp (claude/gemini/gpt/deepseek) + 思考档位 tier + 编排器标志
   */
  const ZH_EFFORT_PAREN_RE = /\s*[（(]\s*(超高|极高|超深|高思考|中思考|低思考|极低|最低|深度思考|思考中?|中等|高|中|低|自动)\s*[)）]/g;
  function parseModelInfo(btn) {
    if (!btn) return null;
    const raw = ((btn.textContent || '') + ' ' + (ga(btn, 'aria-label') || '')).trim();
    if (!raw) return null;
    const norm = raw
      .replace(ZH_EFFORT_PAREN_RE, (_, t) =>
        t === '超高' || t === '极高' || t === '超深' ? ' (xhigh)'
        : t === '中' || t === '中等' || t === '中思考' ? ' (medium)'
        : t === '低' || t === '低思考' || t === '极低' || t === '最低' ? ' (low)'
        : t === '自动' ? ' (auto)'
        : ' (high)'
      )
      .toLowerCase();
    const base = raw.replace(ZH_EFFORT_PAREN_RE, '').toLowerCase();
    const isOrchestrator = /\borchestrator\b|编排|调度器/.test(base);

    let camp = 'gemini';
    if (/\bclaude\b|\banthropic\b|\bsonnet\b|\bopus\b|\bhaiku\b/.test(base)) camp = 'claude';
    else if (/\bdeepseek\b/.test(base)) camp = 'deepseek';
    else if (/\bgpt\b|\bopenai\b|\bo1\b|\bo3\b|\bo4\b|\bcodex\b/.test(base)) camp = 'gpt';
    else camp = 'gemini';

    let tier = 'medium';
    if (/\bxhigh\b|\bextra\b|超高|极高|超深/.test(norm)) tier = 'xhigh';
    else if (/\bhigh\b|\bmax\b|\bthinking\b|深度思考|高思考|思考|高/.test(norm)) tier = 'high';
    else if (/\blow\b|\blite\b|\bminimal\b|低思考|极低|最低|低/.test(norm)) tier = 'low';
    else if (/\bmedium\b|\bmed\b|中思考|中等|中/.test(norm)) tier = 'medium';
    else if (isOrchestrator) tier = 'auto';

    return { camp, tier, isOrchestrator, sig: `${camp}:${tier}:${isOrchestrator ? 1 : 0}:${base}` };
  }

  /**
   * 尝试从 Antigravity React Fiber 读取全局 Store，用于精准判断流式任务与错误状态
   */
  function createFiberBridge() {
    let cachedStore = null;
    const getStore = () => {
      if (cachedStore) return cachedStore;
      const anchors = qa(
        D,
        '[data-testid="conversation-view"], [data-testid="agent-input-box"], [data-testid="conversation-row-sidebar"], [data-testid="home-greeting"]'
      );
      for (const el of anchors) {
        const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        for (let f = key && el[key]; f && !cachedStore; f = f.return) {
          const p = f.memoizedProps;
          if (isFn(p?.store?.getState)) { cachedStore = p.store; break; }
          for (let d = f.dependencies?.firstContext; d; d = d.next) {
            const v = d.memoizedValue;
            if (v && typeof v === 'object' && isFn(v.store?.getState)) { cachedStore = v.store; break; }
          }
        }
        if (cachedStore) break;
      }
      return cachedStore;
    };

    const resolveCascadeId = (inputBox) => {
      const cv = inputBox ? cl(inputBox, '[data-testid="conversation-view"]') : qs(D, '[data-testid="conversation-view"]');
      if (inputBox && !cv && cl(inputBox, '.agy-home')) return '';
      const attrId = ga(cv, 'data-cascade-id');
      if (attrId && attrId !== 'conversation') return attrId;
      const m = (W.location?.pathname || '').match(/\/c\/([0-9a-f-]{36})/i);
      if (m) return m[1];
      const st = getStore()?.getState?.();
      const cs = st?.conversation?.convoState;
      if (cs?.type === 'active' && typeof cs.cascadeId === 'string') return cs.cascadeId;
      if (cs?.type === 'subagent' && typeof cs.childConversationId === 'string') return cs.childConversationId;
      return '';
    };

    const readActiveInfo = (card) => {
      if (!card) return { isRunning: false, hasError: false, cascadeId: '' };
      const inputBox = cl(card, '[data-testid="agent-input-box"]');
      const cascadeId = resolveCascadeId(inputBox);
      let isRunning = Boolean(qs(card, '[data-testid="input-cancel-button"], [data-testid="stop-button"]'));
      let hasError = false;
      if (cascadeId) {
        try {
          const st = getStore()?.getState?.();
          const sums = st?.trajectorySummaries?.summaries || st?.cascadeTrajectorySummaries || {};
          const entry = sums[cascadeId];
          const sum = entry?.summary || entry || {};
          if (sum.notFullyIdle || sum.hasActivity || sum.status === 2 || sum.hasRunningSubagents) isRunning = true;
          if (sum.status === 3 || sum.hasError) hasError = true;
        } catch {}
      }
      return { isRunning, hasError, cascadeId };
    };

    return { readActiveInfo };
  }

  /**
   * 侧边栏/输入卡片遮挡与避让判定（兼容 Obsidian Prism 避让规则）
   */
  const S_IB = '[data-testid="agent-input-box"]';
  const S_SUB = '[data-testid="subagent-tab-conversation"]';
  const S_RP = '[data-testid="running-items-panel"]';
  const TK_SEL = '[data-testid="interaction-takeover-card"], [data-testid="side-question-panel"]';
  const MODEL_PANEL_SEL = '[data-testid="model-selector-panel"]';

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

  function isRunningPanelOpen(el) {
    return ga(el, 'data-testid') === 'running-items-panel' && String(el.className || '').includes('grid-rows-[1fr]');
  }

  function hasVisibleQueuedContent(el, depth = 0) {
    if (!el || depth > 4) return false;
    const tagCls = `${el.className || ''} ${el.id || ''}`;
    if (/(?:^|\s)ag-(?:cs|v2|prism|omni|pulse|pc)-/.test(tagCls)) return false;
    if (isHiddenEl(el)) {
      const rp = qs(el, S_RP);
      return Boolean(rp && isRunningPanelOpen(rp) && !isHiddenEl(rp));
    }
    const tid = ga(el, 'data-testid');
    if (tid === 'running-items-panel') return isRunningPanelOpen(el);
    if (tid === 'queued-messages-card') return true;
    const kids = Array.from(el.children || []);
    if (!kids.length) {
      return Boolean((el.textContent || '').trim()) || /^(?:IMG|SVG|CANVAS|INPUT|TEXTAREA|BUTTON)$/.test(el.tagName || '');
    }
    return Array.from(el.childNodes || []).some((n) => n?.nodeType === 3 && String(n.nodeValue || '').trim())
      || kids.some((k) => hasVisibleQueuedContent(k, depth + 1));
  }

  /**
   * 创建并挂载完整 Pixel Companion 实例
   */
  function bootPixelCompanion(opts = {}) {
    const rigMod = opts.rigMod || root.__agPixelCompanionRig;
    if (!rigMod || !isFn(rigMod.mountDualMascotStage)) {
      return { ok: false, status: 'missing-rig' };
    }

    // 热替换已有实例
    try { W[RUNTIME_KEY]?.destroy?.(); } catch {}

    // 注入样式表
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
    let syncScheduled = false;
    let isEditingLayout = false;

    // 聊天框联动状态追踪
    const fiberBridge = createFiberBridge();
    let lastModelSig = '';
    let lastCamp = 'gemini';
    let lastOrch = null;
    let lastTier = undefined;
    let lastRunning = false;
    let runStartedAt = 0;
    let lastActivityAt = 0;
    let lastSlashAt = 0;
    let lastSlashCmd = '';
    let lastVialHighAt = 0;
    let seenChangedHeaders = new WeakSet();
    const touchedClearanceEls = new Set();

    // 监听 prefers-reduced-motion 与客户端亮暗主题
    const reducedMotionMq = isFn(W.matchMedia) ? W.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const colorSchemeMq = isFn(W.matchMedia) ? W.matchMedia('(prefers-color-scheme: dark)') : null;
    let reducedMotion = Boolean(reducedMotionMq?.matches);

    const detectClientTheme = () => {
      for (const el of [D.body, D.documentElement]) {
        const clist = el?.classList;
        if (!clist) continue;
        if (clist.contains('theme-light') || clist.contains('light-theme') || clist.contains('vscode-light') || clist.contains('light')) return 'light';
        if (clist.contains('theme-dark') || clist.contains('dark-theme') || clist.contains('vscode-dark') || clist.contains('dark')) return 'dark';
      }
      const prismTheme = ga(D.documentElement, 'data-ag-cs-theme') || ga(D.documentElement, 'data-theme') || ga(D.body, 'data-theme');
      if (prismTheme === 'light' || prismTheme === 'dark') return prismTheme;
      try {
        const bg = W.getComputedStyle?.(D.body)?.backgroundColor || '';
        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
        if (m) {
          const lum = 0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3]);
          return lum < 128 ? 'dark' : 'light';
        }
      } catch {}
      return colorSchemeMq?.matches ? 'dark' : 'light';
    };

    const syncThemeAttr = () => {
      const theme = detectClientTheme();
      sa(D.documentElement, 'data-ag-pc-theme', theme);
      return theme;
    };
    syncThemeAttr();

    // ── Sidecar 配置持久化桥 ──────────────────────────────────────────
    let pendingSaveTimer = 0;
    const persistConfigToSidecar = (nextCfg) => {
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
      pendingSaveTimer = setTimeout(() => persistConfigToSidecar(next), 30);
      return next;
    };

    // ── 挂载选项与摆件定位（100% 保留 Codex Pixel Companion 行为） ──────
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
          try { rig.refreshBehavior?.(); } catch {}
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

    // ── Antigravity 聊天框挂载、避让与实时联动 ──────────────────────────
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

    const syncClearanceAndPeek = (card) => {
      const ib = card && cl(card, S_IB);
      const html = D.documentElement;
      const prismOwnsCrab = ga(html, 'data-ag-cs-has-crab') === '1';

      // 检查模型面板
      const modelPanel = qs(D, MODEL_PANEL_SEL);
      if (modelPanel) sa(html, 'data-ag-pc-model-menu', '1');
      else ra(html, 'data-ag-pc-model-menu');

      if (!card || !ib) {
        clearClearance();
        return false;
      }

      const menuOpen = Boolean(qs(ib, '[role="listbox"], [role="option"], [data-testid="slash-command-menu"]'));
      if (menuOpen) sa(ib, 'data-ag-pc-menu-open', '1');
      else ra(ib, 'data-ag-pc-menu-open');

      // 清理上一轮不再可见的卡片标记
      const nextQueued = new Set();
      const nextTakeover = new Set();

      // 检查输入框上方排队卡片与展开的运行项面板
      const shell = cl(card, '#antigravity\\.agentSidePanelInputBox') || card.parentElement;
      if (shell && shell !== ib) {
        for (const ch of shell.children || []) {
          if (ch === card) break;
          const rp = ga(ch, 'data-testid') === 'running-items-panel' ? ch : qs(ch, S_RP);
          if (rp && isRunningPanelOpen(rp) && !isHiddenEl(ch) && !isHiddenEl(rp)) {
            nextQueued.add(ch);
            break;
          }
        }
      }
      let stopNode = shell && shell !== ib ? shell : card;
      while (stopNode?.parentElement && stopNode.parentElement !== ib) stopNode = stopNode.parentElement;
      const ibKids = Array.from(ib.children || []);
      for (let i = ibKids.indexOf(stopNode) - 1; i >= 0; i--) {
        if (hasVisibleQueuedContent(ibKids[i])) {
          nextQueued.add(ibKids[i]);
          break;
        }
      }

      // 检查决策接管卡片 / side-question-panel
      const scope = cl(ib, '[data-testid="conversation-view"]') || D;
      let visibleTakeover = false;
      for (const tk of qa(scope, TK_SEL)) {
        if (cl(tk, S_SUB) || isHiddenEl(tk)) continue;
        visibleTakeover = true;
        nextTakeover.add(tk);
      }

      if (visibleTakeover) sa(html, 'data-ag-pc-takeover-open', '1');
      else ra(html, 'data-ag-pc-takeover-open');

      // 若 Obsidian Prism 自身未开启宠物，由本插件施加 margin-bottom 避让
      for (const el of Array.from(touchedClearanceEls)) {
        if (!nextQueued.has(el)) ra(el, 'data-ag-pc-queued');
        if (!nextTakeover.has(el)) ra(el, 'data-ag-pc-takeover');
        if (!nextQueued.has(el) && !nextTakeover.has(el)) touchedClearanceEls.delete(el);
      }
      if (!prismOwnsCrab) {
        for (const el of nextQueued) { sa(el, 'data-ag-pc-queued', '1'); touchedClearanceEls.add(el); }
        for (const el of nextTakeover) { sa(el, 'data-ag-pc-takeover', '1'); touchedClearanceEls.add(el); }
      }

      return Boolean(
        visibleTakeover ||
        menuOpen ||
        nextQueued.size > 0 ||
        modelPanel ||
        ga(html, 'data-ag-cs-model-menu') === '1'
      );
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
        resizeObserver = new ResizeObserver(() => {
          try { rig?.refreshPlacement?.(); } catch {}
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
      return true;
    };

    const syncAll = () => {
      syncScheduled = false;
      if (destroyed) return;
      syncThemeAttr();

      const cards = qa(D, `${S_IB} .surface-composer-card`);
      const primaryCard = cards.find((c) => !cl(c, S_SUB)) || cards[0] || null;
      if (!ensureStageAttached(primaryCard)) {
        clearClearance();
        return;
      }

      // 1) 避让与探头状态
      const shouldPeek = !isEditingLayout && syncClearanceAndPeek(primaryCard);
      if (shouldPeek) sa(stageEl, 'data-ag-pc-peek', '1');
      else ra(stageEl, 'data-ag-pc-peek');

      // 2) 模型阵营 & 档位识别
      const modelBtn = qs(primaryCard, '[data-testid="model-selector-trigger"]');
      const mInfo = parseModelInfo(modelBtn);
      let modelShifted = false;
      if (mInfo) {
        if (!lastModelSig) {
          lastModelSig = mInfo.sig;
          lastCamp = mInfo.camp;
        } else if (mInfo.sig !== lastModelSig) {
          lastModelSig = mInfo.sig;
          lastCamp = mInfo.camp;
          modelShifted = true;
        }
      }
      const isOrch = Boolean(mInfo?.isOrchestrator);
      const curTier = mInfo?.tier || 'medium';
      const streamTier = curTier === 'high' || curTier === 'xhigh' || isOrch ? 3 : 2;

      // 3) 流式任务运行状态与完成/错误检测
      const activeInfo = fiberBridge.readActiveInfo(primaryCard);
      const nowRunning = activeInfo.isRunning;
      const now = Date.now();
      if (nowRunning && !lastRunning) {
        runStartedAt = now;
      } else if (!nowRunning && lastRunning) {
        const elapsed = runStartedAt > 0 ? now - runStartedAt : 0;
        runStartedAt = 0;
        const hasErrDom = Boolean(qs(D, '[data-testid="error-message"], [data-testid="conversation-error"]'));
        if (activeInfo.hasError || hasErrDom) {
          notifyMascot('streamDone', { error: true, durationMs: elapsed });
        } else if (elapsed >= 15000) {
          notifyMascot('aura-complete', { durationMs: elapsed });
        } else if (elapsed >= 600) {
          notifyMascot('complete', { durationMs: elapsed });
        }
        // 检测 Obsidian Prism 脉搏条高上下文警戒
        const warnBar = qs(D, '#ag-prism-pulse-bar[data-pv-warn="1"]');
        if (warnBar && now - lastVialHighAt >= 600000) {
          lastVialHighAt = now;
          notifyMascot('vial-high', { fraction: 0.8 });
        }
      }
      lastRunning = nowRunning;

      // 4) 同步状态到 rig
      if (rig) {
        mountOptions.camp = lastCamp;
        try {
          rig.setState?.({
            camp: lastCamp,
            streaming: nowRunning,
            streamTier,
            hasError: activeInfo.hasError,
            yieldMode: shouldPeek ? 'peek' : 'none',
            orchestrator: isOrch,
            reducedMotion,
          });
        } catch {}
        if (modelShifted) notifyMascot('model-shift');
        if (lastOrch !== null && lastOrch !== isOrch) notifyMascot('orchestrator', { on: isOrch });
        lastOrch = isOrch;
        if (lastTier !== undefined && lastTier !== curTier && (curTier === 'high' || curTier === 'xhigh')) {
          notifyMascot('effort-tier', { tier: curTier });
        }
        lastTier = curTier;
      }

      // 5) 检测新出现的文件更改卡片
      let sawNewFileChange = false;
      for (const hdr of qa(D, '[data-testid="changed-files-header"], [data-testid="file-change-header"]')) {
        if (!seenChangedHeaders.has(hdr)) {
          seenChangedHeaders.add(hdr);
          sawNewFileChange = true;
        }
      }
      if (sawNewFileChange) notifyMascot('files-changed');
    };

    const scheduleSync = () => {
      if (destroyed || syncScheduled) return;
      syncScheduled = true;
      W.requestAnimationFrame(syncAll);
    };

    // ── 聊天框交互事件绑定（打字/发送/斜杠命令/复制/右键/唤醒） ─────────
    const SLASH_CMD_RE = /^\/(plan|goal|boost|teamwork|swarm|browser|compact|schedule|grill-me|learn)(?:\s|$)/i;
    const dispatchComposerSubmit = (scopeEl) => {
      const box = cl(scopeEl, S_IB) || cl(scopeEl, '.surface-composer-card');
      const editable = (box && qs(box, '[contenteditable="true"], textarea, input')) || scopeEl;
      const text = String(editable?.innerText ?? editable?.textContent ?? editable?.value ?? '').trim();
      const m = SLASH_CMD_RE.exec(text);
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
    };

    const onDocInput = (ev) => {
      if (destroyed || !ev?.target) return;
      if (cl(ev.target, S_IB)) {
        const editable = cl(ev.target, '[contenteditable="true"]') || ev.target;
        try { rig?.onUserType?.(editable?.textContent || editable?.value || ''); } catch {}
      }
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
      if (
        ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey &&
        !ev.isComposing && ev.keyCode !== 229 &&
        cl(ev.target, `${S_IB} [contenteditable="true"]`)
      ) {
        const slashMenu = qs(D, '[data-testid="slash-command-menu"]');
        if (slashMenu && (!slashMenu.getClientRects || slashMenu.getClientRects().length > 0)) return;
        dispatchComposerSubmit(ev.target);
        scheduleSync();
      }
    };

    const onWinClick = (ev) => {
      if (destroyed || !ev?.target?.closest) return;
      const t = ev.target;
      if (cl(t, `#${MENU_ID}, #${EDITOR_ID}, #${SETTINGS_BACKDROP_ID}`)) return;

      const sendBtn = cl(t, '[data-testid="input-send-button"], [data-testid="send-button"]');
      if (sendBtn && !sendBtn.disabled) {
        dispatchComposerSubmit(sendBtn);
        scheduleSync();
      }
      const copyBtn = cl(t, '[data-ag-cs-icon-injected="copy-check"], pre button, button[aria-label*="Copy" i], button[aria-label*="复制"]');
      if (copyBtn && !copyBtn.disabled) {
        notifyMascot('code-copied');
      }
      if (cl(t, '#ag-prism-pulse-bar, #ag-pulse-status-bar')) {
        notifyMascot('vial-opened');
      }
    };

    const onDocPointerDownCapture = (ev) => {
      if (destroyed) return;
      if (!menuEl.hidden) {
        const insideMenu = Boolean(cl(ev.target, `#${MENU_ID}`));
        const onActorRightClick = ev.button === 2 && Boolean(stageEl && stageEl.contains(ev.target) && cl(ev.target, ACTOR_SEL));
        if (!insideMenu && !onActorRightClick) {
          closeMenu();
        }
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
      scheduleSync();
    };

    const onReducedMotionChange = (ev) => {
      reducedMotion = Boolean(ev?.matches);
      mountOptions.reducedMotion = reducedMotion;
      try { rig?.setState?.({ reducedMotion }); } catch {}
    };
    const onColorSchemeChange = () => { syncThemeAttr(); };

    // 绑定全局事件
    D.addEventListener('input', onDocInput, true);
    D.addEventListener('pointerdown', onDocPointerDownCapture, true);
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

    // 监听 DOM 与主题变化（跳过自身节点改动，防止循环触发）
    let themeObserver = null;
    themeObserver = new MutationObserver(() => { syncThemeAttr(); });
    themeObserver.observe(D.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-ag-cs-theme'] });
    if (D.body) {
      themeObserver.observe(D.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    }
    domObserver = new MutationObserver((records) => {
      for (const rec of records) {
        const tgt = rec.target;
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
        attributeFilter: ['class', 'hidden', 'aria-hidden', 'data-testid', 'data-ag-cs-model-menu', 'data-ag-cs-has-crab'],
      });
    }

    pollTimer = setInterval(syncAll, 1500);
    syncAll();

    // ── 对外控制与卸载 API ──────────────────────────────────────────────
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
        clearInterval(settingsPhaseTimer);
        clearInterval(pollTimer);
        try { domObserver?.disconnect?.(); } catch {}
        try { themeObserver?.disconnect?.(); } catch {}
        try { resizeObserver?.disconnect?.(); } catch {}
        D.removeEventListener('input', onDocInput, true);
        D.removeEventListener('pointerdown', onDocPointerDownCapture, true);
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
          stageEl.remove();
          stageEl = null;
        }
        menuEl.remove();
        editorEl.remove();
        settingsBackdrop.remove();
        if (currentCard) {
          ra(currentCard, 'data-ag-pc-anchor');
          currentCard = null;
        }
        clearClearance();
        ra(D.documentElement, 'data-ag-pc-has-companion');
        ra(D.documentElement, 'data-ag-pc-layout-editing');
        ra(D.documentElement, 'data-ag-pc-theme');
        D.getElementById(STYLE_ID)?.remove();
        if (W[RUNTIME_KEY] === api) {
          try { delete W[RUNTIME_KEY]; } catch {}
        }
      },
    };

    W[RUNTIME_KEY] = api;
    return { ok: true, status: 'mounted', version: api.version };
  }

  root.__agPixelCompanionBoot = function (opts) {
    if (!isAntigravityHostDom()) {
      return { ok: false, status: 'skipped-non-host' };
    }
    return bootPixelCompanion(opts);
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
