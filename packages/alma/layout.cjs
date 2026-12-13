const maximumHeight = 270;
const edgeInset = 2;
const stableWindowSpan = maximumHeight + 270;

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
  const floor = Math.min(work.y + work.height, anchor.y);
  const width = right - x;
  const stageHeight = Math.min(maximumHeight, floor - work.y);
  if (width < 100 || stageHeight < 84) return null;
  // 浮窗底边固定锚定在输入框卡片底边（聊天页内恒定不动），顶部预留充足透明高度：
  // 上传/删除附件或增减输入行数时 OS 窗口本身 0 移动，升降动画全部在 GPU 渲染层以原生刷新率完成
  const cardBottom = Math.min(work.y + work.height, Math.max(floor, anchor.y + (anchor.height || 0)));
  const top = Math.max(work.y, Math.min(floor - stageHeight, cardBottom - stableWindowSpan));
  const height = cardBottom - top;
  const floorOffset = Math.max(0, cardBottom - floor);
  return {
    x, y: top, width, height,
    stageHeight,
    floor,
    floorOffset,
    stageRect: { x, y: floor - stageHeight, width, height: stageHeight },
  };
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
