// SPDX-License-Identifier: GPL-3.0-only
const DEFAULT_HTTP_BASE = 'http://127.0.0.1:23001';
const FILE_TOOL_RE = /\b(?:write_file|edit_file|replace_file_content|multi_replace_file_content|apply_patch|edit|write|multiedit|edithashline|notebook_edit)\b/i;

function resolveServerBase() {
  const raw = (process.env.ALMA_SERVER_URL || DEFAULT_HTTP_BASE).trim().replace(/\/+$/, '');
  const wsBase = raw.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  return { httpBase: raw, wsBase };
}

function splitModelId(rawModel) {
  if (typeof rawModel !== 'string' || !rawModel.trim()) {
    return { providerID: '', modelID: '' };
  }
  const idx = rawModel.indexOf(':');
  if (idx > 0) {
    return {
      providerID: rawModel.slice(0, idx).trim(),
      modelID: rawModel.slice(idx + 1).trim(),
    };
  }
  return { providerID: '', modelID: rawModel.trim() };
}

function extractUserText(msg) {
  if (!msg || typeof msg !== 'object') return '';
  if (typeof msg.content === 'string') return msg.content;
  if (typeof msg.text === 'string') return msg.text;
  const parts = Array.isArray(msg.parts) ? msg.parts : (Array.isArray(msg.message?.parts) ? msg.message.parts : []);
  const texts = parts
    .filter((p) => p && (p.type === 'text' || typeof p.text === 'string') && typeof p.text === 'string')
    .map((p) => p.text);
  return texts.join('\n').trim();
}

function extractThreadId(data) {
  if (!data || typeof data !== 'object') return null;
  if (typeof data.threadId === 'string' && data.threadId) return data.threadId;
  if (typeof data.id === 'string' && data.id) return data.id;
  if (typeof data.context?.threadId === 'string' && data.context.threadId) return data.context.threadId;
  if (typeof data.message?.threadId === 'string' && data.message.threadId) return data.message.threadId;
  return null;
}

