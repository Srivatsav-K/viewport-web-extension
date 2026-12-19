import { selection, zoomSteps } from './presets.js';
import { tabFeedback } from './feedback.js';

const main = /** @type {HTMLElement} */ (document.querySelector('main'));
const feedback = document.querySelector('[role="status"]');
const alert = document.querySelector('[role="alert"]');
const form = /** @type {HTMLFormElement} */ (document.querySelector('form'));
const presetName = /** @type {HTMLInputElement} */ (document.querySelector('#name'));
const percent = /** @type {HTMLInputElement} */ (document.querySelector('#percent'));
const steps = /** @type {HTMLSelectElement} */ (document.querySelector('select'));
const custom = /** @type {HTMLElement} */ (document.querySelector('#custom'));
const remove = /** @type {HTMLButtonElement} */ (document.querySelector('#delete'));
const confirmation = /** @type {HTMLElement} */ (document.querySelector('#confirmation'));
const prompt = /** @type {HTMLElement} */ (confirmation.querySelector('h2'));
const warning = /** @type {HTMLElement} */ (confirmation.querySelector('p'));

for (const step of zoomSteps) {
  steps.add(new Option(`${Math.round(step)}%`, String(step), step === 100));
}
steps.add(new Option('Custom', 'custom'));
steps.addEventListener('change', () => {
  custom.hidden = steps.value !== 'custom';
  if (!custom.hidden) percent.focus();
});

/** @type {string | null} */
let editing = null;
let revision = 0;

/**
 * @param {import('./presets.js').Selection} state
 * @param {string | null} id
 */
async function updateFeedback(state, id) {
  if (!feedback) return;
  const current = ++revision;
  feedback.textContent = '';
  const text = await tabFeedback(state.presets.find(item => item.id === id)?.percent);
  // A newer selection may have completed while Chrome was reading this tab.
  if (current === revision) feedback.textContent = text;
}

/** @param {import('./presets.js').Preset} [preset] */
function edit(preset) {
  editing = preset?.id ?? null;
  remove.hidden = !preset;
  prompt.textContent = preset ? `Delete “${preset.name}”?` : '';
  main.hidden = true;
  form.hidden = false;
  presetName.value = preset?.name ?? '';
  const value = preset?.percent ?? 100;
  custom.hidden = zoomSteps.includes(value);
  steps.value = custom.hidden ? String(value) : 'custom';
  percent.value = custom.hidden ? '' : String(value);
  if (alert) alert.textContent = '';
  presetName.focus();
}

/** @param {import('./presets.js').Selection} state */
function render(state) {
  const { presets, active } = state;
  main.replaceChildren();
  showChoices();
  for (const preset of [null, ...presets]) {
    const id = preset?.id ?? null;
    const button = document.createElement('button');
    button.textContent = preset ? `${preset.name} · ${Math.round(preset.percent)}%` : 'Off';
    button.ariaPressed = String(id === active);
    button.addEventListener('click', async () => {
      try {
        const result = await chrome.runtime.sendMessage({ type: 'select', id });
        if (result.error) throw new Error();
        for (const choice of main.querySelectorAll('button[aria-pressed]')) {
          choice.ariaPressed = String(choice === button);
        }
        if (alert) alert.textContent = '';
        await updateFeedback(state, id);
      } catch {
        if (alert) alert.textContent = 'Could not switch presets. Try again.';
      }
    });
    if (!preset) {
      main.append(button);
      continue;
    }
    const row = document.createElement('div');
    row.role = 'group';
    row.ariaLabel = preset.name;
    const change = document.createElement('button');
    change.textContent = 'Edit';
    change.addEventListener('click', () => {
      warning.hidden = button.ariaPressed !== 'true';
      edit(preset);
    });
    row.append(button, change);
    main.append(row);
  }
  const add = document.createElement('button');
  add.textContent = 'Add';
  add.addEventListener('click', () => edit());
  main.append(add);
}

function showChoices() {
  confirmation.hidden = true;
  form.hidden = true;
  main.hidden = false;
  if (alert) alert.textContent = '';
}

for (const cancel of document.querySelectorAll('.cancel')) {
  cancel.addEventListener('click', showChoices);
}

remove.addEventListener('click', () => {
  if (alert) alert.textContent = '';
  form.hidden = true;
  confirmation.hidden = false;
  confirmation.querySelector('button')?.focus();
});

document.querySelector('#confirm')?.addEventListener('click', async () => {
  try {
    const result = await chrome.runtime.sendMessage({
      type: 'delete', id: editing, restore: !warning.hidden,
    });
    if (result.error) throw new Error();
    render(result);
    await updateFeedback(result, result.active);
  } catch {
    if (alert) alert.textContent = 'Could not delete preset. Reopen Viewport to try again.';
  }
});

form.addEventListener('input', () => {
  if (alert) alert.textContent = '';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const result = await chrome.runtime.sendMessage({
      type: 'save', id: editing, name: presetName.value,
      percent: custom.hidden ? Number(steps.value) : percent.valueAsNumber,
      custom: !custom.hidden,
    });
    if (result.invalid) {
      if (alert) alert.textContent = result.invalid;
      return;
    }
    if (result.error) throw new Error();
    render(result);
    await updateFeedback(result, result.active);
  } catch {
    if (alert) alert.textContent = 'Could not save preset. Try again.';
  }
});

try {
  const state = await selection();
  render(state);
  await updateFeedback(state, state.active);
} catch {
  if (alert) alert.textContent = 'Could not load presets. Reopen Viewport to try again.';
}
