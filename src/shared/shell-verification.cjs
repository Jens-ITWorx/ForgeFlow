const fs = require('node:fs');
const path = require('node:path');

function normalizeRelativePosixPath(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Shell validation path must be a non-empty string.');
  }
  const trimmed = value.trim();
  if (path.isAbsolute(trimmed) || /^[A-Za-z]:[\\/]/.test(trimmed)) {
    throw new Error('Shell validation path must be relative to the project root.');
  }
  const normalized = trimmed.replace(/\\/g, '/').replace(/^\.\//, '');
  if (normalized.split('/').some((segment) => segment === '..')) {
    throw new Error('Shell validation path may not escape the project root.');
  }
  return normalized;
}

function bashSyntaxCheckInvocation(root, scriptPath = 'examples/server/forgeflow-deploy') {
  if (typeof root !== 'string' || !root.trim()) {
    throw new Error('Project root is required for shell validation.');
  }
  const relativeScriptPath = normalizeRelativePosixPath(scriptPath);
  const scriptText = fs.readFileSync(path.join(root, ...relativeScriptPath.split('/')), 'utf8');
  return {
    command: 'bash',
    args: ['-n'],
    options: {
      cwd: root,
      input: scriptText.replace(/\r\n?/g, '\n'),
      encoding: 'utf8',
      windowsHide: true
    }
  };
}

function bashSyntaxCheckFromTextInvocation(scriptText) {
  if (typeof scriptText !== 'string' || !scriptText.trim()) {
    throw new Error('Shell script text is required for syntax validation.');
  }
  return {
    command: 'bash',
    args: ['-n'],
    options: {
      input: scriptText,
      encoding: 'utf8',
      windowsHide: true
    }
  };
}

function shouldRunExternalBash(platform = process.platform) {
  return platform !== 'win32';
}

function validateShellScriptStructure(scriptText) {
  if (typeof scriptText !== 'string' || !scriptText.trim()) {
    throw new Error('Shell script text is required for structural validation.');
  }
  if (scriptText.includes('\0')) {
    throw new Error('Shell script may not contain NUL bytes.');
  }
  const normalized = scriptText.replace(/\r\n/g, '\n');
  const firstLine = normalized.split('\n', 1)[0];
  if (!/^#!\/(?:usr\/bin\/env bash|bin\/bash)$/.test(firstLine)) {
    throw new Error('Server deployment script must declare Bash in its shebang.');
  }
  if (!/^set -E?euo pipefail$/m.test(normalized)) {
    throw new Error('Server deployment script must enable strict Bash error handling.');
  }
  for (const marker of [
    'readonly CONFIG_FILE="/etc/forgeflow/targets.conf"',
    'Target configuration must be owned by root',
    'flock -n 9',
    'git -C "$APP_DIR" fetch',
    'git -C "$APP_DIR" reset --hard "$SHA"',
    'docker compose -f "$COMPOSE_FILE" up -d --build',
    'write_status "healthy"',
    'write_status "unhealthy"'
  ]) {
    if (!normalized.includes(marker)) {
      throw new Error(`Server deployment script is missing required safety marker: ${marker}`);
    }
  }
  return true;
}

module.exports = {
  bashSyntaxCheckInvocation,
  bashSyntaxCheckFromTextInvocation,
  normalizeRelativePosixPath,
  shouldRunExternalBash,
  validateShellScriptStructure
};
