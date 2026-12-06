/**
 * Pixel Companion — DeepSeek Harness (DSH) 宿主适配层（轻量适配器）
 * 仅负责 DSH 特有的语义化 data-* DOM 识别、溢出裁切回退、弹窗避让与事件桥接；
 * 全部菜单、设置面板、主题自适应、默认布局编辑与物理引擎均由 shared/companion-ui.js 提供。
 */
(function (root) {
  'use strict';

  const W = typeof window !== 'undefined' ? window : root;
  const D = W?.document;
  if (!W || !D) return;

  const S_IB = '[data-composer-card]';
  const S_INPUT = '[data-composer-input]';
  const S_MENU = '[data-trigger-menu]';
  const S_QUEUE = '[data-queue-dock]';
  const S_CHANGED = '[data-changed-files], [data-changes-preview-path]';
  const TK_SEL = '[data-approval-key], [role="dialog"][aria-modal="true"]';
  const MODEL_PANEL_SEL = '[role="menu"], [data-trigger-menu]';
  const PHASE_SENDING = '[data-composer-input][data-phase="sending"], [data-composer-input][data-phase="submitting"], [data-composer-input][data-phase="adjudicating"]';
  const SEND_LABEL_RE = /^(?:发送消息|发送|Send message|Send|送信|メッセージを送信|Nachricht senden|Envoyer le message|Enviar mensagem|Отправить сообщение|Enviar mensaje)$/i;
  const COPY_LABEL_RE = /copy|复制|コピー|kopier|kopieren|copiar|copier|copi|копир/i;
  const ZH_EFFORT_PAREN_RE = /\s*[（(]\s*(超高|极高|超深|高思考|中思考|低思考|极低|最低|深度思考|思考中?|中等|高|中|低|自动)\s*[)）]/g;
  const EFFORT_TOKEN_RE = /(?:^|[\s·・|/,(])(xhigh|extra[\s-]?high|high|medium|med|low|minimal|auto)(?:$|[\s·・|/,)])/i;

  function parseTierLabel(text) {
    if (!text) return '';
    if (/\bxhigh\b|\bextra\b|超高|极高|超深/.test(text)) return 'xhigh';
    if (/\blow\b|\blite\b|\bminimal\b|低思考|极低|最低/.test(text)) return 'low';
    if (/\bmedium\b|\bmed\b|中思考|中等/.test(text)) return 'medium';
    if (/\bhigh\b|深度思考|高思考|高/.test(text)) return 'high';
    return '';
  }

  function createDshHost(core) {
    const { qs, qa, cl, ga, ha, sa, ra, isHiddenEl } = core;

    const parseModelInfo = (btn) => {
      if (!btn) return null;
      const providerEl = qs(btn, '[data-provider-id]');
      const providerId = (ga(providerEl, 'data-provider-id') || '').toLowerCase();
      const modelId = (ga(providerEl, 'data-model-id') || '').toLowerCase();
      const effortEl = qs(btn, '[data-effort], [data-reasoning-effort], [class*="effort" i]');
      const effortText = [ga(effortEl, 'data-effort'), ga(effortEl, 'data-reasoning-effort'), effortEl?.textContent]
        .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
      const raw = [ga(btn, 'title'), ga(btn, 'aria-label'), btn.textContent]
        .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      if (!raw && !providerId && !modelId) return null;

      const base = `${providerId} ${modelId} ${raw.replace(ZH_EFFORT_PAREN_RE, '')}`.toLowerCase();
      const isOrchestrator = /\borchestrator\b|编排|调度器|多智能体/.test(base);
      const idText = `${providerId} ${modelId}`;
      let camp = '';
      if (/\bdeepseek\b/.test(idText)) camp = 'deepseek';
      else if (/\bclaude\b|\banthropic\b/.test(idText)) camp = 'claude';
      else if (/\bgemini\b|\bgoogle\b/.test(idText)) camp = 'gemini';
      else if (/\bgpt\b|\bopenai\b|\bxai\b|\bgrok\b|\bqwen\b|\bkimi\b|\bmoonshot\b/.test(idText)) camp = 'gpt';
      if (!camp) {
        if (/\bdeepseek\b/.test(base)) camp = 'deepseek';
        else if (/\bclaude\b|\banthropic\b|\bsonnet\b|\bopus\b|\bhaiku\b/.test(base)) camp = 'claude';
        else if (/\bgemini\b|\bgoogle\b|\bantigravity\b|\bgemma\b/.test(base)) camp = 'gemini';
        else if (/\bgpt\b|\bopenai\b|\bo1\b|\bo3\b|\bo4\b|\bcodex\b|\bqwen\b|\bkimi\b|\bgrok\b/.test(base)) camp = 'gpt';
      }
      if (!camp) camp = 'deepseek';
      let tier = parseTierLabel(effortText) || parseTierLabel(raw) || '';
      if (!tier) {
        const m = EFFORT_TOKEN_RE.exec(raw) || EFFORT_TOKEN_RE.exec(base);
        if (m) tier = m[1] === 'minimal' ? 'low' : m[1] === 'extra-high' || m[1] === 'extra high' ? 'xhigh' : m[1] === 'med' ? 'medium' : m[1];
      }
      if (!tier) tier = isOrchestrator ? 'auto' : 'medium';
      return { camp, tier, isOrchestrator, sig: `${camp}:${tier}:${isOrchestrator ? 1 : 0}:${providerId}/${modelId}:${raw.slice(0, 64)}` };
    };

    const hasVisibleQueuedContent = (el, depth = 0) => {
      if (!el || depth > 4) return false;
      if (/(?:^|\s)ag-(?:cs|v2|prism|omni|pulse|pc)-/.test(`${el.className || ''} ${el.id || ''}`)) return false;
      if (isHiddenEl(el)) return false;
      if (ha(el, 'data-queue-dock') || ha(el, 'data-approval-key')) return true;
      const kids = Array.from(el.children || []);
      if (!kids.length) {
        return Boolean((el.textContent || '').trim()) || /^(?:IMG|SVG|CANVAS|INPUT|TEXTAREA|BUTTON)$/.test(el.tagName || '');
      }
      return Array.from(el.childNodes || []).some((n) => n?.nodeType === 3 && String(n.nodeValue || '').trim())
        || kids.some((k) => hasVisibleQueuedContent(k, depth + 1));
    };

    // 仅在卡片切换或尺寸变更时探测祖先裁切，消除流式输出期间的重复 reflow
    let cachedClipCard = null;
    let cachedClipped = false;
    const isStageClipped = (card, need, forceRecheck) => {
      if (!forceRecheck && cachedClipCard === card) return cachedClipped;
      cachedClipCard = card;
      cachedClipped = false;
      const cardRect = card.getBoundingClientRect();
      const needTop = cardRect.top - need;
      let node = card.parentElement;
      while (node && node !== D.documentElement) {
        const oy = W.getComputedStyle(node).overflowY;
        if (oy && oy !== 'visible' && node.getBoundingClientRect().top > needTop + 1) {
          cachedClipped = true;
          break;
        }
        node = node.parentElement;
      }
      return cachedClipped;
    };

    let lastModelSig = '';
    let lastOrch = null;
    let lastTier;
    let lastRunning = false;
    let runStartedAt = 0;
    let runSawError = false;
    const seenErrorNodes = new WeakSet();
    const seenChangedHeaders = new WeakSet();

    return {
      defaultCamp: 'deepseek',
      themeAttr: 'data-pc-theme',
      themeAttrsObserved: ['class', 'style', 'data-theme', 'data-color-scheme', 'data-ds-theme', 'data-ds-dark-theme', 'data-mode'],
      domAttrsObserved: [
        'class', 'hidden', 'aria-hidden',
        'data-phase', 'data-chat-running', 'data-streaming', 'data-holding',
        'data-trigger-menu', 'data-queue-dock', 'data-approval-key',
        'data-changed-files', 'data-changes-preview-path',
      ],

      findPrimaryCard() {
        const cards = qa(D, S_IB).filter((c) => !isHiddenEl(c));
        return cards[cards.length - 1] || null;
      },

      applyStageGeometry(card, stageEl, forceRecheck) {
        if (!stageEl || !card) return;
        const need = stageEl.offsetHeight || 270;
        if (!isStageClipped(card, need, forceRecheck)) {
          if (ha(stageEl, 'data-ag-pc-stage-mode')) {
            ra(stageEl, 'data-ag-pc-stage-mode');
            stageEl.style.position = stageEl.style.left = stageEl.style.right = stageEl.style.top = stageEl.style.bottom = stageEl.style.width = '';
          }
          return;
        }
        const r = card.getBoundingClientRect();
        if (!r.width) return;
        sa(stageEl, 'data-ag-pc-stage-mode', 'fixed');
        stageEl.style.position = 'fixed';
        stageEl.style.left = `${Math.round(r.left + 12)}px`;
        stageEl.style.width = `${Math.max(160, Math.round(r.width - 24))}px`;
        stageEl.style.right = 'auto';
        stageEl.style.bottom = 'auto';
        stageEl.style.top = `${Math.round(r.top - need + 3)}px`;
      },

      syncClearanceAndPeek(card, ctx) {
        const html = D.documentElement;
        const modelPanel = qs(D, MODEL_PANEL_SEL);
        if (modelPanel) sa(html, 'data-ag-pc-model-menu', '1');
        else ra(html, 'data-ag-pc-model-menu');
        if (!card) { ctx.clearClearance(); return false; }

        const menuOpen = Boolean(qs(D, S_MENU)) || Boolean(qs(card, '[role="listbox"]'));
        if (menuOpen) sa(card, 'data-ag-pc-menu-open', '1');
        else ra(card, 'data-ag-pc-menu-open');

        const nextQueued = new Set();
        const nextTakeover = new Set();
        for (const q of qa(D, S_QUEUE)) {
          if (!isHiddenEl(q) && hasVisibleQueuedContent(q)) nextQueued.add(q);
        }
        for (const tk of qa(D, TK_SEL)) {
          if (!isHiddenEl(tk)) nextTakeover.add(tk);
        }
        const visibleTakeover = nextTakeover.size > 0;
        if (visibleTakeover) sa(html, 'data-ag-pc-takeover-open', '1');
        else ra(html, 'data-ag-pc-takeover-open');

        for (const el of Array.from(ctx.touchedClearanceEls)) {
          if (!nextQueued.has(el)) ra(el, 'data-ag-pc-queued');
          if (!nextTakeover.has(el)) ra(el, 'data-ag-pc-takeover');
          if (!nextQueued.has(el) && !nextTakeover.has(el)) ctx.touchedClearanceEls.delete(el);
        }
        for (const el of nextQueued) { sa(el, 'data-ag-pc-queued', '1'); ctx.touchedClearanceEls.add(el); }
        for (const el of nextTakeover) { sa(el, 'data-ag-pc-takeover', '1'); ctx.touchedClearanceEls.add(el); }
        return Boolean(visibleTakeover || menuOpen || nextQueued.size > 0 || modelPanel);
      },

      syncState(primaryCard, shouldPeek, ctx) {
        const modelEl = primaryCard && qs(primaryCard, '[data-provider-id], [data-model-id]');
        const modelBtn = modelEl ? cl(modelEl, 'button') || modelEl : null;
        const mInfo = parseModelInfo(modelBtn);
        let modelShifted = false;
        if (mInfo) {
          if (!lastModelSig) { lastModelSig = mInfo.sig; ctx.setLastCamp(mInfo.camp); }
          else if (mInfo.sig !== lastModelSig) { lastModelSig = mInfo.sig; ctx.setLastCamp(mInfo.camp); modelShifted = true; }
        }
        const isOrch = Boolean(mInfo?.isOrchestrator);
        const curTier = mInfo?.tier || lastTier || 'medium';
        const streamTier = curTier === 'high' || curTier === 'xhigh' || isOrch ? 3 : 2;

        const nowRunning = Boolean(
          qs(D, '[data-chat-running]:not([data-holding])') ||
          qs(D, '[data-streaming]') ||
          (primaryCard && qs(primaryCard, PHASE_SENDING)) ||
          qs(D, PHASE_SENDING)
        );
        const hasError = Boolean(qs(D, '[data-chat-error], [data-conversation-scroll] [data-error], [role="alert"][data-error]'));
        const now = Date.now();
        if (nowRunning) {
          for (const node of qa(D, '[data-conversation-scroll] [data-error], [data-chat-error]')) {
            if (!seenErrorNodes.has(node)) { seenErrorNodes.add(node); runSawError = true; }
          }
        }
        if (nowRunning && !lastRunning) { runStartedAt = now; runSawError = false; }
        else if (!nowRunning && lastRunning) {
          const elapsed = runStartedAt > 0 ? now - runStartedAt : 0;
          runStartedAt = 0;
          if (runSawError || hasError) ctx.notifyMascot('streamDone', { error: true, durationMs: elapsed });
          else if (elapsed >= 15000) ctx.notifyMascot('aura-complete', { durationMs: elapsed });
          else if (elapsed >= 600) ctx.notifyMascot('complete', { durationMs: elapsed });
          runSawError = false;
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
              hasError,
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
        for (const hdr of qa(D, S_CHANGED)) {
          if (!seenChangedHeaders.has(hdr)) { seenChangedHeaders.add(hdr); sawNewFileChange = true; }
        }
        if (sawNewFileChange) ctx.notifyMascot('files-changed');
      },

      onDocInput(ev, ctx) {
        if (cl(ev.target, S_IB)) {
          const editable = cl(ev.target, S_INPUT) || ev.target;
          try { ctx.getRig()?.onUserType?.(editable?.innerText ?? editable?.textContent ?? ''); } catch {}
        }
      },

      onWinKeyDown(ev, ctx) {
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey && !ev.isComposing && ev.keyCode !== 229 && cl(ev.target, S_INPUT)) {
          const slashMenu = qs(D, S_MENU);
          if (slashMenu && (!slashMenu.getClientRects || slashMenu.getClientRects().length > 0)) return;
          const box = cl(ev.target, S_IB);
          const editable = (box && qs(box, S_INPUT)) || cl(ev.target, S_INPUT);
          ctx.dispatchSlashOrSend(editable?.innerText ?? editable?.textContent ?? '');
          ctx.scheduleSync();
        }
      },

      onWinClick(ev, ctx) {
        const t = ev.target;
        const btn = cl(t, 'button');
        if (btn && !btn.disabled && cl(btn, S_IB)) {
          const label = `${ga(btn, 'aria-label') || ''} ${ga(btn, 'title') || ''}`.trim();
          if (SEND_LABEL_RE.test(label) || ha(btn, 'data-sending')) {
            if (!ha(btn, 'data-sending')) {
              const box = cl(btn, S_IB);
              const editable = (box && qs(box, S_INPUT)) || cl(btn, S_INPUT);
              ctx.dispatchSlashOrSend(editable?.innerText ?? editable?.textContent ?? '');
            }
            ctx.scheduleSync();
            return;
          }
        }
        const copyBtn = cl(t, 'pre button, button[aria-label]');
        if (copyBtn && !copyBtn.disabled) {
          const label = `${ga(copyBtn, 'aria-label') || ''} ${ga(copyBtn, 'title') || ''} ${copyBtn.textContent || ''}`.trim();
          if (COPY_LABEL_RE.test(label) && cl(copyBtn, 'pre, [data-code-block], [data-message-bubble]')) {
            ctx.notifyMascot('code-copied');
          }
        }
      },

      onDocCopy(ctx) {
        const sel = String(W.getSelection?.()?.toString?.() || '').trim();
        if (!sel || sel.length < 8) return;
        const anchor = W.getSelection?.()?.anchorNode;
        const anchorEl = anchor?.nodeType === 1 ? anchor : anchor?.parentElement;
        if (anchorEl && cl(anchorEl, 'pre, [data-code-block], [data-message-bubble]')) ctx.notifyMascot('code-copied');
      },

      onDestroyExtra(ctx) {
        for (const el of qa(D, '[data-ag-pc-menu-open], [data-ag-pc-anchor], [data-ag-pc-queued], [data-ag-pc-takeover]')) {
          ra(el, 'data-ag-pc-menu-open');
          ra(el, 'data-ag-pc-anchor');
          ra(el, 'data-ag-pc-queued');
          ra(el, 'data-ag-pc-takeover');
        }
      },
    };
  }

  root.__agPixelCompanionBoot = function (opts) {
    const core = root.__agPixelCompanionCore;
    if (!core || !D.body || !core.qs(D, S_IB)) return { ok: false, status: 'skipped-non-host' };
    return core.createRuntime(createDshHost(core), opts);
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
