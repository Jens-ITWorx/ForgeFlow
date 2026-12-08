'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

const TOOL_PROFILES = Object.freeze({
  editor: Object.freeze({
    code: ['--reuse-window', '--goto', '{file}:{line}'],
    'code.exe': ['--reuse-window', '--goto', '{file}:{line}'],
    codium: ['--reuse-window', '--goto', '{file}:{line}'],
    'codium.exe': ['--reuse-window', '--goto', '{file}:{line}'],
  }),
  terminal: Object.freeze({
    wt: ['-d', '{path}'],
    'wt.exe': ['-d', '{path}'],
  }),
});

function normalizeTool(tool, defaults, kind) {
  const source = tool && typeof tool === 'object' ? tool : {};
  const executable = String(source.executable || defaults.executable).trim();
  if (!executable || /[\r\n\0]/.test(executable)) throw new Error('Tool executable is invalid.');
  const profile = TOOL_PROFILES[kind]?.[executable.toLowerCase()];
  if (!profile) throw new Error(`Unsupported ${kind || 'external'} tool. Select a built-in trusted tool profile.`);
  return { executable, args: [...profile] };
}

function expandTool(tool, context) {
  const values = { path: context.path, file: context.file || context.path, line: String(context.line || 1) };
  return { executable: tool.executable, args: tool.args.map((argument) => argument.replace(/\{(path|file|line)\}/g, (_, key) => values[key])) };
}

class ExternalToolsService {
  constructor(store) { this.store = store; }

  launch(kind, repositoryPath, filePath = '', line = 1) {
    const root = path.resolve(repositoryPath);
    const candidate = filePath ? path.resolve(root, filePath) : root;
    if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) throw new Error('External tool target escapes the repository.');
    const defaults = kind === 'terminal'
      ? { executable: 'wt.exe', args: ['-d', '{path}'] }
      : { executable: 'code', args: ['--reuse-window', '--goto', '{file}:{line}'] };
    const configured = normalizeTool(this.store.data.preferences?.[kind], defaults, kind);
    const invocation = expandTool(configured, { path: root, file: candidate, line });
    const child = spawn(invocation.executable, invocation.args, { cwd: root, detached: true, stdio: 'ignore', windowsHide: false, shell: false });
    child.unref();
    return { launched: true, executable: invocation.executable };
  }
}

module.exports = { ExternalToolsService, normalizeTool, expandTool, TOOL_PROFILES };
