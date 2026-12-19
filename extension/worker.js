import { selection } from './presets.js';
import { applyToOpenTabs, forgetTab } from './zoom.js';

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await selection();
  } catch (error) {
    console.error('Could not initialize presets', error);
  }
});

chrome.tabs.onRemoved.addListener(async id => {
  try {
    await forgetTab(id);
  } catch (error) {
    console.error('Could not remove closed tab from managed tabs', error);
  }
});

/** @param {string | null} id */
async function select(id) {
  const { presets } = await selection();
  const preset = presets.find(item => item.id === id);
  if (id !== null && !preset) throw new Error('Unknown preset');
  await chrome.storage.local.set({ active: id });
  return { active: id, outcomes: await applyToOpenTabs(preset?.percent ?? null) };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'select') return;

  void (async () => {
    try {
      // A later Off must see every tab claimed by the preceding selection.
      respond(await navigator.locks.request('selection', () => select(message.id)));
    } catch {
      respond({ error: true });
    }
  })();
  return true;
});
