// SPDX-License-Identifier: GPL-3.0-only
const { spawn } = require('node:child_process');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { isDeepStrictEqual: sameRect } = require('node:util');

const activeInterval = 24;
const steadyInterval = 50;
const backgroundInterval = 320;
const idleInterval = 180;
const absentDebounceCount = 3;
const absentDebounceMs = 260;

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
  let absentStreak = 0;
  let absentSince = 0;
  let activeUntil = 0;
  let foregroundMode = true;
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
          threadTitle: typeof parsed.threadTitle === 'string' && parsed.threadTitle ? parsed.threadTitle : null,
          modelName: typeof parsed.modelName === 'string' ? parsed.modelName : null,
          variant: typeof parsed.variant === 'string' ? parsed.variant : null,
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
      let debouncedAbsent = false;
      if (hasComposer === true) {
        inputVisible = true;
        absentStreak = 0;
        absentSince = 0;
      } else if (confirmedAbsent) {
        if (inputVisible) {
          absentStreak += 1;
          if (!absentSince) absentSince = now;
          if (absentStreak >= absentDebounceCount || (now - absentSince) >= absentDebounceMs) {
            inputVisible = false;
            absentStreak = 0;
            absentSince = 0;
          } else {
            debouncedAbsent = true;
          }
        }
      }
      const visibilityChanged = wasVisible !== inputVisible;

      if (!anchor && !currentPreview) {
        if (debouncedAbsent && latest) {
          // 防抖窗口内保持上次有效锚点，避免单帧 UIA 重建引发闪隐
          nextSample = now + activeInterval;
          if (previewChanged) onChange();
          return;
        }
        nextSample = now + (inputVisible ? activeInterval : idleInterval);
        if (!confirmedAbsent && latest && now - latest.seenAt < idleInterval) {
          if (previewChanged) onChange();
          return;
        }
      }
      const changed = !sameRect(anchor, latest?.anchor ?? null) || !sameRect(blocked, latest?.blocked ?? null)
        || (anchor && !sameRect(frame, latest?.frame));
      if (changed) activeUntil = now + 650;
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
    read(handle, frame = null, { foreground = true, burst = false } = {}) {
      const now = Date.now();
      foregroundMode = foreground;
      if (burst) activeUntil = Math.max(activeUntil, now + 450);
      if (requested !== handle) {
        requested = handle;
        requestGeneration += 1;
        latest = null;
        latestTelemetry = null;
        absentStreak = 0;
        absentSince = 0;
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
        activeUntil = now + 700;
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
        const interval = !foregroundMode
          ? backgroundInterval
          : (now < activeUntil ? activeInterval : steadyInterval);
        nextSample = now + interval;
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
