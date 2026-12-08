'use strict';

const crypto = require('node:crypto');

const FORMAT = 'forgeflow-config-backup';
const VERSION = 1;

function sanitizeConfiguration(data) {
  const source = structuredClone(data || {});
  if (source.gitea) source.gitea.encryptedToken = null;
  source.servers = (source.servers || []).map(({ encryptedPassword, encryptedPassphrase, ...server }) => server);
  source.operations = [];
  return source;
}

function deriveKey(passphrase, salt) {
  const secret = String(passphrase || '');
  if (secret.length < 12) throw new Error('Backup passphrase must contain at least 12 characters.');
  return crypto.scryptSync(secret, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

function createEncryptedBackup(data, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(passphrase, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify({ exportedAt: new Date().toISOString(), configuration: sanitizeConfiguration(data) }), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64')
  }, null, 2);
}

function readEncryptedBackup(serialized, passphrase) {
  let envelope;
  try { envelope = JSON.parse(String(serialized || '')); }
  catch { throw new Error('The selected file is not a valid ForgeFlow backup.'); }
  if (envelope.format !== FORMAT || envelope.version !== VERSION || envelope.kdf !== 'scrypt' || envelope.cipher !== 'aes-256-gcm') {
    throw new Error('Unsupported ForgeFlow backup format or version.');
  }
  try {
    const key = deriveKey(passphrase, Buffer.from(envelope.salt, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    const decoded = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
    const payload = JSON.parse(decoded.toString('utf8'));
    if (!payload.configuration || typeof payload.configuration !== 'object') throw new Error('Configuration payload is missing.');
    return payload;
  } catch (error) {
    if (/passphrase|payload/i.test(error.message)) throw error;
    throw new Error('The backup could not be decrypted. Check the passphrase and file integrity.');
  }
}

module.exports = { FORMAT, VERSION, sanitizeConfiguration, createEncryptedBackup, readEncryptedBackup };
