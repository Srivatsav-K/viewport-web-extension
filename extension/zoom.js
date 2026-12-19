/** @param {number} id */
export function forgetTab(id) {
  return chrome.storage.session.remove(`managed:${id}`);
}

/** @param {number} id */
async function managed(id) {
  const key = `managed:${id}`;
  const saved = await chrome.storage.session.get(key);
  const settings = await chrome.tabs.getZoomSettings(id);
  return saved[key] === true && settings.mode === 'automatic' && settings.scope === 'per-tab';
}

/** @param {number} id */
async function restore(id) {
  if (!await managed(id)) {
    await forgetTab(id);
    return { id, status: 'unmanaged' };
  }
  // Chrome can save the temporary value on leaving per-tab mode.
  // Zero resets to the current Chrome default while still isolated.
  await chrome.tabs.setZoom(id, 0);
  if (!await managed(id)) {
    await forgetTab(id);
    return { id, status: 'unmanaged' };
  }
  await chrome.tabs.setZoomSettings(id, { mode: 'automatic', scope: 'per-origin' });
  await forgetTab(id);
  return { id, status: 'restored' };
}

/** @param {number | null} percent */
export async function applyToOpenTabs(percent) {
  const tabs = await chrome.tabs.query({});
  return Promise.all(tabs.map(async ({ id, incognito, discarded }) => {
    if (id == null || incognito || discarded) return { id, status: 'skipped' };
    try {
      if (percent === null) return await restore(id);
      const { mode, scope } = await chrome.tabs.getZoomSettings(id);
      if (mode === 'automatic' && scope === 'per-origin') {
        await chrome.tabs.setZoomSettings(id, { mode: 'automatic', scope: 'per-tab' });
        await chrome.storage.session.set({ [`managed:${id}`]: true });
      }
      if (!await managed(id)) return { id, status: 'conflict' };
      await chrome.tabs.setZoom(id, percent / 100);
      return { id, status: 'applied' };
    } catch {
      return { id, status: 'unavailable' };
    }
  }));
}
