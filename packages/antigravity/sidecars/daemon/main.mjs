/**
 * Pixel Companion 原生 Sidecar 守护进程（sidecars/daemon/main.mjs）
 * - 零外部依赖，使用 Node >= 22 内置 fetch 与 WebSocket
 * - 启动时一次性加载并缓存源码与哈希，滑块保存仅推送 <1KB 轻量配置补丁并防抖刷新重载脚本
 * - 非宿主页面加入活动会话忽略表，避免 2.5s 死循环重连与重复求值
 * - 自适应 CDP 轮询退避（已连接稳定态 15s，断连/搜寻态 2.5s），日志自动截断防无限膨胀
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const SHARED_DIR = path.resolve(ROOT_DIR, '..', '..', 'shared');

function resolveAsset(localRel, sharedRel) {
  const localPath = path.join(ROOT_DIR, localRel);
  if (fs.existsSync(localPath)) return localPath;
  if (sharedRel) {
    const sharedPath = path.join(SHARED_DIR, sharedRel);
    if (fs.existsSync(sharedPath)) return sharedPath;
  }
  return localPath;
}

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const APP_DATA = IS_MAC
  ? path.join(os.homedir(), 'Library', 'Application Support')
  : IS_WIN
  ? process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
  : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');

const PORT_FILE = path.join(APP_DATA, 'Antigravity', 'DevToolsActivePort');
const CONFIG_FILE = path.join(os.homedir(), '.gemini', 'config', 'pixel-companion.json');
const CODEX_CONFIG_CANDIDATES = [
  path.join(APP_DATA, 'Codex Pixel Companion', 'config.json'),
  path.join(APP_DATA, 'Prism Companion', 'config.json'),
];
const DEFAULT_CONFIG_FILE = resolveAsset('config.default.json', 'config.default.json');
const PID_FILE = path.join(ROOT_DIR, '.daemon.pid');
const LOG_FILE = path.join(ROOT_DIR, 'daemon.log');
const LOG_MAX_BYTES = 131072;
const BINDING_NAME = '__agPixelCompanionCall';
const PLUGIN_VERSION = '1.1.0';

const RIG_PATH = resolveAsset(path.join('vendor', 'dual-mascot-rig.js'), 'dual-mascot-rig.js');
const UI_PATH = resolveAsset(path.join('runtime', 'companion-ui.js'), 'companion-ui.js');
const HOST_PATH = resolveAsset(path.join('runtime', 'host-antigravity.js'), null);
const CSS_PATH = resolveAsset(path.join('runtime', 'companion.css'), 'companion.css');

const REMOVE_EXPRESSION = `(() => {
  try { window.__agPixelCompanionRuntime?.destroy?.(); } catch {}
  try { delete globalThis.__agPixelCompanionBoot; } catch {}
  try { delete globalThis.__agPixelCompanionCore; } catch {}
  return { ok: true, status: 'removed' };
})()`;

let logWrites = 0;
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    if (++logWrites % 40 === 0 && fs.existsSync(LOG_FILE)) {
      const sz = fs.statSync(LOG_FILE).size;
      if (sz > LOG_MAX_BYTES) {
        const tail = fs.readFileSync(LOG_FILE, 'utf8').slice(-32768);
        fs.writeFileSync(LOG_FILE, tail, 'utf8');
      }
    }
    fs.appendFileSync(LOG_FILE, line, 'utf8');
  } catch {}
}

function writeFileAtomicSync(targetPath, content) {
  const resolved = path.resolve(targetPath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(dir, `.${path.basename(resolved)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    let renamed = false;
    let lastErr = null;
    for (let i = 0; i < 3; i++) {
      try {
        fs.renameSync(tmpPath, resolved);
        renamed = true;
        break;
      } catch (err) {
        lastErr = err;
        if (!IS_WIN || !['EBUSY', 'EPERM', 'EACCES', 'EEXIST'].includes(err?.code)) throw err;
      }
    }
    if (!renamed) {
      if (IS_WIN && ['EBUSY', 'EPERM', 'EACCES', 'EEXIST'].includes(lastErr?.code)) {
        fs.copyFileSync(tmpPath, resolved);
        try { fs.unlinkSync(tmpPath); } catch {}
      } else {
        throw lastErr;
      }
    }
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function readConfig() {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      for (const candidate of CODEX_CONFIG_CANDIDATES) {
        if (fs.existsSync(candidate)) {
          const legacy = JSON.parse(fs.readFileSync(candidate, 'utf8'));
          writeFileAtomicSync(CONFIG_FILE, JSON.stringify(legacy, null, 2) + '\n');
          log(`[config] migrated Codex config -> ${CONFIG_FILE}`);
          return legacy;
        }
      }
      if (fs.existsSync(DEFAULT_CONFIG_FILE)) {
        const bundled = JSON.parse(fs.readFileSync(DEFAULT_CONFIG_FILE, 'utf8'));
        writeFileAtomicSync(CONFIG_FILE, JSON.stringify(bundled, null, 2) + '\n');
        log(`[config] initialized from bundled default config -> ${CONFIG_FILE}`);
        return bundled;
      }
    }
    if (fs.existsSync(CONFIG_FILE)) {
      return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (err) {
    log(`[config] read error: ${err?.message || err}`);
  }
  return {
    mascot: 'quad-minis',
    minis: ['cowboy', 'shades', 'wizard'],
    pot: null,
    habitat: 'auto',
    rainbow: 'random',
    presentation: {},
    positions: {},
    stacks: {},
  };
}

function writeConfig(cfg) {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return false;
  const serialized = JSON.stringify(cfg, null, 2) + '\n';
  if (Buffer.byteLength(serialized, 'utf8') > 65536) return false;
  writeFileAtomicSync(CONFIG_FILE, serialized);
  return true;
}

function readPort() {
  if (process.env.AG_CDP_PORT) {
    const p = parseInt(process.env.AG_CDP_PORT, 10);
    if (Number.isInteger(p) && p > 0) return p;
  }
  try {
    const raw = fs.readFileSync(PORT_FILE, 'utf8');
    const port = parseInt(raw.split(/\r?\n/)[0].trim(), 10);
    return Number.isInteger(port) && port > 0 ? port : null;
  } catch {
    return null;
  }
}

function isEligibleTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '').trim();
  const title = String(target.title || '').trim();
  if (!url) return false;
  const lowUrl = url.toLowerCase();
  if (/^(?:devtools|data|about|chrome|chrome-extension|edge|blob|plugin):/.test(lowUrl)) return false;
  if (/^(?:untitled|launchpad)$/i.test(title) || /\/launchpad(?:\.html)?(?:[?#]|$)/i.test(lowUrl)) return false;
  if (lowUrl.startsWith('vscode-file://') || lowUrl.startsWith('app://')) return true;
  if (lowUrl.startsWith('file://')) return /workbench|antigravity/i.test(lowUrl) || /\bantigravity\b/i.test(title);
  const m = /^(https?):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/[^?#]*)?(?:[?#]|$)/i.exec(url);
  if (!m) return false;
  const pathname = (m[3] || '/').toLowerCase();
  if (/^\/(?:viewer(?:\/|$)|sandbox(?:\/|$)|stream(?:\/|$)|api(?:\/|$))/.test(pathname)) return false;
  if (/\bantigravity\b/i.test(title)) return true;
  return m[1].toLowerCase() === 'https' && (!title || /^127\.0\.0\.1(?::\d+)?/.test(title));
}

async function listEligiblePages(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const targets = await res.json();
  return Array.isArray(targets) ? targets.filter(isEligibleTarget) : [];
}

class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    this.onClose = null;

    ws.addEventListener('message', (evt) => {
      let msg;
      try { msg = JSON.parse(evt.data); } catch { return; }
      if (msg.method) {
        const list = this.listeners.get(msg.method);
        if (list) for (const cb of list) { try { cb(msg.params); } catch {} }
        return;
      }
      const p = msg.id && this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    });

    const handleClose = (reason) => {
      if (this.closed) return;
      this.closed = true;
      for (const p of this.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error(reason));
      }
      this.pending.clear();
      this.listeners.clear();
      if (typeof this.onClose === 'function') {
        try { this.onClose(); } catch {}
      }
    };
    ws.addEventListener('close', () => handleClose('CDP closed'));
    ws.addEventListener('error', () => handleClose('CDP error'));
  }

  static connect(wsUrl, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        reject(new Error('CDP connect timeout'));
      }, timeoutMs);
      timer.unref?.();
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(new CdpSession(ws)); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP connect failed')); }, { once: true });
    });
  }

  send(method, params = {}, timeoutMs = 5000) {
    if (this.closed) return Promise.reject(new Error('CDP closed'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timeout`));
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(cb);
  }

  async evaluate(expression, timeoutMs = 5000) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: false }, timeoutMs);
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate error');
    }
    return res?.result?.value;
  }

  close() {
    if (this.closed) return;
    try { this.ws.close(); } catch {}
  }
}

const safeJson = (val) =>
  JSON.stringify(val).replace(/[<>/\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);

function compactCss(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,>~])\s*/g, '$1').replace(/;}/g, '}').trim();
}

