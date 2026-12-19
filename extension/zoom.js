/** @param {number} id */
function managedTabKey(id) {
  return `managed:${id}`;
}

/** @param {number} id */
export function forgetTab(id) {
  return chrome.storage.session.remove(managedTabKey(id));
}

/** @param {number} id */
export async function tabStatus(id) {
  const key = managedTabKey(id);
  const saved = await chrome.storage.session.get(key);
  return saved[key] === true ? 'managed' : saved[key] === 'blocked' ? 'blocked' : 'unmanaged';
}

/** @param {number} id */
async function managed(id) {
  if (await tabStatus(id) !== 'managed') return false;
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
  return Promise.all(tabs.map(async ({ id, incognito, discarded }) => {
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
      }
      if (!await managed(id)) return { id, status: 'conflict' };
      await chrome.tabs.setZoom(id, percent / 100);
      return { id, status: 'applied' };
    } catch (error) {
      // Chrome exposes normal zoom settings even on protected pages. Remember
      // a denied change so opening the popup never needs to probe with a write.
      if (error instanceof Error && /cannot access|cannot be scripted/i.test(error.message)) {
        await chrome.storage.session.set({ [managedTabKey(id)]: 'blocked' });
      }
      return { id, status: 'unavailable' };
    }
  }));
}
