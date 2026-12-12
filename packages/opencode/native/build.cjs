// SPDX-License-Identifier: GPL-3.0-only
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const windows = process.env.WINDIR;
const compiler = path.join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
if (!fs.existsSync(compiler)) {
  throw new Error('C# compiler unavailable: ' + compiler);
}
const gac = path.join(windows, 'Microsoft.NET', 'assembly', 'GAC_MSIL');
const references = ['UIAutomationClient', 'UIAutomationTypes', 'WindowsBase'].map((name) => {
  const directory = path.join(gac, name);
  const assembly = fs.readdirSync(directory)
    .map((version) => path.join(directory, version, name + '.dll'))
    .find((file) => fs.existsSync(file));
  if (!assembly) throw new Error('Windows assembly unavailable: ' + name);
  return '/reference:' + assembly;
});

for (const [name, target, dependencies] of [
  ['ComposerBounds', 'exe', references],
  ['FollowOpenCode', 'winexe', []],
]) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const source = path.join(__dirname, name + '.cs');
  const output = path.join(__dirname, name + '.exe');
  if (fs.existsSync(output) && fs.statSync(output).mtimeMs >= fs.statSync(source).mtimeMs) continue;
  const result = spawnSync(compiler, [
    '/nologo', '/target:' + target, '/optimize+', '/out:' + output, ...dependencies, source,
  ], { stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}