/**
 * 一次性加载静态代码模板并缓存，避免滑块保存时反复读盘与重算 SHA-256
 */
function loadStaticTemplate() {
  const rigSrc = fs.readFileSync(RIG_PATH, 'utf8');
  const uiSrc = fs.readFileSync(UI_PATH, 'utf8');
  const hostSrc = fs.readFileSync(HOST_PATH, 'utf8');
  const cssSrc = compactCss(fs.readFileSync(CSS_PATH, 'utf8'));
  const codeHash = crypto
    .createHash('sha256')
    .update(rigSrc).update('\0')
    .update(uiSrc).update('\0')
    .update(hostSrc).update('\0')
    .update(cssSrc)
    .digest('hex')
    .slice(0, 12);

  const prefix = `(() => {
  try {
    const __pcCodeHash = ${safeJson(codeHash)};
    const __pcVersion = ${safeJson(PLUGIN_VERSION)};
    const __pcCss = ${safeJson(cssSrc)};
    const __pcInitialConfig = `;

  const suffix = `;
    const __pcStart = () => {
      try {
        if (window.__agPixelCompanionRuntime && window.__agPixelCompanionRuntime.codeHash === __pcCodeHash) {
          window.__agPixelCompanionRuntime.applyExternalConfig?.(__pcInitialConfig);
          return { ok: true, status: 'already-mounted', version: __pcVersion };
        }
        const __pcRigMod = { exports: {} };
        ((module, exports) => {
${rigSrc}
        })(__pcRigMod, __pcRigMod.exports);
${uiSrc}
${hostSrc}
        if (typeof globalThis.__agPixelCompanionBoot === 'function') {
          return globalThis.__agPixelCompanionBoot({
            rigMod: __pcRigMod.exports,
            cssText: __pcCss,
            initialConfig: __pcInitialConfig,
            version: __pcVersion,
            codeHash: __pcCodeHash,
          });
        }
        return { ok: false, status: 'boot-missing' };
      } catch (err) {
        return { ok: false, status: 'error', error: String(err?.stack || err) };
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        const r = __pcStart();
        if (r && r.status === 'skipped-non-host') setTimeout(__pcStart, 800);
      }, { once: true });
      return { ok: true, status: 'deferred-dom-loading', version: __pcVersion };
    }
    const immediate = __pcStart();
    if (immediate && immediate.status === 'skipped-non-host' && document.readyState !== 'complete') {
      window.addEventListener('load', () => { __pcStart(); }, { once: true });
    }
    return immediate;
  } catch (err) {
    return { ok: false, status: 'outer-error', error: String(err?.stack || err) };
  }
})()`;

  return { codeHash, buildExpr: (config) => prefix + safeJson(config) + suffix };
}