function createAlmaBridge({ onStateChange, onNotify, onModelHint, onThemeHint }) {
  let stopped = false;
  let threadsConnected = false;
  let threadsWs = null;
  let settingsWs = null;
  let threadsReconnectTimer = null;
  let settingsReconnectTimer = null;
  let threadsReconnectAttempts = 0;
  let settingsReconnectAttempts = 0;
  let lastErrorTimer = null;
  let orchClearTimer = null;
  let lastThreadsHydrateAt = 0;

  let activeThreadTitle = null;
  let activeThreadId = null;
  let lastTheme = null; // 'dark' | 'light' | null (system / unknown)
  let orchestratorUntil = 0;

  const threadsById = new Map(); // id -> { id, title, model, reasoningEffort, isGenerating, updatedAt }
  const runningThreads = new Map(); // id -> { startedAt }
  const threadErrors = new Map(); // id -> expiresAt

  let lastFileNotifyAt = 0;
  let lastPlanNotifyAt = 0;
  let lastGoalNotifyAt = 0;
  let lastTeamNotifyAt = 0;
  let lastCompactNotifyAt = 0;

  function emitState() {
    if (!stopped) onStateChange?.();
  }

  function scheduleErrorClear(delayMs = 5200) {
    clearTimeout(lastErrorTimer);
    lastErrorTimer = setTimeout(() => {
      if (!stopped) emitState();
    }, delayMs);
  }

  function bumpOrchestrator(durationMs = 18000) {
    orchestratorUntil = Math.max(orchestratorUntil, Date.now() + durationMs);
    clearTimeout(orchClearTimer);
    orchClearTimer = setTimeout(() => {
      if (!stopped) emitState();
    }, Math.max(1000, orchestratorUntil - Date.now() + 120));
  }

  function resolveThreadByTitle(title) {
    if (!title) return null;
    const clean = title.trim();
    if (!clean) return null;
    const withoutEllipsis = clean.replace(/(?:\.\.\.|…)+$/, '').trim();

    let best = null;
    let bestScore = -1;
    for (const t of threadsById.values()) {
      const tTitle = String(t.title || '').trim();
      if (!tTitle) continue;
      let score = -1;
      if (tTitle === clean) score = 100;
      else if (withoutEllipsis.length >= 4 && tTitle.startsWith(withoutEllipsis)) score = 75;
      else if (withoutEllipsis.length >= 6 && clean.startsWith(tTitle)) score = 60;
      if (score < 0) continue;
      if (runningThreads.has(t.id)) score += 15;
      const updatedMs = Date.parse(t.updatedAt || '') || 0;
      if (score > bestScore || (score === bestScore && updatedMs > (Date.parse(best?.updatedAt || '') || 0))) {
        best = t;
        bestScore = score;
      }
    }
    return best?.id || null;
  }

  function getActiveThreadId() {
    if (activeThreadTitle) {
      const matched = resolveThreadByTitle(activeThreadTitle);
      if (matched) {
        activeThreadId = matched;
        return matched;
      }
    }
    return activeThreadId;
  }

  function isTargetThread(tid) {
    if (!tid) return true;
    const cur = getActiveThreadId();
    if (!cur) return true;
    return tid === cur;
  }

  function isThreadRunning(tid = getActiveThreadId()) {
    if (!tid) return runningThreads.size > 0;
    return runningThreads.has(tid);
  }

  function hasThreadError(tid = getActiveThreadId()) {
    const now = Date.now();
    if (!tid) {
      for (const [k, exp] of threadErrors) {
        if (exp > now) return true;
        threadErrors.delete(k);
      }
      return false;
    }
    const exp = threadErrors.get(tid);
    if (!exp) return false;
    if (exp <= now) {
      threadErrors.delete(tid);
      return false;
    }
    return true;
  }

  function getThreadModel(tid = getActiveThreadId()) {
    const t = tid ? threadsById.get(tid) : null;
    if (!t || !t.model) return null;
    const { providerID, modelID } = splitModelId(t.model);
    return {
      providerID,
      modelID,
      variant: typeof t.reasoningEffort === 'string' ? t.reasoningEffort : '',
    };
  }

  function upsertThread(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
    const prev = threadsById.get(raw.id);
    const next = {
      id: raw.id,
      title: typeof raw.title === 'string' ? raw.title : (prev?.title || ''),
      model: typeof raw.model === 'string' ? raw.model : (prev?.model || ''),
      reasoningEffort: typeof raw.reasoningEffort === 'string' ? raw.reasoningEffort : (prev?.reasoningEffort || ''),
      isGenerating: typeof raw.isGenerating === 'boolean' ? raw.isGenerating : Boolean(prev?.isGenerating),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : (prev?.updatedAt || new Date().toISOString()),
    };
    threadsById.set(raw.id, next);
    if (next.isGenerating) {
      if (!runningThreads.has(raw.id)) runningThreads.set(raw.id, { startedAt: Date.now() });
    } else if (typeof raw.isGenerating === 'boolean') {
      runningThreads.delete(raw.id);
    }
    return { prev, next };
  }

  async function fetchJson(endpoint) {
    const { httpBase } = resolveServerBase();
    const res = await fetch(httpBase + endpoint, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    return res.json();
  }

  async function hydrateSettings() {
    try {
      const settings = await fetchJson('/api/settings');
      const rawTheme = settings?.general?.theme;
      const nextTheme = (rawTheme === 'dark' || rawTheme === 'light') ? rawTheme : null;
      if (nextTheme !== lastTheme) {
        lastTheme = nextTheme;
        onThemeHint?.(lastTheme);
      }
    } catch {}
  }

  async function hydrateThreads(force = false) {
    const now = Date.now();
    if (!force && now - lastThreadsHydrateAt < 1800) return;
    lastThreadsHydrateAt = now;
    try {
      const payload = await fetchJson('/api/threads');
      const list = Array.isArray(payload) ? payload : (Array.isArray(payload?.threads) ? payload.threads : []);
      for (const item of list) upsertThread(item);
      if (activeThreadTitle) {
        const matched = resolveThreadByTitle(activeThreadTitle);
        if (matched) activeThreadId = matched;
      }
      emitState();
    } catch {}
  }

  function checkDeltaForFileChange(deltas) {
    if (!Array.isArray(deltas)) return;
    const now = Date.now();
    if (now - lastFileNotifyAt < 2500) return;
    for (const d of deltas) {
      if (!d || typeof d !== 'object') continue;
      const partType = typeof d.part?.type === 'string' && d.part.type.startsWith('tool-')
        ? d.part.type.slice(5)
        : '';
      const toolName = String(
        d.toolName
        || d.name
        || d.part?.toolName
        || d.part?.name
        || d.part?.toolInvocation?.toolName
        || partType
        || '',
      );
      if (toolName && FILE_TOOL_RE.test(toolName)) {
        lastFileNotifyAt = now;
        onNotify?.('files-changed', {});
        return;
      }
    }
  }

  function handleThreadsEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    const type = ev.type;
    const data = ev.data || {};
    const tid = extractThreadId(data);
    const now = Date.now();

    switch (type) {
      case 'generating_snapshot': {
        runningThreads.clear();
        const ids = Array.isArray(data.ids) ? data.ids : [];
        for (const id of ids) {
          if (typeof id === 'string' && id) runningThreads.set(id, { startedAt: now });
        }
        const compacting = Array.isArray(data.compacting) ? data.compacting : [];
        if (compacting.some((id) => isTargetThread(id)) && now - lastCompactNotifyAt >= 5000) {
          lastCompactNotifyAt = now;
          onNotify?.('slash-cmd', { cmd: 'compact' });
        }
        emitState();
        break;
      }

      case 'thread_generating': {
        if (tid) {
          if (data.isGenerating) {
            if (!runningThreads.has(tid)) runningThreads.set(tid, { startedAt: now });
            threadErrors.delete(tid);
          } else {
            runningThreads.delete(tid);
          }
          const existing = threadsById.get(tid);
          if (existing) existing.isGenerating = Boolean(data.isGenerating);
        }
        emitState();
        break;
      }

      case 'message_delta': {
        if (tid && !runningThreads.has(tid)) {
          runningThreads.set(tid, { startedAt: now });
          emitState();
        }
        if (isTargetThread(tid)) checkDeltaForFileChange(data.deltas);
        break;
      }

      case 'subagent_message_delta': {
        if (isTargetThread(tid)) {
          bumpOrchestrator(16000);
          checkDeltaForFileChange(data.deltas);
          emitState();
        }
        break;
      }

      case 'generation_completed': {
        const prev = tid ? runningThreads.get(tid) : null;
        if (tid) runningThreads.delete(tid);
        const elapsed = prev ? now - prev.startedAt : 0;
        if (isTargetThread(tid) && !hasThreadError(tid)) {
          if (elapsed >= 15000) onNotify?.('aura-complete', { durationMs: elapsed });
          else if (elapsed >= 600) onNotify?.('complete', { durationMs: elapsed });
        }
        emitState();
        break;
      }

      case 'generation_error': {
        const prev = tid ? runningThreads.get(tid) : null;
        if (tid) {
          runningThreads.delete(tid);
          threadErrors.set(tid, now + 5000);
        }
        scheduleErrorClear();
        if (isTargetThread(tid)) {
          onNotify?.('streamDone', { error: true, durationMs: prev ? now - prev.startedAt : 0 });
        }
        emitState();
        break;
      }

      case 'generation_stopped': {
        if (tid) runningThreads.delete(tid);
        emitState();
        break;
      }

      case 'context_compaction_started': {
        if (isTargetThread(tid) && now - lastCompactNotifyAt >= 4000) {
          lastCompactNotifyAt = now;
          onNotify?.('slash-cmd', { cmd: 'compact' });
        }
        break;
      }

      case 'plan_update': {
        if (isTargetThread(tid) && now - lastPlanNotifyAt >= 8000) {
          lastPlanNotifyAt = now;
          onNotify?.('slash-cmd', { cmd: 'plan' });
        }
        break;
      }

      case 'goal_updated':
      case 'thread_goal_updated': {
        if (isTargetThread(tid) && now - lastGoalNotifyAt >= 8000) {
          lastGoalNotifyAt = now;
          onNotify?.('slash-cmd', { cmd: 'goal' });
        }
        break;
      }

      case 'swarm_changed':
      case 'lead_changed':
      case 'legion_changed': {
        bumpOrchestrator(20000);
        if (now - lastTeamNotifyAt >= 8000) {
          lastTeamNotifyAt = now;
          onNotify?.('slash-cmd', { cmd: 'teamwork' });
        }
        emitState();
        break;
      }

      case 'message_added': {
        const msg = data.message || data;
        const role = msg?.role;
        const msgTid = extractThreadId(data) || extractThreadId(msg);
        if (role === 'user' && isTargetThread(msgTid)) {
          const text = extractUserText(msg);
          onNotify?.('inbox-send', { text });
        }
        break;
      }

      case 'thread_created':
      case 'thread_updated': {
        const res = upsertThread(data);
        if (res && isTargetThread(res.next.id)) {
          const modelChanged = res.prev && (
            res.prev.model !== res.next.model
            || res.prev.reasoningEffort !== res.next.reasoningEffort
          );
          if (modelChanged) {
            onModelHint?.(getThreadModel(res.next.id), true);
          }
          emitState();
        }
        break;
      }

      case 'thread_deleted': {
        if (tid) {
          threadsById.delete(tid);
          runningThreads.delete(tid);
          threadErrors.delete(tid);
          if (activeThreadId === tid) activeThreadId = null;
        }
        emitState();
        break;
      }

      default:
        break;
    }
  }

  function handleSettingsEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    if (ev.type === 'theme_preview') {
      const candidate = ev.theme || ev.data?.theme || ev.data?.type;
      if (candidate === 'dark' || candidate === 'light') {
        lastTheme = candidate;
        onThemeHint?.(lastTheme);
        return;
      }
    }
    const theme = ev.data?.general?.theme ?? ev.data?.theme;
    if (theme === 'dark' || theme === 'light') {
      lastTheme = theme;
      onThemeHint?.(lastTheme);
      return;
    }
    if (theme === 'system') {
      lastTheme = null;
      onThemeHint?.(null);
      return;
    }
    if (ev.type === 'settings_updated' || ev.type === 'plugin_theme_applied' || ev.type === 'plugin_theme_cleared') {
      hydrateSettings();
    }
  }

  function scheduleThreadsReconnect() {
    if (stopped || threadsReconnectTimer) return;
    const delay = Math.min(15000, 1800 * Math.pow(1.6, threadsReconnectAttempts));
    threadsReconnectAttempts = Math.min(threadsReconnectAttempts + 1, 6);
    threadsReconnectTimer = setTimeout(() => {
      threadsReconnectTimer = null;
      connectThreads();
    }, delay);
  }

  function scheduleSettingsReconnect() {
    if (stopped || settingsReconnectTimer) return;
    const delay = Math.min(15000, 2000 * Math.pow(1.6, settingsReconnectAttempts));
    settingsReconnectAttempts = Math.min(settingsReconnectAttempts + 1, 6);
    settingsReconnectTimer = setTimeout(() => {
      settingsReconnectTimer = null;
      connectSettings();
    }, delay);
  }

  function connectThreads() {
    if (stopped || typeof globalThis.WebSocket !== 'function') return;
    try { threadsWs?.close(); } catch {}
    const { wsBase } = resolveServerBase();
    let ws;
    try {
      ws = new globalThis.WebSocket(`${wsBase}/ws/threads`);
    } catch {
      scheduleThreadsReconnect();
      return;
    }
    threadsWs = ws;

    ws.addEventListener('open', () => {
      if (threadsWs !== ws || stopped) return;
      threadsConnected = true;
      threadsReconnectAttempts = 0;
      hydrateThreads(true);
      hydrateSettings();
      emitState();
    });

    ws.addEventListener('message', (event) => {
      if (threadsWs !== ws || stopped) return;
      if (typeof event.data !== 'string') return;
      try {
        handleThreadsEvent(JSON.parse(event.data));
      } catch {}
    });

    const onEnd = () => {
      if (threadsWs !== ws) return;
      threadsWs = null;
      threadsConnected = false;
      emitState();
      scheduleThreadsReconnect();
    };
    ws.addEventListener('close', onEnd);
    ws.addEventListener('error', onEnd);
  }

  function connectSettings() {
    if (stopped || typeof globalThis.WebSocket !== 'function') return;
    try { settingsWs?.close(); } catch {}
    const { wsBase } = resolveServerBase();
    let ws;
    try {
      ws = new globalThis.WebSocket(`${wsBase}/ws/settings`);
    } catch {
      scheduleSettingsReconnect();
      return;
    }
    settingsWs = ws;

    ws.addEventListener('open', () => {
      if (settingsWs !== ws || stopped) return;
      settingsReconnectAttempts = 0;
      hydrateSettings();
    });

    ws.addEventListener('message', (event) => {
      if (settingsWs !== ws || stopped) return;
      if (typeof event.data !== 'string') return;
      try {
        handleSettingsEvent(JSON.parse(event.data));
      } catch {}
    });

    const onEnd = () => {
      if (settingsWs !== ws) return;
      settingsWs = null;
      scheduleSettingsReconnect();
    };
    ws.addEventListener('close', onEnd);
    ws.addEventListener('error', onEnd);
  }

  return {
    start() {
      if (stopped) return;
      hydrateSettings();
      hydrateThreads(true);
      connectThreads();
      connectSettings();
    },
    setActiveThreadTitle(title) {
      const next = typeof title === 'string' && title.trim() ? title.trim() : null;
      if (next === activeThreadTitle) return;
      activeThreadTitle = next;
      if (!next) {
        activeThreadId = null;
        emitState();
        return;
      }
      const matched = resolveThreadByTitle(next);
      if (matched) {
        activeThreadId = matched;
        emitState();
      } else {
        activeThreadId = null;
        hydrateThreads(false);
      }
    },
    isConnected: () => threadsConnected,
    hasResolvedThread: () => Boolean(getActiveThreadId()),
    isRunning: () => isThreadRunning(),
    hasError: () => hasThreadError(),
    isOrchestrating: () => Date.now() < orchestratorUntil,
    getModel: () => getThreadModel(),
    getTheme: () => lastTheme,
    refreshSettings: () => hydrateSettings(),
    close() {
      stopped = true;
      clearTimeout(threadsReconnectTimer);
      clearTimeout(settingsReconnectTimer);
      clearTimeout(lastErrorTimer);
      clearTimeout(orchClearTimer);
      threadsReconnectTimer = settingsReconnectTimer = null;
      try { threadsWs?.close(); } catch {}
      try { settingsWs?.close(); } catch {}
      threadsWs = settingsWs = null;
      threadsConnected = false;
    },
  };
}

module.exports = { createAlmaBridge };
