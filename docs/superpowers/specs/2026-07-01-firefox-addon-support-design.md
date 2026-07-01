# Firefox Add-on Support Design

## Context

Archive Roulette is currently a plain Manifest V3 Chrome extension that replaces the new-tab page with `newtab.html`. The code has no build step, no package manifest, and no automated tests. Runtime files are loaded directly from the extension root:

- `manifest.json` declares the Chrome extension metadata, `chrome_url_overrides.newtab`, `storage` permission, a module service worker, icons, and action metadata.
- `newtab.html` loads `newtab.css`, remote Google Fonts, `storage.js`, and `newtab.js`.
- `storage.js` reads and writes `chrome.storage.local` and `chrome.storage.sync`.
- `background.js` initializes default storage on install and opens `newtab.html` when the toolbar action is clicked.

Firefox supports WebExtensions and custom new-tab pages, but there are compatibility differences that affect this repo:

- Firefox uses the `browser` namespace as the primary WebExtensions API. It also supports `chrome` for compatibility, but async behavior differs between callback and promise styles.
- Firefox's Manifest V3 background support differs from Chrome. A cross-browser Manifest V3 manifest should include a `background.scripts` fallback alongside `background.service_worker`.
- Firefox add-on policy and extension CSP expectations make remote page assets a risk. The current Google Fonts links should be removed for the extension package or replaced with local/system font fallbacks.

## Goals

Add Firefox add-on support while preserving the existing Chrome extension workflow.

The Firefox add-on should:

- Replace the Firefox new-tab page with the existing Archive Roulette interface.
- Use the same UI, Internet Archive API behavior, filtering, history, favorites, export, and import behavior as Chrome.
- Continue to store history locally and favorites/filters in sync storage when the browser supports it.
- Avoid remote font dependencies in extension pages.
- Provide simple validation so future manifest or compatibility regressions are caught locally.
- Document how to load the add-on in Firefox for development.

## Non-Goals

This change will not:

- Publish the add-on to Mozilla Add-ons.
- Add a production packaging or signing pipeline.
- Redesign the Archive Roulette UI.
- Replace the Internet Archive API integration.
- Convert the project to a bundled framework.
- Add browser-specific feature differences beyond what is required for Firefox compatibility.

## Recommended Approach

Keep `manifest.json` as the Chrome manifest and add `manifest.firefox.json` as the Firefox manifest.

This keeps the existing Chrome developer-mode instructions valid and gives Firefox a manifest that can include Firefox-specific metadata without risking Chrome compatibility. It also avoids asking Chrome to parse Firefox-only fields such as `browser_specific_settings`.

Add a small `browser-api.js` script that resolves the extension API namespace once:

```js
const extensionApi = globalThis.browser ?? globalThis.chrome;
globalThis.extensionApi = extensionApi;
```

Then update `storage.js` and `background.js` to use `extensionApi` instead of hard-coded `chrome`. This keeps the runtime plain JavaScript and avoids adding the Mozilla WebExtension polyfill as a dependency.

Update `newtab.html` to load `browser-api.js` before `storage.js`. Remove the remote Google Fonts links and rely on the existing CSS font stack. The visual style remains typewriter-like through the existing system fallbacks.

Add a minimal Node test suite using `node --test` and a `package.json` so the repo can validate:

- Chrome manifest retains current behavior and required assets.
- Firefox manifest declares Manifest V3, `chrome_url_overrides.newtab`, action metadata, icons, storage permission, `browser_specific_settings.gecko`, and both `background.scripts` and `background.service_worker`.
- Extension source no longer contains hard-coded `chrome.storage`, `chrome.runtime`, `chrome.action`, or `chrome.tabs` references outside the compatibility shim.
- `newtab.html` loads only local extension assets and includes `browser-api.js` before storage/application scripts.

## Files And Responsibilities

`manifest.json`

- Remains the Chrome-focused manifest.
- Keeps `background.service_worker`, `background.type`, `chrome_url_overrides`, icons, action metadata, and storage permission.
- Does not include Firefox-only metadata.

`manifest.firefox.json`

- Adds Firefox-focused manifest metadata.
- Declares `browser_specific_settings.gecko.id` with a deterministic add-on ID such as `archive-roulette@lanceeaton.com`.
- Keeps the new-tab override pointed at `newtab.html`.
- Uses the same icons and action metadata.
- Includes both `background.scripts: ["background.js"]` and `background.service_worker: "background.js"` for cross-browser MV3 background handling.

`browser-api.js`

- Provides the single runtime namespace bridge.
- Throws a clear error if neither `browser` nor `chrome` exists, which helps catch accidental non-extension execution.

`storage.js`

- Uses `extensionApi.storage.local` and `extensionApi.storage.sync`.
- Keeps existing public `StorageManager` methods and data shapes unchanged.

`background.js`

- Uses `extensionApi.runtime`, `extensionApi.storage`, `extensionApi.action`, and `extensionApi.tabs`.
- Keeps install initialization and toolbar action behavior unchanged.

`newtab.html`

- Removes remote font preconnect/font stylesheet tags.
- Loads `browser-api.js`, `storage.js`, and `newtab.js` in order.

`package.json`

- Adds `npm test` using Node's built-in test runner.
- No production dependencies.

`tests/manifest.test.js`

- Validates the Chrome and Firefox manifests, asset existence, local asset loading, and hard-coded namespace cleanup.

`README.md`

- Updates project wording from Chrome-only to Chrome and Firefox.
- Adds local Firefox installation instructions using `about:debugging#/runtime/this-firefox`.
- Notes that `manifest.firefox.json` is the Firefox manifest and must be copied to `manifest.json` in a temporary Firefox loading directory for local Firefox testing. This implementation will not add packaging automation.

## Data Flow

The data flow remains unchanged:

1. The browser opens `newtab.html` through the new-tab override.
2. `browser-api.js` exposes `extensionApi`.
3. `storage.js` exposes `StorageManager`.
4. `newtab.js` reads filters, fetches random Archive.org results, renders the item, and stores history/favorites through `StorageManager`.
5. `background.js` initializes default storage on install and opens `newtab.html` from the toolbar action.

## Error Handling

Existing storage methods already catch storage failures and return safe fallbacks. The compatibility shim should fail loudly only when loaded outside an extension API environment. This is appropriate because the app cannot persist data or use background behavior without WebExtensions APIs.

Firefox storage sync availability can vary by profile and browser configuration. The current behavior will be preserved: failures are caught by `StorageManager`, logged, and converted to safe empty/default results.

## Testing

Use Node's built-in test runner:

```sh
npm test
```

The first implementation step should add tests before production code changes. The tests should initially fail because the Firefox manifest, compatibility shim, package metadata, and local-only asset changes do not exist yet. Implementation is complete when `npm test` passes and a manual code review confirms no Chrome-only API assumptions remain.

## Risks

- Firefox may accept the new-tab override and manifest shape but still expose behavioral differences in storage sync or background event-page lifecycle. The implementation should keep background state minimal so event-page unloads are harmless.
- Remote Internet Archive requests and thumbnail images are essential product behavior. The CSP cleanup should remove remote fonts/scripts, not block the existing Archive.org data and image fetches.
- Without a packaging script, developers must remember to use `manifest.firefox.json` as Firefox's manifest. The README must state this explicitly.