function buildConfigPushExpr(config) {
  return `(() => { try { window.__agPixelCompanionRuntime?.applyExternalConfig?.(${safeJson(config)}); return true; } catch { return false; } })()`;
}

class PixelCompanionDaemon {
  constructor() {
    this.sessions = new Map();
    this.nonHostUrls = new Set();
    this.running = false;
    this.busy = false;
    this.pollTimer = null;
    this.fsw = null;
    this.reloadTimer = null;
    this.entryScriptTimer = null;
    this.selfWriteUntil = 0;
    this.ownerToken = crypto.randomBytes(8).toString('hex');
    this.template = loadStaticTemplate();
    this.config = readConfig();
    this.bundle = { codeHash: this.template.codeHash, expr: this.template.buildExpr(this.config) };
  }

  claimPid() {
    try {
      if (fs.existsSync(PID_FILE)) {
        const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
        const prev = raw.startsWith('{') ? JSON.parse(raw) : { pid: parseInt(raw, 10) };
        if (Number.isInteger(prev?.pid) && prev.pid > 0 && prev.pid !== process.pid) {
          try {
            process.kill(prev.pid, 0);
            process.kill(prev.pid);
          } catch {}
        }
      }
    } catch {}
    try {
      writeFileAtomicSync(PID_FILE, JSON.stringify({ pid: process.pid, token: this.ownerToken, startedAt: Date.now() }));
    } catch {}
  }

