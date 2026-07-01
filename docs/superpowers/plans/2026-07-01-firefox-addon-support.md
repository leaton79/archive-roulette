# Firefox Add-on Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Firefox add-on support to Archive Roulette while preserving the existing Chrome new-tab extension workflow.

**Architecture:** Keep the Chrome manifest as `manifest.json` and add a Firefox-specific `manifest.firefox.json`. Use a small WebExtensions API compatibility bridge for extension pages, and use the same namespace resolution pattern inside `background.js` because Chrome service workers do not load scripts from `newtab.html`.

**Tech Stack:** Plain Manifest V3 WebExtension, HTML, CSS, vanilla JavaScript, Node.js built-in `node:test`.

## Global Constraints

- `manifest.json` remains the Chrome-focused manifest.
- `manifest.firefox.json` is the Firefox manifest.
- Firefox add-on ID is `archive-roulette@lanceeaton.com`.
- Firefox minimum version is `121.0` because the manifest includes both `background.scripts` and `background.service_worker`.
- No production dependencies.
- No bundler or framework conversion.
- No Mozilla Add-ons publishing, signing, or packaging automation.
- `newtab.html` must not load remote font assets from `fonts.googleapis.com` or `fonts.gstatic.com`.
- The existing UI, Internet Archive API behavior, filters, favorites, history, export, and import data shapes remain unchanged.

---

## File Structure

- Create `package.json`: project metadata and `npm test` script using `node --test`.
- Create `tests/manifest.test.js`: manifest, asset, namespace, local asset, and README regression tests.
- Create `manifest.firefox.json`: Firefox-specific Manifest V3 add-on manifest.
- Create `browser-api.js`: page-level WebExtensions API namespace bridge.
- Modify `newtab.html`: remove remote font assets and load `browser-api.js` before storage/application scripts.
- Modify `storage.js`: replace hard-coded `chrome.storage` calls with `extensionApi.storage`.
- Modify `background.js`: resolve `extensionApi` in the background context and replace hard-coded `chrome.*` calls.
- Modify `README.md`: document Chrome and Firefox development flows and testing.

---

### Task 1: Add Test Harness And Firefox Manifest

**Files:**
- Create: `package.json`
- Create: `tests/manifest.test.js`
- Create: `manifest.firefox.json`

**Interfaces:**
- Consumes: current `manifest.json`, `newtab.html`, `background.js`, and icon files.
- Produces: `npm test` command and `manifest.firefox.json` with Firefox WebExtensions metadata.

- [ ] **Step 1: Write the failing manifest tests**

Create `package.json`:

```json
{
  "name": "archive-roulette",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "test": "node --test"
  }
}
```

Create `tests/manifest.test.js`:

```js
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
```

- [ ] **Step 2: Run the tests and verify they fail**

Run:

```sh
npm test
```

Expected: one passing Chrome manifest test and one failing Firefox manifest test with an `ENOENT` error for `manifest.firefox.json`.

- [ ] **Step 3: Add the Firefox manifest**

Create `manifest.firefox.json`:

```json
{
  "manifest_version": 3,
  "name": "Archive Roulette",
  "version": "1.0.0",
  "description": "Browser extension for exploratory discovery of Internet Archive materials with quality filtering.",

  "permissions": [
    "storage"
  ],

  "chrome_url_overrides": {
    "newtab": "newtab.html"
  },

  "background": {
    "scripts": [
      "background.js"
    ],
    "service_worker": "background.js"
  },

  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  },

  "action": {
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png"
    },
    "default_title": "Archive Roulette"
  },

  "browser_specific_settings": {
    "gecko": {
      "id": "archive-roulette@lanceeaton.com",
      "strict_min_version": "121.0"
    }
  }
}
```

- [ ] **Step 4: Run the tests and verify they pass**

Run:

```sh
npm test
```

Expected: both manifest tests pass.

- [ ] **Step 5: Commit**

Run:

```sh
git add package.json tests/manifest.test.js manifest.firefox.json
git commit -m "Add Firefox manifest validation"
```

---

### Task 2: Add Cross-Browser Runtime Compatibility

**Files:**
- Modify: `tests/manifest.test.js`
- Create: `browser-api.js`
- Modify: `newtab.html`
- Modify: `storage.js`
- Modify: `background.js`

