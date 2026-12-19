/** @typedef {{id: string, name: string, percent: number}} Preset */
/** @typedef {{presets: Preset[], active: string | null}} Selection */

// Chrome labels its one-third and two-thirds steps as 33% and 67%.
export const zoomSteps = [
  25, 100 / 3, 50, 200 / 3, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500,
];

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
