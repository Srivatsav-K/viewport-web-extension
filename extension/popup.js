import { selection } from './presets.js';
import { tabFeedback } from './feedback.js';

const main = document.querySelector('main');
const feedback = document.querySelector('[role="status"]');
const alert = document.querySelector('[role="alert"]');

try {
  const { presets, active } = await selection();
  let revision = 0;
  /** @param {string | null} id */
  async function updateFeedback(id) {
    if (!feedback) return;
    const current = ++revision;
    feedback.textContent = '';
    const text = await tabFeedback(presets.find(item => item.id === id)?.percent);
    // A newer selection may have completed while Chrome was reading this tab.
    if (current === revision) feedback.textContent = text;
  }

  await updateFeedback(active);
  const choices = presets.map(({ id, name, percent }) => ({ id, label: `${name} · ${percent}%` }));
  for (const { id, label } of [{ id: null, label: 'Off' }, ...choices]) {
    const button = document.createElement('button');
    button.textContent = label;
    button.ariaPressed = String(id === active);
    button.addEventListener('click', async () => {
      try {
        const result = await chrome.runtime.sendMessage({ type: 'select', id });
        if (result.error) throw new Error();
        for (const choice of document.querySelectorAll('button')) {
          choice.ariaPressed = String(choice === button);
        }
        if (alert) alert.textContent = '';
        await updateFeedback(id);
      } catch {
        if (alert) alert.textContent = 'Could not switch presets. Try again.';
      }
    });
    main?.append(button);
  }
} catch {
  if (alert) alert.textContent = 'Could not load presets. Reopen Viewport to try again.';
}
