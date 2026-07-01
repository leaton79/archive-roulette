const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function readText(relativePath) {
  return readFileSync(path.join(root, relativePath), 'utf8');
}

function readJson(relativePath) {
  return JSON.parse(readText(relativePath));
}

function assertAsset(relativePath) {
  assert.equal(existsSync(path.join(root, relativePath)), true, `missing ${relativePath}`);
}

test('Chrome manifest keeps the existing new-tab extension contract', () => {
  const manifest = readJson('manifest.json');

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'Archive Roulette');
  assert.equal(manifest.version, '1.0.0');
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.chrome_url_overrides, { newtab: 'newtab.html' });
  assert.deepEqual(manifest.background, {
    service_worker: 'background.js',
    type: 'module'
  });
  assert.equal(manifest.browser_specific_settings, undefined);

  assertAsset(manifest.chrome_url_overrides.newtab);
  assertAsset(manifest.background.service_worker);
  for (const iconPath of Object.values(manifest.icons)) {
    assertAsset(iconPath);
  }
  for (const iconPath of Object.values(manifest.action.default_icon)) {
    assertAsset(iconPath);
  }
});

test('Firefox manifest declares WebExtensions new-tab support', () => {
  const manifest = readJson('manifest.firefox.json');

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'Archive Roulette');
  assert.equal(manifest.version, '1.0.0');
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.chrome_url_overrides, { newtab: 'newtab.html' });
  assert.deepEqual(manifest.background, {
    scripts: ['background.js'],
    service_worker: 'background.js'
  });
  assert.equal(manifest.browser_specific_settings.gecko.id, 'archive-roulette@lanceeaton.com');
  assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, '121.0');

  assertAsset(manifest.chrome_url_overrides.newtab);
  assertAsset(manifest.background.service_worker);
  for (const scriptPath of manifest.background.scripts) {
    assertAsset(scriptPath);
  }
  for (const iconPath of Object.values(manifest.icons)) {
    assertAsset(iconPath);
  }
  for (const iconPath of Object.values(manifest.action.default_icon)) {
    assertAsset(iconPath);
  }
});
