/** @param {number} id */
function tabKey(id) {
  return `zoom:${id}`;
}

/** @param {number} id */
export function forgetTab(id) {
  return chrome.storage.session.remove(tabKey(id));
}

/**
 * @param {number} id
 * @param {'managed' | 'blocked'} status
 */
function rememberTab(id, status) {
  return chrome.storage.session.set({ [tabKey(id)]: status });
}

/** @param {number} id */
async function savedStatus(id) {
  const key = tabKey(id);
  const saved = await chrome.storage.session.get(key);
  return saved[key];
}

/**
 * @param {number} id
 * @returns {Promise<{
 *   status: 'managed' | 'blocked' | 'conflict' | 'recoverable' | 'available',
 *   settings: chrome.tabs.ZoomSettings,
 * }>}
 */
async function inspectTab(id) {
  const saved = await savedStatus(id);
  const settings = await chrome.tabs.getZoomSettings(id);
  if (settings.mode !== 'automatic') return { status: 'conflict', settings };
  if (settings.scope === 'per-tab') {
    return { status: saved === 'managed' ? 'managed' : 'recoverable', settings };
  }
  return { status: saved === 'blocked' ? 'blocked' : 'available', settings };
}

/** @param {number} id */
export async function tabStatus(id) {
  return (await inspectTab(id)).status;
}

/** @param {chrome.tabs.Tab} tab */
async function recoverableId({ id, incognito, discarded, status }) {
  // Navigation can reset scope to per-origin. Leave loading tabs to onUpdated.
  if (id == null || incognito || discarded || status !== 'complete') return;
  if (await tabStatus(id) === 'recoverable') return id;
}

export async function recoveryCandidates() {
  const tabs = await chrome.tabs.query({});
  const ids = await Promise.all(tabs.map(async tab => {
    try {
      return await recoverableId(tab);
    } catch {
      // A tab can close while the popup is counting candidates.
    }
  }));
  return ids.filter(id => id !== undefined);
}

/**
 * Only claim tabs from the confirmed list, and only after Chrome accepts the zoom.
 * @param {number[]} ids
 * @param {number} percent
 */
export async function recoverTabs(ids, percent) {
  const results = await Promise.all(ids.map(async id => {
    try {
      const tab = await chrome.tabs.get(id);
      if (await recoverableId(tab) !== id) return false;
      await chrome.tabs.setZoom(id, percent / 100);
      await rememberTab(id, 'managed');
      return true;
    } catch {
      return false;
    }
  }));
  return results.filter(Boolean).length;
}

/** @param {number} id */
async function managed(id) {
  if (await savedStatus(id) !== 'managed') return false;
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
    const { status, settings } = await inspectTab(id);
    if (status === 'conflict' || status === 'recoverable') {
      await forgetTab(id);
      return { id, status: 'conflict' };
    }
    if (trigger === 'load' && settings.scope !== 'per-origin') {
      // Chrome resets per-tab scope on a new document. Section links and
      // history changes can also signal loading but keep that scope.
      return { id, status: 'skipped' };
    }
    if (status !== 'managed') {
      try {
        await chrome.tabs.setZoomSettings(id, { mode: 'automatic', scope: 'per-tab' });
      } catch (error) {
        // Protected pages report ordinary zoom settings. Remember a denial
        // until the next attempt so opening the popup never probes with a write.
        if (error instanceof Error && /cannot access|cannot be scripted/i.test(error.message)) {
          await rememberTab(id, 'blocked');
        }
        return { id, status: 'unavailable' };
      }
      await rememberTab(id, 'managed');
    }
    if (!await managed(id)) return { id, status: 'conflict' };
    await chrome.tabs.setZoom(id, percent / 100);
    return { id, status: 'applied' };
  } catch {
    return { id, status: 'unavailable' };
  }
}
