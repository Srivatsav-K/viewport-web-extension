import { selection, zoomSteps } from './presets.js';
import { applyToOpenTabs, applyToTab, forgetTab, recoverTabs } from './zoom.js';

/** @param {chrome.tabs.Tab} tab */
async function applyActiveToTab(tab) {
  await navigator.locks.request('selection', async () => {
    const { presets, active } = await selection();
    const preset = presets.find(item => item.id === active);
    if (preset) await applyToTab(tab, preset.percent, 'load');
  });
}

chrome.tabs.onUpdated.addListener(async (_id, change, tab) => {
  if (change.status !== 'loading' && change.status !== 'complete') return;
  try {
    await applyActiveToTab(tab);
  } catch (error) {
    console.error('Could not apply preset on page load', error);
  }
});

async function reconcileOnStartup() {
  await navigator.locks.request('selection', async () => {
    const { started } = await chrome.storage.session.get('started');
    if (started) return;
    const { presets, active } = await selection();
    const preset = presets.find(item => item.id === active);
    if (preset) {
      const tabs = await chrome.tabs.query({});
      await Promise.all(tabs.map(tab => applyToTab(tab, preset.percent, 'load')));
    }
    await chrome.storage.session.set({ started: true });
  });
}

void reconcileOnStartup().catch(error => {
  console.error('Could not apply preset to restored pages', error);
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

/** @param {{ id: string | null, name: string, percent: number, custom: boolean }} input */
async function save({ id, name, percent, custom }) {
  const state = await selection();
  name = name.trim();
  if (!name) return { invalid: 'Enter a name.' };
  if (state.presets.some(item => item.id !== id && item.name.toLowerCase() === name.toLowerCase())) {
    return { invalid: 'That name is already in use.' };
  }
  if (custom ? !Number.isInteger(percent) || percent < 25 || percent > 500 : !zoomSteps.includes(percent)) {
    return { invalid: 'Enter a whole percentage from 25 to 500.' };
  }
  let reapply = false;
  if (id === null) {
    state.presets.push({ id: crypto.randomUUID(), name, percent });
  } else {
    const index = state.presets.findIndex(item => item.id === id);
    if (index < 0) throw new Error('Unknown preset');
    reapply = state.active === id && state.presets[index].percent !== percent;
    state.presets[index] = { id, name, percent };
  }
  await chrome.storage.local.set(state);
  if (reapply) await applyToOpenTabs(percent);
  return state;
}

/** @param {{ id: string, restore: boolean }} input */
async function remove({ id, restore }) {
  const state = await selection();
  // Never turn Off without showing the restoration warning first.
  if ((state.active === id) !== restore) throw new Error('Selection changed');
  state.presets = state.presets.filter(item => item.id !== id);
  if (restore) state.active = null;
  await chrome.storage.local.set(state);
  if (restore) await applyToOpenTabs(null);
  return state;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !['select', 'save', 'delete', 'recover'].includes(message?.type)) return;

  void (async () => {
    try {
      // A later Off must see every tab claimed by the preceding selection.
      respond(await navigator.locks.request('selection', async () => {
        if (message.type === 'select') return select(message.id);
        if (message.type === 'recover') {
          const state = await selection();
          const preset = state.presets.find(item => item.id === state.active);
          if (!preset || preset.id !== message.id || preset.percent !== message.percent) {
            throw new Error('Selection changed');
          }
          return { state, count: await recoverTabs(message.ids, preset.percent) };
        }
        if (message.type === 'delete') return remove(message);
        return save(message);
      }));
    } catch {
      respond({ error: true });
    }
  })();
  return true;
});
