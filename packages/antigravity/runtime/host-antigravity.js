/**
 * Pixel Companion — Google Antigravity 宿主适配层（轻量适配器）
 * 仅负责 Antigravity 特有的 DOM 识别、React Fiber 状态读取、弹窗避让与事件桥接；
 * 全部菜单、设置面板、主题自适应、默认布局编辑与物理引擎均由 shared/companion-ui.js 提供。
 */
(function (root) {
  'use strict';

  const W = typeof window !== 'undefined' ? window : root;
  const D = W?.document;
  if (!W || !D) return;

  const S_IB = '[data-testid="agent-input-box"]';
  const S_SUB = '[data-testid="subagent-tab-conversation"]';
  const S_RP = '[data-testid="running-items-panel"]';
  const TK_SEL = '[data-testid="interaction-takeover-card"], [data-testid="side-question-panel"]';
  const MODEL_PANEL_SEL = '[data-testid="model-selector-panel"]';
  const ZH_EFFORT_PAREN_RE = /\s*[（(]\s*(超高|极高|超深|高思考|中思考|低思考|极低|最低|深度思考|思考中?|中等|高|中|低|自动)\s*[)）]/g;

  function createAntigravityHost(core) {
    const { qs, qa, cl, ga, sa, ra, isFn, isHiddenEl } = core;

    let cachedStore = null;
    const getStore = () => {
      if (cachedStore) return cachedStore;
      const anchors = qa(D, '[data-testid="conversation-view"], [data-testid="agent-input-box"], [data-testid="conversation-row-sidebar"], [data-testid="home-greeting"]');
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
      const inputBox = cl(card, S_IB);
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

    const parseModelInfo = (btn) => {
      if (!btn) return null;
      const raw = ((btn.textContent || '') + ' ' + (ga(btn, 'aria-label') || '')).trim();
      if (!raw) return null;
      const norm = raw.replace(ZH_EFFORT_PAREN_RE, (_, t) =>
        t === '超高' || t === '极高' || t === '超深' ? ' (xhigh)'
        : t === '中' || t === '中等' || t === '中思考' ? ' (medium)'
        : t === '低' || t === '低思考' || t === '极低' || t === '最低' ? ' (low)'
        : t === '自动' ? ' (auto)' : ' (high)'
      ).toLowerCase();
      const base = raw.replace(ZH_EFFORT_PAREN_RE, '').toLowerCase();
      const isOrchestrator = /\borchestrator\b|编排|调度器/.test(base);
      let camp = 'gemini';
      if (/\bclaude\b|\banthropic\b|\bsonnet\b|\bopus\b|\bhaiku\b/.test(base)) camp = 'claude';
      else if (/\bdeepseek\b/.test(base)) camp = 'deepseek';
      else if (/\bgpt\b|\bopenai\b|\bo1\b|\bo3\b|\bo4\b|\bcodex\b/.test(base)) camp = 'gpt';
      let tier = 'medium';
      if (/\bxhigh\b|\bextra\b|超高|极高|超深/.test(norm)) tier = 'xhigh';
      else if (/\bhigh\b|\bmax\b|\bthinking\b|深度思考|高思考|思考|高/.test(norm)) tier = 'high';
      else if (/\blow\b|\blite\b|\bminimal\b|低思考|极低|最低|低/.test(norm)) tier = 'low';
      else if (/\bmedium\b|\bmed\b|中思考|中等|中/.test(norm)) tier = 'medium';
      else if (isOrchestrator) tier = 'auto';
      return { camp, tier, isOrchestrator, sig: `${camp}:${tier}:${isOrchestrator ? 1 : 0}:${base}` };
    };

    const isRunningPanelOpen = (el) =>
      ga(el, 'data-testid') === 'running-items-panel' && String(el.className || '').includes('grid-rows-[1fr]');

    const hasVisibleQueuedContent = (el, depth = 0) => {
      if (!el || depth > 4) return false;
      if (/(?:^|\s)ag-(?:cs|v2|prism|omni|pulse|pc)-/.test(`${el.className || ''} ${el.id || ''}`)) return false;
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
    };

    let lastModelSig = '';
    let lastOrch = null;
    let lastTier;
    let lastRunning = false;
    let runStartedAt = 0;
    let lastVialHighAt = 0;
    const seenChangedHeaders = new WeakSet();

    return {
      defaultCamp: 'gemini',
      themeAttr: 'data-ag-pc-theme',
      themeAttrsObserved: ['class', 'data-theme', 'data-ag-cs-theme'],
      domAttrsObserved: ['class', 'hidden', 'aria-hidden', 'data-testid', 'data-ag-cs-model-menu', 'data-ag-cs-has-crab'],

      findPrimaryCard() {
        const cards = qa(D, `${S_IB} .surface-composer-card`);
        return cards.find((c) => !cl(c, S_SUB)) || cards[0] || null;
      },

      syncClearanceAndPeek(card, ctx) {
        const ib = card && cl(card, S_IB);
        const html = D.documentElement;
        const prismOwnsCrab = ga(html, 'data-ag-cs-has-crab') === '1';
        const modelPanel = qs(D, MODEL_PANEL_SEL);
        if (modelPanel) sa(html, 'data-ag-pc-model-menu', '1');
        else ra(html, 'data-ag-pc-model-menu');
        if (!card || !ib) { ctx.clearClearance(); return false; }

        const menuOpen = Boolean(qs(ib, '[role="listbox"], [role="option"], [data-testid="slash-command-menu"]'));
        if (menuOpen) sa(ib, 'data-ag-pc-menu-open', '1');
        else ra(ib, 'data-ag-pc-menu-open');

        const nextQueued = new Set();
        const nextTakeover = new Set();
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
          if (hasVisibleQueuedContent(ibKids[i])) { nextQueued.add(ibKids[i]); break; }
        }
        const scope = cl(ib, '[data-testid="conversation-view"]') || D;
        let visibleTakeover = false;
        for (const tk of qa(scope, TK_SEL)) {
          if (cl(tk, S_SUB) || isHiddenEl(tk)) continue;
          visibleTakeover = true;
          nextTakeover.add(tk);
        }
        if (visibleTakeover) sa(html, 'data-ag-pc-takeover-open', '1');
        else ra(html, 'data-ag-pc-takeover-open');

        for (const el of Array.from(ctx.touchedClearanceEls)) {
          if (!nextQueued.has(el)) ra(el, 'data-ag-pc-queued');
          if (!nextTakeover.has(el)) ra(el, 'data-ag-pc-takeover');
          if (!nextQueued.has(el) && !nextTakeover.has(el)) ctx.touchedClearanceEls.delete(el);
        }
        if (!prismOwnsCrab) {
          for (const el of nextQueued) { sa(el, 'data-ag-pc-queued', '1'); ctx.touchedClearanceEls.add(el); }
          for (const el of nextTakeover) { sa(el, 'data-ag-pc-takeover', '1'); ctx.touchedClearanceEls.add(el); }
        }
        return Boolean(visibleTakeover || menuOpen || nextQueued.size > 0 || modelPanel || ga(html, 'data-ag-cs-model-menu') === '1');
      },

      syncState(primaryCard, shouldPeek, ctx) {
        const modelBtn = qs(primaryCard, '[data-testid="model-selector-trigger"]');
        const mInfo = parseModelInfo(modelBtn);
        let modelShifted = false;
        if (mInfo) {
          if (!lastModelSig) { lastModelSig = mInfo.sig; ctx.setLastCamp(mInfo.camp); }
          else if (mInfo.sig !== lastModelSig) { lastModelSig = mInfo.sig; ctx.setLastCamp(mInfo.camp); modelShifted = true; }
        }
        const isOrch = Boolean(mInfo?.isOrchestrator);
        const curTier = mInfo?.tier || 'medium';
        const streamTier = curTier === 'high' || curTier === 'xhigh' || isOrch ? 3 : 2;

        const activeInfo = readActiveInfo(primaryCard);
        const nowRunning = activeInfo.isRunning;
        const now = Date.now();
        if (nowRunning && !lastRunning) runStartedAt = now;
        else if (!nowRunning && lastRunning) {
          const elapsed = runStartedAt > 0 ? now - runStartedAt : 0;
          runStartedAt = 0;
          const hasErrDom = Boolean(qs(D, '[data-testid="error-message"], [data-testid="conversation-error"]'));
          if (activeInfo.hasError || hasErrDom) ctx.notifyMascot('streamDone', { error: true, durationMs: elapsed });
          else if (elapsed >= 15000) ctx.notifyMascot('aura-complete', { durationMs: elapsed });
          else if (elapsed >= 600) ctx.notifyMascot('complete', { durationMs: elapsed });
          const warnBar = qs(D, '#ag-prism-pulse-bar[data-pv-warn="1"]');
          if (warnBar && now - lastVialHighAt >= 600000) {
            lastVialHighAt = now;
            ctx.notifyMascot('vial-high', { fraction: 0.8 });
          }
        }
        lastRunning = nowRunning;
        ctx.setLastRunning(nowRunning);

        const rig = ctx.getRig();
        if (rig) {
          try {
            rig.setState?.({
              camp: ctx.getLastCamp(),
              streaming: nowRunning,
              streamTier,
              hasError: activeInfo.hasError,
              yieldMode: shouldPeek ? 'peek' : 'none',
              orchestrator: isOrch,
              reducedMotion: ctx.getReducedMotion(),
            });
          } catch {}
          if (modelShifted) ctx.notifyMascot('model-shift');
          if (lastOrch !== null && lastOrch !== isOrch) ctx.notifyMascot('orchestrator', { on: isOrch });
          lastOrch = isOrch;
          if (lastTier !== undefined && lastTier !== curTier && (curTier === 'high' || curTier === 'xhigh')) {
            ctx.notifyMascot('effort-tier', { tier: curTier });
          }
          lastTier = curTier;
        }

        let sawNewFileChange = false;
        for (const hdr of qa(D, '[data-testid="changed-files-header"], [data-testid="file-change-header"]')) {
          if (!seenChangedHeaders.has(hdr)) { seenChangedHeaders.add(hdr); sawNewFileChange = true; }
        }
        if (sawNewFileChange) ctx.notifyMascot('files-changed');
      },

      onDocInput(ev, ctx) {
        if (cl(ev.target, S_IB)) {
          const editable = cl(ev.target, '[contenteditable="true"]') || ev.target;
          try { ctx.getRig()?.onUserType?.(editable?.textContent || editable?.value || ''); } catch {}
        }
      },

      onWinKeyDown(ev, ctx) {
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey && !ev.isComposing && ev.keyCode !== 229 && cl(ev.target, `${S_IB} [contenteditable="true"]`)) {
          const slashMenu = qs(D, '[data-testid="slash-command-menu"]');
          if (slashMenu && (!slashMenu.getClientRects || slashMenu.getClientRects().length > 0)) return;
          const box = cl(ev.target, S_IB) || cl(ev.target, '.surface-composer-card');
          const editable = (box && qs(box, '[contenteditable="true"], textarea, input')) || ev.target;
          ctx.dispatchSlashOrSend(editable?.innerText ?? editable?.textContent ?? editable?.value ?? '');
          ctx.scheduleSync();
        }
      },

      onWinClick(ev, ctx) {
        const t = ev.target;
        const sendBtn = cl(t, '[data-testid="input-send-button"], [data-testid="send-button"]');
        if (sendBtn && !sendBtn.disabled) {
          const box = cl(sendBtn, S_IB) || cl(sendBtn, '.surface-composer-card');
          const editable = (box && qs(box, '[contenteditable="true"], textarea, input')) || sendBtn;
          ctx.dispatchSlashOrSend(editable?.innerText ?? editable?.textContent ?? editable?.value ?? '');
          ctx.scheduleSync();
        }
        const copyBtn = cl(t, '[data-ag-cs-icon-injected="copy-check"], pre button, button[aria-label*="Copy" i], button[aria-label*="复制"]');
        if (copyBtn && !copyBtn.disabled) ctx.notifyMascot('code-copied');
        if (cl(t, '#ag-prism-pulse-bar, #ag-pulse-status-bar')) ctx.notifyMascot('vial-opened');
      },
    };
  }

  root.__agPixelCompanionBoot = function (opts) {
    const core = root.__agPixelCompanionCore;
    if (!core || !D.body) return { ok: false, status: 'missing-core' };
    const isHost = Boolean(core.qs(D, '[data-testid="agent-input-box"], [data-testid="conversation-view"], .agy-home, .surface-composer-card'))
      || /\bantigravity\b/i.test(D.title || '');
    if (!isHost) return { ok: false, status: 'skipped-non-host' };
    return core.createRuntime(createAntigravityHost(core), opts);
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
