/** @typedef {{id: string, name: string, percent: number}} Preset */
/** @typedef {{presets: Preset[], active: string | null}} Selection */

/** @returns {Promise<Selection>} */
export async function selection() {
  /** @type {Partial<Selection>} */
  const { presets, active = null } = await chrome.storage.local.get(['presets', 'active']);
  if (presets) return { presets, active };

  const initial = {
    presets: [
      { id: 'laptop', name: 'Laptop', percent: 100 },
      { id: 'monitor', name: 'Monitor', percent: 125 },
    ],
    active: null,
  };
  await chrome.storage.local.set(initial);
  return initial;
}
