import { selection } from './presets.js';
import { tabFeedback } from './feedback.js';

const main = document.querySelector('main');
const feedback = document.querySelector('[role="status"]');
const alert = document.querySelector('[role="alert"]');

try {
  const { presets, active } = await selection();
  if (feedback) feedback.textContent = await tabFeedback(presets.find(item => item.id === active)?.percent);
  const choices = presets.map(({ id, name, percent }) => ({ id, label: `${name} · ${percent}%` }));
  for (const { id, label } of [{ id: null, label: 'Off' }, ...choices]) {
    const button = document.createElement('button');
    button.textContent = label;
    button.ariaPressed = String(id === active);
    button.addEventListener('click', async () => {
      try {
        const result = await chrome.runtime.sendMessage({ type: 'select', id });
        if (result.error) throw new Error();
        if (feedback) feedback.textContent = await tabFeedback(presets.find(item => item.id === id)?.percent);
        for (const choice of document.querySelectorAll('button')) {
          choice.ariaPressed = String(choice === button);
        }
        if (alert) alert.textContent = '';
      } catch {
        if (alert) alert.textContent = 'Could not switch presets. Try again.';
      }
    });
    main?.append(button);
  }
} catch {
  if (alert) alert.textContent = 'Could not load presets. Reopen Viewport to try again.';
}
