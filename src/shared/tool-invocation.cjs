'use strict';

function uniqueCandidates(candidates) {
  const seen = new Set();
  return candidates.filter((candidate) => {
    const key = JSON.stringify([candidate.file, candidate.args]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function npmProbeCandidates(options = {}) {
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const execPath = options.execPath || process.execPath;
  const candidates = [];

  // npm exposes the exact CLI entry point while running an npm script. Calling
  // it through Node avoids Windows' inability to exec .cmd shims directly.
  if (env.npm_execpath) {
    candidates.push({
      file: env.npm_node_execpath || execPath,
      args: [env.npm_execpath, '--version'],
      source: 'npm_execpath'
    });
  }

  if (platform === 'win32') {
    candidates.push({
      file: env.ComSpec || env.COMSPEC || 'cmd.exe',
      args: ['/d', '/s', '/c', 'npm --version'],
      source: 'windows-command-shim'
    });
  } else {
    candidates.push({ file: 'npm', args: ['--version'], source: 'path' });
  }

  return uniqueCandidates(candidates);
}

module.exports = { npmProbeCandidates };
