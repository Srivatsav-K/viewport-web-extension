/** @param {number} id */
function managedTabKey(id) {
  return `managed:${id}`;
}

/** @param {number} id */
export function forgetTab(id) {
  return chrome.storage.session.remove(managedTabKey(id));
}

/** @param {number} id */
async function managed(id) {
  const key = managedTabKey(id);
  const saved = await chrome.storage.session.get(key);
  if (saved[key] !== true) return false;
  const settings = await chrome.tabs.getZoomSettings(id);
  if (settings.mode === 'automatic' && settings.scope === 'per-tab') return true;
  // A later per-tab setting could belong to another controller.
  await forgetTab(id);
  return false;
}

/** @param {number} id */
async function restore(id) {
  if (!await managed(id)) return { id, status: 'unmanaged' };
  // Chrome can save the temporary value on leaving per-tab mode.
  // Zero resets to the current Chrome default while still isolated.
  await chrome.tabs.setZoom(id, 0);
  if (!await managed(id)) return { id, status: 'unmanaged' };
  await chrome.tabs.setZoomSettings(id, { mode: 'automatic', scope: 'per-origin' });
  await forgetTab(id);
  return { id, status: 'restored' };
}

/** @param {number | null} percent */
export async function applyToOpenTabs(percent) {
  const tabs = await chrome.tabs.query({});
  return Promise.all(tabs.map(tab => applyToTab(tab, percent)));
}

/**
 * @param {chrome.tabs.Tab} tab
 * @param {number | null} percent
 * @param {'selection' | 'load'} trigger
 */
export async function applyToTab({ id, incognito, discarded }, percent, trigger = 'selection') {
  if (id == null || incognito || discarded) return { id, status: 'skipped' };
  try {
    if (percent === null) return await restore(id);
    const { mode, scope } = await chrome.tabs.getZoomSettings(id);
    if (mode !== 'automatic') {
      await forgetTab(id);
      return { id, status: 'conflict' };
    }
    if (scope === 'per-origin') {
      await chrome.tabs.setZoomSettings(id, { mode: 'automatic', scope: 'per-tab' });
      await chrome.storage.session.set({ [managedTabKey(id)]: true });
    } else if (trigger === 'load') {
      // Chrome resets per-tab scope on a new document. Section links and
      // history changes can also signal loading but keep that scope.
      return { id, status: 'skipped' };
    }
    if (!await managed(id)) return { id, status: 'conflict' };
    await chrome.tabs.setZoom(id, percent / 100);
    return { id, status: 'applied' };
  } catch {
    return { id, status: 'unavailable' };
  }
}
