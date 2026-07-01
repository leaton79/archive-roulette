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