  releasePid() {
    try {
      if (!fs.existsSync(PID_FILE)) return;
      const cur = JSON.parse(fs.readFileSync(PID_FILE, 'utf8'));
      if (cur?.token === this.ownerToken) fs.unlinkSync(PID_FILE);
    } catch {}
  }

  updateConfigInMemory(nextCfg) {
    this.config = nextCfg;
    this.bundle = { codeHash: this.template.codeHash, expr: this.template.buildExpr(this.config) };
  }

  scheduleRefreshAllEntryScripts() {
    clearTimeout(this.entryScriptTimer);
    this.entryScriptTimer = setTimeout(async () => {
      if (!this.running) return;
      for (const entry of this.sessions.values()) {
        if (!entry || entry.connecting || entry.session.closed) continue;
        await this.refreshEntryScript(entry);
      }
    }, 1500);
    this.entryScriptTimer.unref?.();
  }

  async refreshEntryScript(entry) {
    if (!entry || entry.session.closed) return;
    if (entry.scriptId) {
      await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId }).catch(() => {});
      entry.scriptId = null;
    }
    const added = await entry.session
      .send('Page.addScriptToEvaluateOnNewDocument', { source: this.bundle.expr })
      .catch(() => null);
    entry.scriptId = added?.identifier || null;
  }

  scheduleNextTick() {
    if (!this.running) return;
    clearTimeout(this.pollTimer);
    let attached = 0;
    for (const e of this.sessions.values()) {
      if (e && !e.connecting && !e.session.closed) attached++;
    }
    // 已有连接时降频到 15s 巡检（窗口断开会由 ws close 立即触发快巡检），减少后台空耗
    const delay = attached > 0 ? 15000 : 2500;
    this.pollTimer = setTimeout(() => { void this.tick(); }, delay);
  }

  async attachTarget(target) {
    const wsUrl = target.webSocketDebuggerUrl;
    if (this.sessions.has(wsUrl) || this.nonHostUrls.has(wsUrl)) return;
    const placeholder = { connecting: true, session: { closed: true } };
    this.sessions.set(wsUrl, placeholder);

    try {
      const session = await CdpSession.connect(wsUrl);
      const entry = { wsUrl, title: target.title || target.url, session, scriptId: null, verified: false };
      this.sessions.set(wsUrl, entry);

      session.onClose = () => {
        if (this.sessions.get(wsUrl) === entry) this.sessions.delete(wsUrl);
        if (this.running) {
          clearTimeout(this.pollTimer);
          this.pollTimer = setTimeout(() => { void this.tick(); }, 1000);
        }
      };

      await session.send('Page.enable').catch(() => {});
      await session.send('Runtime.enable').catch(() => {});
      await session.send('Runtime.addBinding', { name: BINDING_NAME }).catch(() => {});

      session.on('Runtime.bindingCalled', async (params) => {
        if (params?.name !== BINDING_NAME) return;
        let msg;
        try { msg = JSON.parse(params.payload); } catch { return; }
        if (msg?.action === 'save-config' && msg.config) {
          try {
            this.selfWriteUntil = Date.now() + 1200;
            if (writeConfig(msg.config)) {
              this.updateConfigInMemory(msg.config);
              const pushExpr = buildConfigPushExpr(this.config);
              for (const other of this.sessions.values()) {
                if (!other || other.connecting || other.session.closed || other === entry) continue;
                await other.session.evaluate(pushExpr).catch(() => {});
              }
              this.scheduleRefreshAllEntryScripts();
            }
          } catch (err) {
            log(`[binding] save-config failed: ${err?.message || err}`);
          }
        }
      });

      const res = await session.evaluate(this.bundle.expr).catch((err) => ({ ok: false, status: 'eval-err', error: err.message }));
      if (res && res.status === 'skipped-non-host') {
        await session.send('Runtime.removeBinding', { name: BINDING_NAME }).catch(() => {});
        session.close();
        this.sessions.delete(wsUrl);
        this.nonHostUrls.add(wsUrl);
        return;
      }

      await this.refreshEntryScript(entry);
      entry.verified = true;
      log(`[+] attached: ${entry.title} -> ${JSON.stringify(res)}`);
    } catch (err) {
      if (this.sessions.get(wsUrl) === placeholder) this.sessions.delete(wsUrl);
      log(`[!] attach failed (${target.title || wsUrl}): ${err?.message || err}`);
    }
  }

  async verifyEntry(entry) {
    if (!entry || entry.connecting || entry.session.closed) return;
    try {
      const check = await entry.session.evaluate(
        `(() => { const r = window.__agPixelCompanionRuntime; return r ? { alive: true, hash: r.codeHash } : { alive: false }; })()`,
        2500
      );
      if (!check?.alive || check.hash !== this.bundle.codeHash) {
        await this.refreshEntryScript(entry);
        await entry.session.evaluate(this.bundle.expr).catch(() => {});
      }
    } catch {}
  }

  async tick() {
    if (this.busy) return { skipped: true };
    this.busy = true;
    try {
      const port = readPort();
      if (!port) return { port: null, attached: 0 };
      let pages;
      try {
        pages = await listEligiblePages(port);
      } catch {
        return { port, attached: this.sessions.size, unreachable: true };
      }

      const activeUrls = new Set(pages.map((p) => p.webSocketDebuggerUrl));
      for (const staleUrl of this.nonHostUrls) {
        if (!activeUrls.has(staleUrl)) this.nonHostUrls.delete(staleUrl);
      }
      for (const [wsUrl, entry] of this.sessions.entries()) {
        if (entry.connecting) continue;
        if (entry.session.closed || !activeUrls.has(wsUrl)) {
          entry.session.close();
          this.sessions.delete(wsUrl);
        }
      }

      await Promise.allSettled(
        pages.map((page) => {
          const wsUrl = page.webSocketDebuggerUrl;
          if (this.nonHostUrls.has(wsUrl)) return Promise.resolve();
          const existing = this.sessions.get(wsUrl);
          if (!existing) return this.attachTarget(page);
          return this.verifyEntry(existing);
        })
      );

      const attachedCount = [...this.sessions.values()].filter((e) => e && !e.connecting && !e.session.closed).length;
      return { port, attached: attachedCount, pages: pages.map((p) => p.title || p.url) };
    } finally {
      this.busy = false;
      this.scheduleNextTick();
    }
  }

  watchConfigFile() {
    try {
      const dir = path.dirname(CONFIG_FILE);
      const base = path.basename(CONFIG_FILE).toLowerCase();
      fs.mkdirSync(dir, { recursive: true });
      this.fsw = fs.watch(dir, { persistent: false }, (_ev, filename) => {
        if (!this.running) return;
        if (filename && path.basename(String(filename)).toLowerCase() !== base) return;
        if (Date.now() < this.selfWriteUntil) return;
        clearTimeout(this.reloadTimer);
        this.reloadTimer = setTimeout(async () => {
          if (!this.running) return;
          this.updateConfigInMemory(readConfig());
          const pushExpr = buildConfigPushExpr(this.config);
          for (const entry of this.sessions.values()) {
            if (!entry || entry.connecting || entry.session.closed) continue;
            await entry.session.evaluate(pushExpr).catch(() => {});
          }
          this.scheduleRefreshAllEntryScripts();
        }, 160);
        this.reloadTimer.unref?.();
      });
      this.fsw.unref?.();
    } catch {}
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.claimPid();
    log(`[boot] Pixel Companion Daemon started (pid=${process.pid}, root=${ROOT_DIR})`);
    this.watchConfigFile();
    void this.tick();
  }

  async stop(cleanPageDom = true) {
    this.running = false;
    clearTimeout(this.pollTimer);
    clearTimeout(this.reloadTimer);
    clearTimeout(this.entryScriptTimer);
    this.pollTimer = this.reloadTimer = this.entryScriptTimer = null;
    if (this.fsw) { try { this.fsw.close(); } catch {} this.fsw = null; }
    const entries = [...this.sessions.values()].filter((e) => e && !e.connecting && !e.session.closed);
    await Promise.allSettled(
      entries.map(async (entry) => {
        if (entry.scriptId) {
          await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId }).catch(() => {});
        }
        await entry.session.send('Runtime.removeBinding', { name: BINDING_NAME }).catch(() => {});
        if (cleanPageDom) {
          await entry.session.evaluate(REMOVE_EXPRESSION, 2500).catch(() => {});
        }
        entry.session.close();
      })
    );
    this.sessions.clear();
    this.nonHostUrls.clear();
    this.releasePid();
    log('[stop] Pixel Companion Daemon stopped');
  }
}

