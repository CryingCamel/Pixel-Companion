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

function trackComposer(onChange, { presenceOnly = false } = {}) {
  let helper;
  let requested = null;
  let requestedFrame = null;
  let requestGeneration = 0;
  let pending = null;
  let latest = null;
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
      const [rawAnchor, rawBlocked, imagePreview, hasComposer] = JSON.parse(line) ?? [];
      const anchor = toRect(rawAnchor), blocked = toRect(rawBlocked);
      const now = Date.now();
      failures = 0;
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
        // Retain usable geometry only when the probe could not verify the page.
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
    read(handle, frame = null) {
      const now = Date.now();
      if (requested !== handle) {
        requested = handle;
        requestGeneration += 1;
        latest = null;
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
      requested = pending = latest = null;
      helper?.kill();
      helper = undefined;
    },
  };
}

module.exports = { trackComposer };