**Interfaces:**
- Consumes: `manifest.firefox.json` from Task 1.
- Produces: `globalThis.extensionApi`, loaded before `StorageManager` in extension pages.

- [ ] **Step 1: Write failing compatibility tests**

Append these tests to `tests/manifest.test.js`:

```js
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
```

- [ ] **Step 2: Run the tests and verify they fail**

Run:

```sh
npm test
```

Expected: failures show that `browser-api.js` is missing, `newtab.html` still loads remote font assets, and extension scripts still use Chrome-only API calls.

- [ ] **Step 3: Add the API bridge**

Create `browser-api.js`:

```js
(function exposeExtensionApi() {
  const extensionApi = globalThis.browser ?? globalThis.chrome;

  if (!extensionApi) {
    throw new Error('Archive Roulette requires WebExtensions APIs.');
  }

  globalThis.extensionApi = extensionApi;
})();
```

- [ ] **Step 4: Update `newtab.html` asset loading**

Remove these lines from `newtab.html`:

```html
  <!-- Using Google Fonts for retro typewriter aesthetic -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Special+Elite&family=Courier+Prime:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet">
```

Replace the script block at the bottom of `newtab.html` with:

```html
  <!-- Scripts -->
  <script src="browser-api.js"></script>
  <script src="storage.js"></script>
  <script src="newtab.js"></script>
```

- [ ] **Step 5: Update `storage.js` to use `extensionApi.storage`**

Add this block after the file header comment and before `const StorageManager = {`:

```js
const extensionApi = globalThis.extensionApi;

if (!extensionApi) {
  throw new Error('StorageManager requires WebExtensions APIs.');
}
```

Replace every `chrome.storage.local` with `extensionApi.storage.local`.

Replace every `chrome.storage.sync` with `extensionApi.storage.sync`.

- [ ] **Step 6: Update `background.js` to resolve the extension API in the background context**

Replace the complete contents of `background.js` with:

```js
/* ==========================================================================
   BACKGROUND.JS - Service Worker for Archive Roulette
   ========================================================================== */

const extensionApi = globalThis.extensionApi ?? globalThis.browser ?? globalThis.chrome;

if (!extensionApi) {
  throw new Error('Archive Roulette background requires WebExtensions APIs.');
}

extensionApi.runtime.onInstalled.addListener((details) => {
  console.log('Archive Roulette installed:', details.reason);

  if (details.reason === 'install') {
    extensionApi.storage.sync.set({
      favorites: [],
      filters: {
        mediaType: 'all',
        yearStart: null,
        yearEnd: null,
        query: '',
        collection: '',
        language: ''
      }
    });

    extensionApi.storage.local.set({
      history: []
    });

    console.log('Default storage initialized');
  }
});

extensionApi.action.onClicked.addListener(() => {
  extensionApi.tabs.create({ url: 'newtab.html' });
});

extensionApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Message received:', message);
  sendResponse({ received: true });
});
```

- [ ] **Step 7: Run the tests and verify they pass**

Run:

```sh
npm test
```

Expected: all manifest and compatibility tests pass.

- [ ] **Step 8: Commit**

Run:

```sh
git add tests/manifest.test.js browser-api.js newtab.html storage.js background.js
git commit -m "Add cross-browser extension API bridge"
```

---

### Task 3: Document Firefox Development Flow

**Files:**
- Modify: `tests/manifest.test.js`
- Modify: `README.md`

**Interfaces:**
- Consumes: `manifest.firefox.json` and `npm test` from earlier tasks.
- Produces: README instructions for Chrome, Firefox, and test validation.

- [ ] **Step 1: Write the failing README test**

Append this test to `tests/manifest.test.js`:

