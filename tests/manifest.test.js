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

test('new tab page loads local extension assets and initializes the API bridge first', () => {
  const html = readText('newtab.html');
  const remoteAssetTags = html.match(/<(?:script|link)\b[^>]+(?:https?:)?\/\//gu) ?? [];
  const scriptSources = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/gu)].map((match) => match[1]);

  assert.deepEqual(remoteAssetTags, []);
  assert.deepEqual(scriptSources, ['browser-api.js', 'storage.js', 'newtab.js']);
  assert.match(html, /<link rel="stylesheet" href="newtab\.css">/u);
  assertAsset('browser-api.js');
});

test('extension scripts use extensionApi instead of Chrome-only extension APIs', () => {
  for (const relativePath of ['storage.js', 'background.js']) {
    const source = readText(relativePath);

    assert.doesNotMatch(source, /\bchrome\.(storage|runtime|action|tabs)\b/u, `${relativePath} uses chrome.* directly`);
    assert.doesNotMatch(source, /\bbrowser\.(storage|runtime|action|tabs)\b/u, `${relativePath} uses browser.* directly`);
    assert.match(source, /\bextensionApi\b/u, `${relativePath} should use extensionApi`);
  }

  const shim = readText('browser-api.js');
  assert.match(shim, /globalThis\.browser/u);
  assert.match(shim, /globalThis\.chrome/u);
  assert.match(shim, /globalThis\.extensionApi/u);
});

test('README documents Chrome and Firefox development flows', () => {
  const readme = readText('README.md');

  assert.match(readme, /Chrome and Firefox/u);
  assert.match(readme, /about:debugging#\/runtime\/this-firefox/u);
  assert.match(readme, /manifest\.firefox\.json/u);
  assert.match(readme, /npm test/u);
});
