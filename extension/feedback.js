import { tabStatus } from './zoom.js';

/** @param {number | undefined} target */
export async function tabFeedback(target) {
  if (target === undefined) return '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) return '';
    const status = await tabStatus(tab.id);
    const percent = Math.round(100 * await chrome.tabs.getZoom(tab.id));
    const lines = percent === Math.round(target) ? [] : [`This tab · ${percent}%`];
    if (status === 'recoverable') {
      lines.push('This tab has conflicting zoom settings. Use Recover tabs… or reload this page.');
    } else if (status === 'conflict') {
      lines.push('This tab has conflicting zoom settings. Check other zoom extensions.');
    } else if (status === 'blocked') {
      lines.push('Chrome blocks zoom changes on this page.');
    }
    return lines.join('\n');
  } catch {
    return 'Could not check this tab’s zoom.';
  }
}
