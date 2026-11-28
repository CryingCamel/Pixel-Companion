const maximumHeight = 270;
const edgeInset = 12;

function sameRect(a, b) {
  return a === b || Boolean(a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);
}

function projectComposer(placement, next, widthLimit) {
  const { frame, anchor, blocked } = placement;
  if (sameRect(frame, next)) return placement;
  const left = anchor.x - frame.x;
  const right = frame.width - left - anchor.width;
  const bias = left - right;
  const gutter = Math.max(0, Math.min(24, left, right));
  const width = Math.max(1, Math.min(widthLimit, next.width - Math.abs(bias) - gutter * 2));
  const x = Math.round(next.x + Math.max(0, Math.min(next.width - width, (next.width + bias - width) / 2)));
  const y = anchor.y + next.y + next.height - frame.y - frame.height;
  return {
    anchor: { ...anchor, x, y, width },
    blocked: blocked && { ...blocked, x: blocked.x + x - anchor.x, y: blocked.y + y - anchor.y },
  };
}

function companionBounds(anchor, work) {
  const x = Math.max(work.x, anchor.x + edgeInset);
  const right = Math.min(work.x + work.width, anchor.x + anchor.width - edgeInset);
  const bottom = Math.min(work.y + work.height, anchor.y);
  const width = right - x;
  const height = Math.min(maximumHeight, bottom - work.y);
  return width >= 120 && height >= 84 ? { x, y: bottom - height, width, height } : null;
}

function localObstacle(stage, blocked) {
  const bottom = stage.y + stage.height;
  if (!blocked || blocked.x >= stage.x + stage.width || blocked.x + blocked.width <= stage.x
      || blocked.y >= bottom || blocked.y + blocked.height <= stage.y) return null;
  return { x: blocked.x - stage.x, y: blocked.y - bottom, width: blocked.width, height: blocked.height };
}

function startDrop(from, to, now) {
  const distance = to - from;
  return {
    from, to, now,
    duration: Math.min(195, Math.max(96, Math.sqrt(distance) * 12)),
    rebound: Math.min(7, Math.max(3, distance / 17)),
  };
}

function dropFrame(drop, now) {
  const elapsed = now - drop.now;
  if (elapsed < drop.duration) {
    const t = Math.max(0, elapsed / drop.duration);
    return { floor: Math.round(drop.from + (drop.to - drop.from) * t * t), done: false };
  }
  const after = elapsed - drop.duration;
  if (after >= 156) return { floor: drop.to, done: true };
  const first = after < 96;
  const phase = first ? after / 96 : (after - 96) / 60;
  const height = drop.rebound * (first ? 1 : 0.35) * 4 * phase * (1 - phase);
  return { floor: Math.round(drop.to - height), done: false };
}

module.exports = { companionBounds, localObstacle, startDrop, dropFrame, sameRect, projectComposer };
