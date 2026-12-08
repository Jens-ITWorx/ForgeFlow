'use strict';

const path = require('node:path');

function normalizeBaseUrl(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw) throw new Error('Gitea URL is required.');
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only HTTP and HTTPS URLs are supported.');
  if (url.username || url.password) throw new Error('Do not include credentials in the Gitea URL.');
  const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (url.protocol !== 'https:' && !loopback.has(url.hostname.toLowerCase())) {
    throw new Error('Gitea must use HTTPS so access tokens are never sent over plaintext HTTP. Loopback HTTP is allowed for local development only.');
  }
  url.hash = '';
  url.search = '';
  return url.toString().replace(/\/$/, '');
}

function assertSafeRepositoryPath(value) {
  if (!value || typeof value !== 'string') throw new Error('A repository path is required.');
  if (value.includes('\0')) throw new Error('Invalid repository path.');
  return path.resolve(value);
}

function assertRepositoryRelativePath(value) {
  const filePath = String(value || '');
  if (!filePath || filePath.includes('\0')) throw new Error('A repository-relative file path is required.');
  const normalized = filePath.replace(/\\/g, '/');
  if (path.posix.isAbsolute(normalized) || /^[a-zA-Z]:\//.test(normalized)) throw new Error('Absolute file paths are not allowed.');
  if (normalized.split('/').some((segment) => segment === '..')) throw new Error('File path may not escape the repository.');
  return normalized.replace(/^\.\//, '');
}

function assertRepositoryRelativePaths(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter(Boolean).map(assertRepositoryRelativePath))];
}

function assertCommitMessage(value) {
  const message = String(value || '').trim();
  if (!message) throw new Error('Enter a commit message.');
  if (message.length > 5000) throw new Error('Commit message is too long.');
  if (message.includes('\0')) throw new Error('Commit message contains an invalid character.');
  return message;
}

function assertFullCommitSha(value) {
  const sha = String(value || '').trim();
  if (!/^[a-f0-9]{40,64}$/i.test(sha)) throw new Error('A full commit SHA is required.');
  return sha.toLowerCase();
}

function assertWorkflowFile(value) {
  const workflow = assertRepositoryRelativePath(String(value || '').trim());
  if (!/^[a-zA-Z0-9._/-]+\.ya?ml$/i.test(workflow)) throw new Error('Workflow file must be a YAML filename.');
  return workflow;
}


function assertBranchName(value) {
  const branch = String(value || '').trim();
  if (!branch) throw new Error('A branch name is required.');
  if (branch.length > 255) throw new Error('The branch name is too long.');
  if (branch === '@' || branch.startsWith('-') || branch.startsWith('/') || branch.endsWith('/') || branch.endsWith('.')) throw new Error('The branch name is invalid.');
  if (branch.includes('..') || branch.includes('@{') || branch.includes('//') || /[\x00-\x20\x7f~^:?*\[\\]/.test(branch)) throw new Error('The branch name is invalid.');
  if (branch.split('/').some((part) => !part || part.startsWith('.') || part.endsWith('.lock'))) throw new Error('The branch name is invalid.');
  return branch;
}

function assertEnvironmentName(value) {
  const environment = String(value || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(environment)) {
    throw new Error('Environment must use 1-64 lowercase letters, numbers, dots, dashes or underscores.');
  }
  return environment;
}

function assertWorkflowFileName(value) {
  const workflow = assertWorkflowFile(value);
  if (workflow.includes('/')) throw new Error('Workflow must be a filename from .gitea/workflows, not a path.');
  return workflow;
}

function assertDeploymentRequest(profile, sha) {
  if (!profile) throw new Error('Deployment profile not found.');
  assertFullCommitSha(sha);
  assertWorkflowFileName(profile.workflowFile);
  assertBranchName(profile.branch);
  assertEnvironmentName(profile.environment);
  assertHttpUrl(profile.statusUrl, { label: 'Application status URL' });
}

function assertHttpUrl(value, { optional = false, label = 'URL', allowUnraidTemplate = false } = {}) {
  const raw = String(value || '').trim();
  if (!raw && optional) return '';
  if (!raw) throw new Error(`${label} is required.`);
  const validationValue = allowUnraidTemplate ? raw.replace(/\[IP\]/gi, '127.0.0.1').replace(/\[PORT(?::\d+)?\]/gi, '8080') : raw;
  const url = new URL(validationValue);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`${label} must use HTTP or HTTPS.`);
  if (url.username || url.password) throw new Error(`${label} may not contain credentials.`);
  return allowUnraidTemplate ? raw : url.toString();
}

function assertCloneRemote(value) {
  const remote = String(value || '').trim();
  if (!remote || remote.includes('\0')) throw new Error('Clone URL is required.');
  const scp = /^(?:[^@\s]+@)?[^:\s]+:[^\s]+$/.test(remote) && !remote.includes('://');
  if (scp) return remote;
  const url = new URL(remote);
  if (!['http:', 'https:', 'ssh:', 'git:'].includes(url.protocol)) throw new Error('Unsupported Git remote protocol.');
  if (url.password) throw new Error('Do not include a password in the clone URL.');
  return remote;
}

module.exports = {
  normalizeBaseUrl,
  assertSafeRepositoryPath,
  assertRepositoryRelativePath,
  assertRepositoryRelativePaths,
  assertCommitMessage,
  assertFullCommitSha,
  assertWorkflowFile,
  assertWorkflowFileName,
  assertBranchName,
  assertEnvironmentName,
  assertDeploymentRequest,
  assertHttpUrl,
  assertCloneRemote
};
