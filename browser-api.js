(function exposeExtensionApi() {
  const extensionApi = globalThis.browser ?? globalThis.chrome;

  if (!extensionApi) {
    throw new Error('Archive Roulette requires WebExtensions APIs.');
  }

  globalThis.extensionApi = extensionApi;
})();
