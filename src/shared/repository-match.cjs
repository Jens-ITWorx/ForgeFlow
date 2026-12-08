'use strict';

function stripGitSuffix(value) {
  return value.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
}

function normalizeRemoteUrl(remote) {
  const raw = String(remote || '').trim();
  if (!raw) return null;

  const scp = raw.match(/^(?:[^@]+@)?([^:]+):(.+)$/);
  if (scp && !raw.includes('://') && !/^[a-zA-Z]:[\\/]/.test(raw)) {
    return { host: scp[1].toLowerCase(), path: stripGitSuffix(scp[2]).toLowerCase() };
  }

  try {
    const url = new URL(raw);
    return { host: url.hostname.toLowerCase(), path: stripGitSuffix(url.pathname).toLowerCase() };
  } catch {
    return { host: '', path: stripGitSuffix(raw.replace(/\\/g, '/')).toLowerCase() };
  }
}

function repositoryKey(repository) {
  return String(repository?.full_name || `${repository?.owner?.login || repository?.owner || ''}/${repository?.name || ''}`)
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();
}

function matchRemoteToRepository(remote, repositories) {
  const normalized = normalizeRemoteUrl(remote);
  if (!normalized) return null;
  return repositories.find((repository) => {
    const key = repositoryKey(repository);
    return normalized.path === key || normalized.path.endsWith(`/${key}`);
  }) || null;
}

module.exports = { normalizeRemoteUrl, repositoryKey, matchRemoteToRepository };
