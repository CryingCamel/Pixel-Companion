// SPDX-License-Identifier: GPL-3.0-only
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SUBSCRIBED_TYPES = [
  'session.execution.started',
  'session.execution.succeeded',
  'session.execution.failed',
  'session.execution.interrupted',
  'session.status',
  'session.idle',
  'session.model.selected',
  'session.agent.selected',
  'session.inbox.enqueued',
  'session.inbox.delivered',
  'session.compaction.started',
  'session.tool.called',
  'session.tool.failed',
  'filesystem.changed',
  'permission.asked',
  'permission.replied',
  'form.created',
  'form.replied',
  'form.cancelled',
  'session.viewed',
];

const FILE_CHANGE_TOOLS = new Set(['edit', 'write', 'patch', 'apply_patch', 'multiedit', 'notebook_edit']);
const DEFAULT_PORT = process.platform === 'win32' ? 28894 : 49374;

function readServiceAuth() {
  const candidates = [
    path.join(os.homedir(), '.config', 'opencode', 'service.json'),
    process.env.XDG_CONFIG_HOME ? path.join(process.env.XDG_CONFIG_HOME, 'opencode', 'service.json') : null,
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const json = JSON.parse(fs.readFileSync(file, 'utf8'));
      const password = typeof json?.password === 'string' ? json.password : '';
      const port = Number.isInteger(json?.port) && json.port > 0 ? json.port : DEFAULT_PORT;
      const baseUrl = process.env.OPENCODE_SERVER_URL
        ? process.env.OPENCODE_SERVER_URL.replace(/\/+$/, '')
        : `http://127.0.0.1:${port}`;
      const headers = password
        ? { Authorization: 'Basic ' + Buffer.from(`opencode:${password}`).toString('base64') }
        : {};
      return { baseUrl, headers };
    } catch {}
  }
  return {
    baseUrl: (process.env.OPENCODE_SERVER_URL || `http://127.0.0.1:${DEFAULT_PORT}`).replace(/\/+$/, ''),
    headers: {},
  };
}

