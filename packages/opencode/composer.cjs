// SPDX-License-Identifier: GPL-3.0-only
const { spawn } = require('node:child_process');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { isDeepStrictEqual: sameRect } = require('node:util');

const refreshInterval = 40;
const idleInterval = 160;

function toRect(value) {
  return Array.isArray(value) && value.length === 4 && value.every(Number.isFinite)
    ? { x: value[0], y: value[1], width: value[2], height: value[3] }
    : null;
}

function trackComposer(onChange, { presenceOnly = false, onTelemetry = null } = {}) {
  let helper;
  let requested = null;
  let requestedFrame = null;
  let requestGeneration = 0;
  let pending = null;
  let latest = null;
  let latestTelemetry = null;
  let previewWindow = null;
  let preview = null;
  let inputWindow = null;
  let inputVisible = false;
  let failures = 0;
  let retryAt = 0;
  let nextSample = 0;

  function start() {
    helper = spawn(path.join(__dirname, 'native', 'ComposerBounds.exe'), presenceOnly ? ['--presence-only'] : [], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const child = helper;
    const lines = createInterface({ input: child.stdout });
    const ended = () => {
      if (helper !== child) return;
      helper = undefined;
      pending = latest = null;
      retryAt = Date.now() + Math.min(30000, 1000 * (2 ** failures));
      failures += 1;
    };
    child.on('error', ended);
    child.on('exit', ended);
    child.stdin.on('error', ended);
    lines.on('line', (line) => {
      if (helper !== child || !pending) return;
      const { generation, frame } = pending;
      pending = null;
      if (generation !== requestGeneration) return;

      let parsed = null;
      try { parsed = JSON.parse(line); } catch { return; }
      const rawAnchor = Array.isArray(parsed) ? parsed[0] : parsed?.anchor;
      const rawBlocked = Array.isArray(parsed) ? parsed[1] : parsed?.blocked;
      const imagePreview = Array.isArray(parsed) ? parsed[2] : parsed?.preview;
      const hasComposer = Array.isArray(parsed) ? parsed[3] : parsed?.hasComposer;

      const anchor = toRect(rawAnchor);
      const blocked = toRect(rawBlocked);
      const now = Date.now();
      failures = 0;

      if (parsed && !Array.isArray(parsed)) {
        const telemetry = {
          sessionId: typeof parsed.sessionId === 'string' && parsed.sessionId ? parsed.sessionId : null,
          modelName: typeof parsed.modelName === 'string' ? parsed.modelName : null,
          variant: typeof parsed.variant === 'string' ? parsed.variant : null,
          agent: typeof parsed.agent === 'string' ? parsed.agent : null,
          submitName: typeof parsed.submitName === 'string' ? parsed.submitName : null,
          promptLen: Number.isInteger(parsed.promptLen) ? parsed.promptLen : -1,
          promptHead: typeof parsed.promptHead === 'string' ? parsed.promptHead : '',
          promptTail: typeof parsed.promptTail === 'string' ? parsed.promptTail : '',
          yieldMenu: parsed.yieldMenu === true,
          hasComposer: hasComposer === true,
        };
        const telemetryChanged = !sameRect(telemetry, latestTelemetry);
        latestTelemetry = telemetry;
        if (telemetryChanged && typeof onTelemetry === 'function') {
          try { onTelemetry(telemetry); } catch {}
        }
      }

      const previousPreview = previewWindow === requested ? preview : null;
      if (imagePreview === false || Array.isArray(imagePreview)) {
        previewWindow = requested;
        preview = imagePreview === false ? null : { image: toRect(imagePreview) };
      }
      const currentPreview = previewWindow === requested ? preview : null;
      const previewChanged = Boolean(previousPreview) !== Boolean(currentPreview)
        || !sameRect(previousPreview?.image, currentPreview?.image);
      const confirmedAbsent = hasComposer === false && imagePreview === false;
      const wasVisible = inputVisible;
      if (hasComposer === true) inputVisible = true;
      else if (confirmedAbsent) inputVisible = false;
      const visibilityChanged = wasVisible !== inputVisible;

      if (!anchor && !currentPreview) {
        nextSample = now + (inputVisible ? refreshInterval : idleInterval);
        if (!confirmedAbsent && latest && now - latest.seenAt < idleInterval) {
          if (previewChanged) onChange();
          return;
        }
      }
      const changed = !sameRect(anchor, latest?.anchor ?? null) || !sameRect(blocked, latest?.blocked ?? null)
        || (anchor && !sameRect(frame, latest?.frame));
      latest = anchor && { anchor, blocked, frame, seenAt: now };
      if (changed || previewChanged || visibilityChanged) onChange();
    });
  }

  return {
    imageBounds(handle) {
      return handle === previewWindow ? preview?.image ?? null : null;
    },
    hasVisibleInput(handle) {
      return handle === inputWindow && inputVisible;
    },
    telemetry() {
      return latestTelemetry;
    },
    read(handle, frame = null) {
      const now = Date.now();
      if (requested !== handle) {
        requested = handle;
        requestGeneration += 1;
        latest = null;
        latestTelemetry = null;
        nextSample = 0;
        if (handle && inputWindow !== handle) {
          inputWindow = handle;
          inputVisible = false;
          previewWindow = null;
          preview = null;
        }
      }
      if (!sameRect(requestedFrame, frame)) {
        requestedFrame = frame;
        nextSample = 0;
      }
      if (!handle) return null;
      if (pending && now - pending.started > 2400) {
        helper.kill();
        return null;
      }
      if (!helper && now >= retryAt) start();
      if (helper && !pending && now >= nextSample) {
        pending = { generation: requestGeneration, frame, started: now };
        nextSample = now + refreshInterval;
        helper.stdin.write(String(handle) + '\n');
      }
      return latest;
    },
    close() {
      requested = pending = latest = latestTelemetry = null;
      helper?.kill();
      helper = undefined;
    },
  };
}

module.exports = { trackComposer };