```js
test('README documents Chrome and Firefox development flows', () => {
  const readme = readText('README.md');

  assert.match(readme, /Chrome and Firefox/u);
  assert.match(readme, /about:debugging#\/runtime\/this-firefox/u);
  assert.match(readme, /manifest\.firefox\.json/u);
  assert.match(readme, /npm test/u);
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run:

```sh
npm test
```

Expected: the README test fails because the current README is Chrome-only and does not mention Firefox loading or `manifest.firefox.json`.

- [ ] **Step 3: Update README platform wording**

In `README.md`, replace this badge:

```markdown
[![Chrome Extension](https://img.shields.io/badge/Platform-Chrome-green.svg)](https://www.google.com/chrome/)
```

with:

```markdown
[![Browser Extension](https://img.shields.io/badge/Platform-Chrome%20and%20Firefox-green.svg)](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions)
```

Replace this paragraph:

```markdown
A Chrome extension that transforms your new tab page into a serendipity engine for digital history. Discover random photographs, audio recordings, videos, books, vintage magazines, historical newspapers, and software from the Internet Archive's vast collections.
```

with:

```markdown
A Chrome and Firefox extension that transforms your new tab page into a serendipity engine for digital history. Discover random photographs, audio recordings, videos, books, vintage magazines, historical newspapers, and software from the Internet Archive's vast collections.
```

- [ ] **Step 4: Replace the installation section**

Replace the current `## Installation` section through the end of the `### Updating` subsection with:

````markdown
## Installation

### Chrome From Source

1. **Download** this repository (Code -> Download ZIP) or clone it:
   ```bash
   git clone https://github.com/leaton79/archive-roulette.git
   ```

2. **Open Chrome** and navigate to `chrome://extensions/`

3. **Enable Developer Mode** using the toggle in the top-right corner

4. **Click "Load unpacked"** and select the `archive-roulette` folder

5. **Open a new tab** to start exploring

### Firefox From Source

Firefox expects the active add-on manifest to be named `manifest.json`. For local development, copy the repository to a temporary loading folder and replace that folder's `manifest.json` with `manifest.firefox.json`.

```bash
rm -rf /tmp/archive-roulette-firefox
mkdir -p /tmp/archive-roulette-firefox
cp -R . /tmp/archive-roulette-firefox
cp manifest.firefox.json /tmp/archive-roulette-firefox/manifest.json
```

Then load the temporary folder:

1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on...**
3. Select `/tmp/archive-roulette-firefox/manifest.json`
4. Open a new tab to start exploring

### Updating

After pulling new changes or downloading an update:

- In Chrome, go to `chrome://extensions/`, find Archive Roulette, and click the refresh icon.
- In Firefox, recreate `/tmp/archive-roulette-firefox` with the commands above, then reload the temporary add-on from `about:debugging#/runtime/this-firefox`.
````

- [ ] **Step 5: Update project structure and development sections**

In the project structure block, replace:

```markdown
├── manifest.json      # Chrome extension config (Manifest V3)
```

with:

```markdown
├── manifest.json         # Chrome extension config (Manifest V3)
├── manifest.firefox.json # Firefox add-on config (Manifest V3)
```

After the project structure code block and before `## Customization`, insert this new section:

````markdown
## Development

Archive Roulette uses Manifest V3 with plain HTML, CSS, and JavaScript. It has no production dependencies or build step.

Run the validation suite with:

```bash
npm test
```
````

- [ ] **Step 6: Run the tests and verify they pass**

Run:

```sh
npm test
```

Expected: all tests pass, including the README flow test.

- [ ] **Step 7: Commit**

Run:

```sh
git add tests/manifest.test.js README.md
git commit -m "Document Firefox add-on development"
```

---

### Task 4: Final Verification

**Files:**
- Review: `manifest.json`
- Review: `manifest.firefox.json`
- Review: `browser-api.js`
- Review: `newtab.html`
- Review: `storage.js`
- Review: `background.js`
- Review: `README.md`
- Review: `tests/manifest.test.js`

**Interfaces:**
- Consumes: all implementation tasks.
- Produces: verified Firefox add-on support with Chrome behavior preserved.

- [ ] **Step 1: Run the full test suite**

Run:

```sh
npm test
```

Expected: all tests pass.

- [ ] **Step 2: Check for remaining Chrome-only API calls**

Run:

```sh
rg -n "\\bchrome\\.(storage|runtime|action|tabs)\\b|\\bbrowser\\.(storage|runtime|action|tabs)\\b" storage.js background.js
```

Expected: no output.

- [ ] **Step 3: Check for remote font asset references**

Run:

```sh
rg -n "fonts\\.googleapis|fonts\\.gstatic" newtab.html newtab.css README.md
```

Expected: no output.

- [ ] **Step 4: Review git status**

Run:

```sh
git status --short --branch
```

Expected: clean working tree on `main`, ahead of `origin/main` by the design, plan, and implementation commits.