function createOpenCodeBridge({ onStateChange, onNotify, onModelHint, onAgentHint, onSessionHint }) {
  let stopped = false;
  let connected = false;
  let abortController = null;
  let reconnectTimer = null;
  let reconnectAttempts = 0;
  let activeSessionId = null;

  const runningSessions = new Map(); // sessionID -> { startedAt }
  const sessionErrors = new Map(); // sessionID -> expiresAt
  const sessionModels = new Map(); // sessionID -> { providerID, modelID, variant }
  const sessionAgents = new Map(); // sessionID -> agentName
  const pendingPermissions = new Map(); // requestID -> sessionID
  const pendingForms = new Map(); // formID -> sessionID

  let lastFileNotifyAt = 0;
  let lastToolFailAt = 0;
  let lastErrorTimer = null;

  function isTargetSession(sid) {
    if (!sid) return true;
    if (!activeSessionId) return true;
    return sid === activeSessionId;
  }

  function hasPendingInteraction(sid = activeSessionId) {
    if (!sid) return pendingPermissions.size > 0 || pendingForms.size > 0;
    for (const s of pendingPermissions.values()) if (s === sid || !s) return true;
    for (const s of pendingForms.values()) if (s === sid || !s) return true;
    return false;
  }

  function isSessionRunning(sid = activeSessionId) {
    if (!sid) return runningSessions.size > 0;
    return runningSessions.has(sid);
  }

  function hasSessionError(sid = activeSessionId) {
    const now = Date.now();
    if (!sid) {
      for (const [k, exp] of sessionErrors) {
        if (exp > now) return true;
        sessionErrors.delete(k);
      }
      return false;
    }
    const exp = sessionErrors.get(sid);
    if (!exp) return false;
    if (exp <= now) { sessionErrors.delete(sid); return false; }
    return true;
  }

  function getSessionModel(sid = activeSessionId) {
    return (sid && sessionModels.get(sid)) || null;
  }

  function getSessionAgent(sid = activeSessionId) {
    return (sid && sessionAgents.get(sid)) || null;
  }

  function emitState() {
    onStateChange?.();
  }

  function scheduleErrorClear(delayMs = 5200) {
    clearTimeout(lastErrorTimer);
    lastErrorTimer = setTimeout(() => {
      if (!stopped) emitState();
    }, delayMs);
  }

  async function fetchJson(baseUrl, headers, endpoint, signal) {
    const res = await fetch(baseUrl + endpoint, { headers, signal });
    if (!res.ok) return null;
    return res.json();
  }

  async function syncSessionMetadata(sid) {
    if (!sid || stopped) return;
    const { baseUrl, headers } = readServiceAuth();
    try {
      const json = await fetchJson(baseUrl, headers, `/api/session/${encodeURIComponent(sid)}`, AbortSignal.timeout(2500));
      const d = json?.data || json;
      if (!d || typeof d !== 'object') return;
      if (d.model && typeof d.model === 'object') {
        const m = {
          providerID: d.model.providerID || '',
          modelID: d.model.id || d.model.modelID || '',
          variant: d.model.variant || '',
        };
        sessionModels.set(sid, m);
        if (isTargetSession(sid)) onModelHint?.(m, false);
      }
      if (typeof d.agent === 'string' && d.agent) {
        sessionAgents.set(sid, d.agent);
        if (isTargetSession(sid)) onAgentHint?.(d.agent, false);
      }
      emitState();
    } catch {}
  }

  async function hydrateSnapshot(baseUrl, headers, signal) {
    try {
      const [activeRes, permRes, formRes] = await Promise.allSettled([
        fetchJson(baseUrl, headers, '/api/session/active', signal),
        fetchJson(baseUrl, headers, '/api/permission/request', signal),
        fetchJson(baseUrl, headers, '/api/form', signal),
      ]);

      runningSessions.clear();
      if (activeRes.status === 'fulfilled' && activeRes.value?.data && typeof activeRes.value.data === 'object') {
        const now = Date.now();
        for (const [sid, status] of Object.entries(activeRes.value.data)) {
          const t = typeof status === 'string' ? status : status?.type;
          if (t === 'running' || t === 'busy') runningSessions.set(sid, { startedAt: now });
        }
      }

      pendingPermissions.clear();
      if (permRes.status === 'fulfilled' && Array.isArray(permRes.value?.data)) {
        for (const req of permRes.value.data) {
          if (req?.id) pendingPermissions.set(req.id, req.sessionID || '');
        }
      }

      pendingForms.clear();
      if (formRes.status === 'fulfilled' && Array.isArray(formRes.value?.data)) {
        for (const form of formRes.value.data) {
          if (form?.id) pendingForms.set(form.id, form.sessionID || '');
        }
      }

      if (activeSessionId) await syncSessionMetadata(activeSessionId);
      emitState();
    } catch {}
  }

  function extractPromptTextFromItem(item) {
    if (!item || typeof item !== 'object') return '';
    if (typeof item.text === 'string') return item.text;
    if (typeof item.prompt?.text === 'string') return item.prompt.text;
    if (typeof item.content === 'string') return item.content;
    if (Array.isArray(item.parts)) {
      const textPart = item.parts.find((p) => typeof p?.text === 'string');
      if (textPart) return textPart.text;
    }
    return '';
  }

  function handleEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    const type = ev.type;
    const data = ev.data || {};
    const sid = data.sessionID || data.form?.sessionID || null;
    const now = Date.now();

    switch (type) {
      case 'session.viewed': {
        if (sid && !activeSessionId) {
          activeSessionId = sid;
          onSessionHint?.(sid);
          syncSessionMetadata(sid);
        }
        break;
      }

      case 'session.execution.started': {
        if (sid) {
          runningSessions.set(sid, { startedAt: now });
          sessionErrors.delete(sid);
        }
        emitState();
        break;
      }

      case 'session.status': {
        const st = typeof data.status === 'string' ? data.status : data.status?.type;
        if (sid) {
          if (st === 'running' || st === 'busy') {
            if (!runningSessions.has(sid)) runningSessions.set(sid, { startedAt: now });
            sessionErrors.delete(sid);
          } else if (st === 'idle') {
            runningSessions.delete(sid);
          }
        }
        emitState();
        break;
      }

      case 'session.execution.succeeded': {
        const prev = sid ? runningSessions.get(sid) : null;
        if (sid) runningSessions.delete(sid);
        const elapsed = prev ? now - prev.startedAt : 0;
        if (isTargetSession(sid)) {
          if (elapsed >= 15000) onNotify?.('aura-complete', { durationMs: elapsed });
          else if (elapsed >= 600) onNotify?.('complete', { durationMs: elapsed });
        }
        emitState();
        break;
      }

      case 'session.idle': {
        const prev = sid ? runningSessions.get(sid) : null;
        if (sid) runningSessions.delete(sid);
        if (prev && isTargetSession(sid) && !hasSessionError(sid)) {
          const elapsed = now - prev.startedAt;
          if (elapsed >= 15000) onNotify?.('aura-complete', { durationMs: elapsed });
          else if (elapsed >= 600) onNotify?.('complete', { durationMs: elapsed });
        }
        emitState();
        break;
      }

      case 'session.execution.failed': {
        const prev = sid ? runningSessions.get(sid) : null;
        if (sid) {
          runningSessions.delete(sid);
          sessionErrors.set(sid, now + 5000);
        }
        scheduleErrorClear();
        if (isTargetSession(sid)) {
          onNotify?.('streamDone', { error: true, durationMs: prev ? now - prev.startedAt : 0 });
        }
        emitState();
        break;
      }

      case 'session.execution.interrupted': {
        if (sid) runningSessions.delete(sid);
        emitState();
        break;
      }

      case 'session.model.selected': {
        const m = data.model;
        if (sid && m && typeof m === 'object') {
          const info = {
            providerID: m.providerID || '',
            modelID: m.id || m.modelID || '',
            variant: m.variant || '',
          };
          sessionModels.set(sid, info);
          if (isTargetSession(sid)) onModelHint?.(info, true);
        }
        emitState();
        break;
      }

      case 'session.agent.selected': {
        if (sid && typeof data.agent === 'string') {
          sessionAgents.set(sid, data.agent);
          if (isTargetSession(sid)) onAgentHint?.(data.agent, true);
        }
        emitState();
        break;
      }

      case 'session.inbox.enqueued':
      case 'session.inbox.delivered': {
        if (isTargetSession(sid)) {
          const text = extractPromptTextFromItem(data.item);
          onNotify?.('inbox-send', { text });
        }
        break;
      }

      case 'session.compaction.started': {
        if (isTargetSession(sid)) {
          onNotify?.('slash-cmd', { cmd: 'compact' });
        }
        break;
      }

      case 'session.tool.called': {
        if (isTargetSession(sid)) {
          const toolName = String(data.tool || data.name || data.id || '').toLowerCase();
          if (FILE_CHANGE_TOOLS.has(toolName) && now - lastFileNotifyAt >= 2500) {
            lastFileNotifyAt = now;
            onNotify?.('files-changed', {});
          }
        }
        break;
      }

      case 'session.tool.failed': {
        if (isTargetSession(sid) && now - lastToolFailAt >= 4000) {
          lastToolFailAt = now;
          onNotify?.('tool-failed', {});
        }
        break;
      }

      case 'filesystem.changed': {
        if (now - lastFileNotifyAt >= 2500) {
          lastFileNotifyAt = now;
          onNotify?.('files-changed', {});
        }
        break;
      }

      case 'permission.asked': {
        if (data.id) pendingPermissions.set(data.id, sid || '');
        emitState();
        break;
      }

      case 'permission.replied': {
        if (data.requestID) pendingPermissions.delete(data.requestID);
        else if (data.id) pendingPermissions.delete(data.id);
        emitState();
        break;
      }

      case 'form.created': {
        const fid = data.form?.id || data.id;
        if (fid) pendingForms.set(fid, sid || '');
        emitState();
        break;
      }

      case 'form.replied':
      case 'form.cancelled': {
        if (data.id) pendingForms.delete(data.id);
        emitState();
        break;
      }

      default:
        break;
    }
  }

  function scheduleReconnect() {
    if (stopped || reconnectTimer) return;
    const delay = Math.min(15000, 2000 * Math.pow(1.6, reconnectAttempts));
    reconnectAttempts = Math.min(reconnectAttempts + 1, 6);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  async function connect() {
    if (stopped) return;
    abortController?.abort();
    const ac = new AbortController();
    abortController = ac;

    const { baseUrl, headers } = readServiceAuth();
    const qs = new URLSearchParams();
    for (const t of SUBSCRIBED_TYPES) qs.append('types', t);
    const url = `${baseUrl}/api/event?${qs.toString()}`;

    try {
      const res = await fetch(url, {
        headers: { ...headers, Accept: 'text/event-stream' },
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        connected = false;
        emitState();
        scheduleReconnect();
        return;
      }

      connected = true;
      reconnectAttempts = 0;
      hydrateSnapshot(baseUrl, headers, ac.signal);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!stopped && !ac.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sep;
        while ((sep = buffer.indexOf('\n\n')) !== -1 || (sep = buffer.indexOf('\r\n\r\n')) !== -1) {
          const isCrlf = buffer.slice(sep, sep + 4) === '\r\n\r\n';
          const block = buffer.slice(0, sep);
          buffer = buffer.slice(sep + (isCrlf ? 4 : 2));

          const dataLines = [];
          for (const rawLine of block.split(/\r?\n/)) {
            if (rawLine.startsWith('data:')) {
              dataLines.push(rawLine.slice(5).trimStart());
            }
          }
          if (!dataLines.length) continue;
          const payloadStr = dataLines.join('\n');
          try {
            const parsed = JSON.parse(payloadStr);
            handleEvent(parsed);
          } catch {}
        }
      }
    } catch {}

    if (abortController === ac) {
      connected = false;
      emitState();
      scheduleReconnect();
    }
  }

  return {
    start() {
      if (stopped) return;
      connect();
    },
    setActiveSession(sid) {
      if (!sid || sid === activeSessionId) return;
      activeSessionId = sid;
      if (connected) syncSessionMetadata(sid);
      emitState();
    },
    isConnected: () => connected,
    isRunning: (sid) => isSessionRunning(sid),
    hasError: (sid) => hasSessionError(sid),
    hasPendingInteraction: (sid) => hasPendingInteraction(sid),
    getModel: (sid) => getSessionModel(sid),
    getAgent: (sid) => getSessionAgent(sid),
    close() {
      stopped = true;
      clearTimeout(reconnectTimer);
      clearTimeout(lastErrorTimer);
      reconnectTimer = null;
      abortController?.abort();
      abortController = null;
      connected = false;
    },
  };
}

module.exports = { createOpenCodeBridge };