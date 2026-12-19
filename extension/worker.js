import { selection } from './presets.js';
import { applyToOpenTabs, forgetTab } from './zoom.js';

chrome.runtime.onInstalled.addListener(selection);
chrome.tabs.onRemoved.addListener(forgetTab);

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'select') return;

  // A later Off must see every tab claimed by the preceding selection.
  void navigator.locks.request('selection', async () => {
    try {
      const { presets } = await selection();
      const preset = presets.find(item => item.id === message.id);
      if (message.id !== null && !preset) throw new Error('Unknown preset');
      const active = preset?.id ?? null;
      await chrome.storage.local.set({ active });
      respond({ active, outcomes: await applyToOpenTabs(preset?.percent ?? null) });
    } catch {
      respond({ error: true });
    }
  });
  return true;
});
