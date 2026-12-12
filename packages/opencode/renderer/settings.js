const byId = (id) => document.getElementById(id);
const rows = [];
const presetButtons = new Map();
const phaseLabels = { roam: '自由活动', return: '返回默认布局', rest: '默认布局休息', edit: '编辑布局' };
let model;
let behavior;
let pending;
let saving;
let closing = false;

function showError(message = '') {
  byId('error').textContent = message;
  byId('error').hidden = !message;
}

function flush() {
  if (!saving && pending) {
    saving = (async () => {
      while (pending) {
        const value = pending;
        pending = null;
        try { await companion.saveBehavior(value); }
        catch (error) { pending ??= value; throw error; }
      }
    })().finally(() => { saving = null; });
  }
  return saving ?? Promise.resolve();
}

function change(next) {
  behavior = next;
  render();
  pending = structuredClone(behavior);
  showError();
  flush().catch(() => showError('设置保存失败，点「完成」重试。'));
}

function render() {
  for (const { group, key, unit, input, output } of rows) {
    const value = group === 'timings' ? behavior[key] : behavior[group][key];
    input.value = value;
    let text = value + (unit ?? '');
    if (!unit) {
      const sum = Object.values(behavior[group]).reduce((a, b) => a + b, 0);
      text = (sum ? Number((100 * value / sum).toFixed(1)) : 0) + '%';
    }
    output.value = text;
    input.setAttribute('aria-valuetext', unit ? text : '权重' + value + '，占比' + text);
  }
  for (const [key, button] of presetButtons) {
    button.setAttribute('aria-pressed', String(JSON.stringify(behavior) === JSON.stringify(model.presets[key].value)));
  }
}

function addRow(group, { key, label, min = 0, max = 100, step = 1, unit }) {
  const row = document.createElement('div');
  row.className = 'row';
  const name = document.createElement('label');
  const input = document.createElement('input');
  const output = document.createElement('output');
  input.id = group + '-' + key;
  Object.assign(input, { type: 'range', min, max, step });
  name.htmlFor = input.id;
  name.textContent = label;
  output.htmlFor.add(input.id);
  input.addEventListener('input', () => {
    if (group === 'timings') behavior[key] = input.valueAsNumber;
    else behavior[group][key] = input.valueAsNumber;
    change(behavior);
  });
  row.append(name, input, output);
  byId(group).append(row);
  rows.push({ group, key, input, output, unit });
}

async function finish() {
  if (closing) return;
  closing = true;
  try { await flush(); companion.closeSettings(); }
  catch { closing = false; showError('设置保存失败，点「完成」重试。'); }
}
companion.onSettingsClose(finish);
byId('close').onclick = byId('done').onclick = finish;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { event.preventDefault(); finish(); }
});
byId('switch').onclick = () => companion.togglePhase();
companion.onCycle((state) => {
  if (!state) return;
  const seconds = Math.max(0, Math.ceil(state.remaining / 1000));
  byId('phase').textContent = (phaseLabels[state.phase] ?? '等待伙伴') + ' · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  byId('switch').disabled = state.phase === 'edit';
});
companion.getSettings().then((data) => {
  model = data;
  behavior = data.behavior;
  for (const [key, preset] of Object.entries(model.presets)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = preset.label;
    button.onclick = () => change(structuredClone(preset.value));
    presetButtons.set(key, button);
    byId('presets').append(button);
  }
  for (const def of model.timings) addRow('timings', def);
  for (const group of ['weights', 'symbolWeights']) {
    for (const [key, label] of Object.entries(model[group])) addRow(group, { key, label });
  }
  byId('reset').onclick = () => change(structuredClone(model.presets.balanced.value));
  render();
}).catch(() => showError('无法读取伙伴设置，请关闭并重新打开。'));