async function runRemoveOnce() {
  const port = readPort();
  if (!port) { console.log(JSON.stringify({ ok: true, removed: 0, reason: 'no-port' })); return; }
  const pages = await listEligiblePages(port);
  let removed = 0;
  for (const page of pages) {
    let session = null;
    try {
      session = await CdpSession.connect(page.webSocketDebuggerUrl);
      await session.evaluate(REMOVE_EXPRESSION);
      removed += 1;
    } catch {} finally {
      session?.close();
    }
  }
  console.log(JSON.stringify({ ok: true, removed }));
}

const args = new Set(process.argv.slice(2));
if (args.has('--remove')) {
  runRemoveOnce().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });
} else if (args.has('--once')) {
  const daemon = new PixelCompanionDaemon();
  daemon.tick().then(async (res) => {
    console.log(JSON.stringify({ ok: true, ...res }, null, 2));
    await daemon.stop(false);
    process.exit(0);
  }).catch(async (err) => {
    console.error(err);
    await daemon.stop(false);
    process.exit(1);
  });
} else {
  const daemon = new PixelCompanionDaemon();
  daemon.start();
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await daemon.stop(true);
    process.exit(0);
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
    process.on(sig, () => { void shutdown(); });
  }
  process.on('uncaughtException', (err) => log(`[!] uncaughtException: ${err?.stack || err}`));
  process.on('unhandledRejection', (err) => log(`[!] unhandledRejection: ${err?.stack || err}`));
}
