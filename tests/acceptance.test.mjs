import test from 'node:test';
import assert from 'node:assert/strict';
import { readAcceptanceConfig } from '../scripts/acceptance.mjs';

test('acceptance harness requires an explicit complete environment', () => {
  assert.throws(() => readAcceptanceConfig({}), /Missing acceptance environment variables/);
  const config = readAcceptanceConfig({ FORGEFLOW_GITEA_URL: 'https://gitea.test/', FORGEFLOW_GITEA_TOKEN: 'token', FORGEFLOW_REPOSITORY: 'owner/app', FORGEFLOW_LOCAL_PATH: 'C:/Projects/App', FORGEFLOW_BRANCH: 'main', FORGEFLOW_STATUS_URL: 'https://app.test/status', FORGEFLOW_HEALTH_URL: 'https://app.test/health' });
  assert.equal(config.baseUrl, 'https://gitea.test');
  assert.equal(config.workflow, 'deploy.yml');
  assert.throws(() => readAcceptanceConfig({ ...process.env, FORGEFLOW_GITEA_URL: 'x', FORGEFLOW_GITEA_TOKEN: 'x', FORGEFLOW_REPOSITORY: 'invalid', FORGEFLOW_LOCAL_PATH: 'x', FORGEFLOW_BRANCH: 'x', FORGEFLOW_STATUS_URL: 'x', FORGEFLOW_HEALTH_URL: 'x' }), /owner\/repository/);
});
