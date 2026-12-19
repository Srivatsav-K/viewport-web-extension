import { tabStatus } from './zoom.js';

/** @param {number | undefined} target */
export async function tabFeedback(target) {
  if (target === undefined) return '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) return '';
    const { mode, scope } = await chrome.tabs.getZoomSettings(tab.id);
    const status = await tabStatus(tab.id);
    if (mode !== 'automatic' || (scope === 'per-tab' && status !== 'managed')) {
      return 'This tab has conflicting zoom settings.';
    }
    if (status === 'blocked') return 'Chrome blocks zoom changes on this page.';
    const percent = Math.round(100 * await chrome.tabs.getZoom(tab.id));
    return percent === target ? '' : `This tab · ${percent}%`;
  } catch {
    return 'Could not check this tab’s zoom.';
  }
}
