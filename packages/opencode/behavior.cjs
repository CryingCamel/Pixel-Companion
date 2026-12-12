// SPDX-License-Identifier: GPL-3.0-only
// Presets adapted from the Antigravity Pixel Companion runtime, 2026-11-28.
const timings = [
  { key: 'roamMinutes', label: '自由活动时长', min: 0.5, max: 30, step: 0.5, unit: '分钟' },
  { key: 'restMinutes', label: '默认布局休息时长', min: 0.5, max: 20, step: 0.5, unit: '分钟' },
  { key: 'actionIntervalSec', label: '动作与特效切换间隔', min: 0.5, max: 10, step: 0.1, unit: '秒' },
  { key: 'walkIntervalSec', label: '散步换位间隔', min: 1, max: 20, step: 0.5, unit: '秒' },
];
const weights = {
  gesture: '日常表情与专属动作', effect: '角色头顶特效展示', jump: '跳跃与跨塔叠叠乐',
  theater: '伙伴双人小剧场', snack: '喂甜甜圈／喝咖啡', rainbow: '小紫猫随机彩虹彩蛋', toss: '偶尔自行抛起弹跳',
};
const symbolWeights = { original: '角色原有专属特效', heart: '爱心特效', spark: '星芒特效', note: '音符特效' };

const presets = {
  balanced: {
    label: '均衡默认',
    value: {
      roamMinutes: 9.5, restMinutes: 4.5, actionIntervalSec: 1.3, walkIntervalSec: 4.8,
      weights: { gesture: 50, effect: 40, jump: 45, toss: 20, snack: 30, theater: 45, rainbow: 35 },
      symbolWeights: { original: 25, heart: 25, spark: 25, note: 25 },
    },
  },
  lively: {
    label: '热闹活泼',
    value: {
      roamMinutes: 15, restMinutes: 2, actionIntervalSec: 0.8, walkIntervalSec: 2.5,
      weights: { gesture: 60, effect: 55, jump: 70, toss: 35, snack: 40, theater: 75, rainbow: 55 },
      symbolWeights: { original: 25, heart: 30, spark: 30, note: 15 },
    },
  },
  calm: {
    label: '安静陪伴',
    value: {
      roamMinutes: 5, restMinutes: 8, actionIntervalSec: 3.5, walkIntervalSec: 9,
      weights: { gesture: 55, effect: 30, jump: 15, toss: 0, snack: 35, theater: 25, rainbow: 20 },
      symbolWeights: { original: 40, heart: 25, spark: 20, note: 15 },
    },
  },
  fxShow: {
    label: '特效狂欢',
    value: {
      roamMinutes: 12, restMinutes: 2.5, actionIntervalSec: 0.9, walkIntervalSec: 4,
      weights: { gesture: 25, effect: 95, jump: 30, toss: 10, snack: 25, theater: 45, rainbow: 90 },
      symbolWeights: { original: 15, heart: 35, spark: 35, note: 15 },
    },
  },
};

function normalizeBehavior(input) {
  const defaults = presets.balanced.value;
  function value(num, low, high, step, fallback) {
    const bounded = Math.min(high, Math.max(low, Number.isFinite(num) ? num : fallback));
    return Number((Math.round(bounded / step) * step).toFixed(1));
  }
  const result = {};
  for (const { key, min, max, step } of timings) {
    result[key] = value(input?.[key], min, max, step, defaults[key]);
  }
  for (const [group, labels] of Object.entries({ weights, symbolWeights })) {
    result[group] = {};
    for (const key of Object.keys(labels)) result[group][key] = value(input?.[group]?.[key], 0, 100, 1, defaults[group][key]);
  }
  return result;
}

for (const preset of Object.values(presets)) preset.value = normalizeBehavior(preset.value);
module.exports = { timings, weights, symbolWeights, presets, normalizeBehavior };
