'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

class AuditService {
  constructor({ userDataPath, appInfo = {} }) {
    this.filePath = path.join(userDataPath, 'audit', 'forgeflow-audit.jsonl');
    this.appInfo = appInfo;
    this.queue = Promise.resolve();
  }

  async initialize() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try { await fs.chmod(path.dirname(this.filePath), 0o700); } catch {}
  }

  append(event, details = {}) {
    const entry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      event: String(event || 'unknown').slice(0, 120),
      appVersion: this.appInfo.version || null,
      details: structuredClone(details || {})
    };
    const operation = async () => {
      await this.initialize();
      await fs.appendFile(this.filePath, `${JSON.stringify(entry)}\n`, { encoding: 'utf8', mode: 0o600 });
      try { await fs.chmod(this.filePath, 0o600); } catch {}
      return entry;
    };
    this.queue = this.queue.then(operation, operation);
    return this.queue;
  }

  async list(limit = 250) {
    await this.queue.catch(() => {});
    const text = await fs.readFile(this.filePath, 'utf8').catch((error) => error.code === 'ENOENT' ? '' : Promise.reject(error));
    return text.split(/\r?\n/).filter(Boolean).slice(-Math.min(Math.max(Number(limit) || 250, 1), 5000)).reverse().map((line) => JSON.parse(line));
  }

  async exportTo(destinationPath, format = 'json') {
    const entries = await this.list(5000);
    if (format === 'csv') {
      const quote = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const rows = [['timestamp', 'event', 'repository', 'profile', 'sha', 'result', 'note'].map(quote).join(',')];
      for (const item of [...entries].reverse()) rows.push([item.timestamp, item.event, item.details?.repository, item.details?.profileId, item.details?.sha, item.details?.result, item.details?.note].map(quote).join(','));
      await fs.writeFile(destinationPath, `${rows.join('\r\n')}\r\n`, { mode: 0o600 });
    } else {
      await fs.writeFile(destinationPath, JSON.stringify({ format: 'forgeflow-audit', version: 1, entries: [...entries].reverse() }, null, 2), { mode: 0o600 });
    }
    return { filePath: destinationPath, count: entries.length };
  }
}

module.exports = { AuditService };
