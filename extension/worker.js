import { selection } from './presets.js';
import { applyToOpenTabs, applyToTab, forgetTab } from './zoom.js';

chrome.tabs.onUpdated.addListener(async (_id, change, tab) => {
  if (change.status !== 'loading') return;
  try {
    await navigator.locks.request('selection', async () => {
      const { presets, active } = await selection();
      const preset = presets.find(item => item.id === active);
      if (preset) await applyToTab(tab, preset.percent, 'load');
    });
  } catch (error) {
    console.error('Could not apply preset on page load', error);
  }
});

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
