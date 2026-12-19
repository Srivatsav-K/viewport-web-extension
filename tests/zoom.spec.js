import { chromium, expect, test as base } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const extension = resolve('extension');
const test = base.extend({
  sites: async ({}, use) => {
    const server = createServer((_request, response) => {
      response.setHeader('Content-Type', 'text/html');
      response.end('<a href="#section">Section</a>');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address();
    try {
      await use([`http://localhost:${port}/`, `http://127.0.0.1:${port}/`]);
    } finally {
      server.close();
    }
  },
  profile: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'viewport-'));
    try {
      await use(dir);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
  context: async ({ profile }, use) => {
    const context = await launch(profile);
    try {
      await use(context);
    } finally {
      await context.close();
    }
  },
});

async function launch(profile) {
  const chrome = process.env.GOOGLE_CHROME === '1';
  const context = await chromium.launchPersistentContext(profile, {
    channel: chrome ? 'chrome' : 'chromium',
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
      `--disable-extensions-except=${extension}`,
      chrome ? '--disable-features=DisableDisableExtensionsExceptCommandLineSwitch' : `--load-extension=${extension}`,
    ],
  });
  if (chrome) {
    const manager = context.pages()[0];
    await manager.goto('chrome://extensions');
    const developerMode = manager.getByRole('switch', { name: 'Developer mode' });
    if (!await developerMode.isChecked()) await developerMode.click();
  }
  const session = await context.newCDPSession(context.pages()[0]);
  console.log(chrome ? 'Google Chrome' : 'Playwright Chromium', (await session.send('Browser.getVersion')).product);
  await session.detach();
  return context;
}

async function viewport(context) {
  const worker = context.serviceWorkers()[0] ??
    await context.waitForEvent('serviceworker', { timeout: 5000 });
  expect(await worker.evaluate(() => chrome.runtime.getManifest().name)).toBe('Viewport');
  return worker;
}

async function openPopup(context, worker) {
  const page = await context.newPage();
  await page.goto(await worker.evaluate(() => chrome.action.getPopup({})));
  return page;
}

async function zoom(worker, ...ids) {
  return worker.evaluate(async ids => Promise.all(ids.map(async id =>
    Math.round(100 * await chrome.tabs.getZoom(id)))), ids);
}

async function openSites(worker, sites) {
  const ids = await worker.evaluate(async ([saved, other]) => {
    const tab = await chrome.tabs.create({ url: saved });
    const window = await chrome.windows.create({ url: other });
    return [tab.id, window.tabs[0].id];
  }, sites);
  await expect.poll(() => worker.evaluate(async ids => Promise.all(ids.map(async id =>
    (await chrome.tabs.get(id)).status)), ids)).toEqual(['complete', 'complete']);
  return ids;
}

test('first use shows Off and both presets without changing saved site zoom', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [first, second] = await openSites(worker, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), first);
  expect(await zoom(worker, first, second)).toEqual([90, 100]);

  const popup = await openPopup(context, worker);
  await expect(popup.getByRole('button', { name: 'Off', pressed: true })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Laptop · 100%', pressed: false })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Monitor · 125%', pressed: false })).toBeVisible();
  expect(await zoom(worker, first, second)).toEqual([90, 100]);
});

async function select(popup, name) {
  const button = popup.getByRole('button', { name });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test('switching sets absolute page zoom across windows and background tabs', async ({ context, sites, profile }) => {
  const worker = await viewport(context);
  const [first, second] = await openSites(worker, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), first);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  expect(await zoom(worker, first, second)).toEqual([125, 125]);
  await popup.close();
  const reopened = await openPopup(context, worker);
  await expect(reopened.getByRole('button', { name: 'Monitor', pressed: true })).toBeVisible();
  await select(reopened, 'Laptop');
  expect(await zoom(worker, first, second)).toEqual([100, 100]);
  await context.close();
  const restarted = await launch(profile);
  try {
    const restored = await openPopup(restarted, await viewport(restarted));
    await expect(restored.getByRole('button', { name: 'Laptop', pressed: true })).toBeVisible();
  } finally {
    await restarted.close();
  }
});

async function setConflictingZoom(worker, id) {
  await worker.evaluate(async id => {
    await chrome.tabs.setZoomSettings(id, { mode: 'automatic', scope: 'per-tab' });
    await chrome.tabs.setZoom(id, 1.75);
  }, id);
}

test('reselecting clears temporary zoom only in managed tabs on the same site', async ({ context, sites }) => {
  const worker = await viewport(context);
  const firstUrl = sites[0] + 'first';
  const [first, second] = await openSites(worker, [firstUrl, sites[0]]);
  const [foreign] = await openSites(worker, sites);
  await setConflictingZoom(worker, foreign);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), first);
  expect(await zoom(worker, first, second, foreign)).toEqual([150, 125, 175]);
  const firstPage = context.pages().find(page => page.url() === firstUrl);
  await firstPage.bringToFront();
  await popup.bringToFront();
  await firstPage.bringToFront();
  await firstPage.getByRole('link', { name: 'Section' }).click();
  await expect(firstPage).toHaveURL(firstUrl + '#section');
  expect(await zoom(worker, first, second, foreign)).toEqual([150, 125, 175]);
  await select(popup, 'Monitor');
  await expect.poll(() => zoom(worker, first, second, foreign)).toEqual([125, 125, 175]);
});

test('after a conflict, reselecting and Off leave another controller’s per-tab zoom alone', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [regular, conflict] = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoomSettings(id, { mode: 'disabled' }), conflict);
  await select(popup, 'Laptop');
  await setConflictingZoom(worker, conflict);
  await select(popup, 'Monitor');
  expect(await zoom(worker, regular, conflict)).toEqual([125, 175]);
  await select(popup, 'Off');
  expect(await zoom(worker, regular, conflict)).toEqual([100, 175]);
});

async function checkSavedZoom(settings) {
  await settings.reload();
  const entries = settings.getByRole('listbox');
  await expect(entries).toContainText('localhost');
  await expect(entries).toContainText('90%');
  await expect(entries.getByRole('button')).toHaveCount(1);
  await expect(entries).not.toContainText('127.0.0.1');
}

async function setupRestoration(context, sites) {
  const worker = await viewport(context);
  const settings = await context.newPage();
  await settings.goto('chrome://settings/content/zoomLevels');
  await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(1.1));
  const ids = await openSites(worker, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), ids[0]);
  expect(await zoom(worker, ...ids)).toEqual([90, 110]);
  await checkSavedZoom(settings);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  expect(await zoom(worker, ...ids)).toEqual([125, 125]);
  await select(popup, 'Laptop');
  expect(await zoom(worker, ...ids)).toEqual([100, 100]);
  return { worker, settings, popup, ids };
}

test('Off restores saved site zoom and the Chrome default without adding an entry', async ({ context, sites }) => {
  const { worker, settings, popup, ids } = await setupRestoration(context, sites);
  await select(popup, 'Off');
  expect(await zoom(worker, ...ids)).toEqual([90, 110]);
  await worker.evaluate(ids => chrome.tabs.remove(ids), ids);
  const reopened = await openSites(worker, sites);
  expect(await zoom(worker, ...reopened)).toEqual([90, 110]);
  await checkSavedZoom(settings);
});

test('Off after worker restart clears temporary zoom and restores saved site zoom only in managed tabs', async ({ context, sites }) => {
  const { worker, popup, ids } = await setupRestoration(context, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  const [foreign, normal] = await openSites(worker, sites);
  await setConflictingZoom(worker, foreign);
  expect(await zoom(worker, ...ids, foreign, normal)).toEqual([150, 100, 175, 110]);

  const workers = await context.newPage();
  await workers.goto('chrome://serviceworker-internals/');
  await workers.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(workers.getByText('STOPPED', { exact: true })).toBeVisible();
  await select(popup, 'Off');
  await expect(workers.getByText('RUNNING', { exact: true })).toBeVisible();
  expect(await zoom(popup, ...ids, foreign, normal)).toEqual([90, 110, 175, 110]);
  await popup.evaluate(id => chrome.tabs.setZoom(id, 1.25), ids[1]);
  expect(await zoom(popup, ids[1], normal)).toEqual([125, 125]);
});

test('Off during navigation preserves saved site zoom on both hosts', async ({ context, sites }) => {
  const { worker, settings, popup, ids } = await setupRestoration(context, sites);
  const moving = context.pages().find(page => page.url() === sites[1]);
  const destination = sites[0] + 'next';
  const pending = Promise.withResolvers();
  await moving.route(destination, route => pending.resolve(route));
  const navigation = moving.goto(destination);
  const request = await pending.promise;
  // Release the response while Off runs so a document can change underneath it.
  const off = popup.getByRole('button', { name: 'Off' });
  await off.evaluate(button => button.click());
  await request.continue();
  await navigation;
  await expect(off).toHaveAttribute('aria-pressed', 'true');
  expect(await zoom(worker, ...ids)).toEqual([90, 90]);
  await checkSavedZoom(settings);
  const reopened = await openSites(worker, sites);
  expect(await zoom(worker, ...reopened)).toEqual([90, 110]);
});

test('protected, conflicting, Incognito and closing tabs do not block switching', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [regular, conflict] = await openSites(worker, sites);
  const [settings, closing] = await openSites(worker, ['chrome://settings/', sites[0]]);
  await worker.evaluate(id => chrome.tabs.setZoomSettings(id, { mode: 'disabled' }), conflict);
  const privateWindow = await context.browser().newContext({ viewport: null });
  try {
    const privateTab = await privateWindow.newPage();
    await privateTab.goto(sites[0]);
    const scale = await privateTab.evaluate(() => devicePixelRatio);
    const popup = await openPopup(context, worker);
    await popup.getByRole('button', { name: 'Monitor' }).evaluate(button => button.click());
    await worker.evaluate(id => chrome.tabs.remove(id), closing);
    await expect(popup.getByRole('button', { name: 'Monitor', pressed: true })).toBeVisible();
    expect(await zoom(worker, regular, settings, conflict)).toEqual([125, 100, 100]);
    expect(await worker.evaluate(id => chrome.tabs.getZoomSettings(id), conflict))
      .toMatchObject({ mode: 'disabled' });
    expect(await privateTab.evaluate(() => devicePixelRatio)).toBe(scale);
  } finally {
    await privateWindow.close();
  }
});

test('a quick switch to Off from the toolbar finishes after the preceding selection', async ({ context, sites }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), ids[0]);
  const observer = await openPopup(context, worker);
  await worker.evaluate(() => chrome.action.openPopup());
  await observer.waitForFunction(() =>
    chrome.extension.getViews({ type: 'popup' })[0]?.document.body.innerText.includes('Monitor'));
  await observer.evaluate(() => new Promise(resolve => {
    const [view] = chrome.extension.getViews({ type: 'popup' });
    const buttons = [...view.document.querySelectorAll('button')];
    const monitor = buttons.find(b => b.textContent.includes('Monitor'));
    const off = buttons.find(b => b.textContent === 'Off');
    const updates = new MutationObserver(changes => {
      if (changes.some(change => change.oldValue === 'false') && off.ariaPressed === 'true') {
        updates.disconnect();
        resolve();
      }
    });
    updates.observe(off, { attributeFilter: ['aria-pressed'], attributeOldValue: true });
    monitor.click();
    off.click();
  }));
  await expect.poll(() => zoom(worker, ...ids), { timeout: 2000 }).toEqual([90, 100]);
  await expect.poll(() => worker.evaluate(async ids =>
    Promise.all(ids.map(async id => (await chrome.tabs.getZoomSettings(id)).scope)), ids))
    .toEqual(['per-origin', 'per-origin']);
});

// Use an inactive extension page to interact with the toolbar's own document.
// Opening popup.html as the current tab would hide the website we're checking.
async function toolbar(context, worker) {
  const observer = await context.newPage();
  await observer.goto(await worker.evaluate(() => chrome.runtime.getURL('manifest.json')));
  return {
    async open(page) {
      await page.bringToFront();
      await worker.evaluate(() => chrome.action.openPopup());
      await observer.waitForFunction(() =>
        chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('[aria-pressed="true"]'));
    },
    async close() {
      await observer.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].close());
      await observer.waitForFunction(() => !chrome.extension.getViews({ type: 'popup' }).length);
    },
    async select(label) {
      await observer.evaluate(label => {
        const [view] = chrome.extension.getViews({ type: 'popup' });
        const buttons = [...view.document.querySelectorAll('button')];
        buttons.find(button => button.innerText === label).click();
      }, label);
    },
    async expectSelection(label, feedback = '') {
      await expect.poll(() => observer.evaluate(() => {
        const [view] = chrome.extension.getViews({ type: 'popup' });
        return [
          view.document.querySelector('[aria-pressed="true"]')?.innerText,
          view.document.querySelector('[role="status"]')?.innerText ?? '',
        ];
      })).toEqual([label, feedback]);
    },
  };
}

test('toolbar shows temporary zoom only on the tab that differs from Monitor', async ({ context, sites }) => {
  const worker = await viewport(context);
  const popup = await toolbar(context, worker);
  const first = await context.newPage();
  await first.goto(sites[0]);
  const second = await context.newPage();
  await second.goto(sites[0]);
  await popup.open(first);
  await popup.select('Monitor · 125%');
  await popup.expectSelection('Monitor · 125%');
  await popup.close();
  await worker.evaluate(() => chrome.tabs.setZoom(1.5));
  await popup.open(first);
  await popup.expectSelection('Monitor · 125%', 'This tab · 150%');
  expect(await worker.evaluate(() => chrome.tabs.getZoom())).toBeCloseTo(1.5);
  await popup.close();
  await popup.open(second);
  await popup.expectSelection('Monitor · 125%');
  expect(await worker.evaluate(() => chrome.tabs.getZoom())).toBeCloseTo(1.25);
});

test('toolbar clears temporary zoom feedback on reselection and Off', async ({ context, sites }) => {
  const worker = await viewport(context);
  const popup = await toolbar(context, worker);
  const page = await context.newPage();
  await page.goto(sites[0]);
  await worker.evaluate(() => chrome.tabs.setZoom(0.9));
  await popup.open(page);
  await popup.select('Monitor · 125%');
  await popup.expectSelection('Monitor · 125%');
  for (const [choice, expectedZoom] of [['Monitor · 125%', 1.25], ['Off', 0.9]]) {
    await popup.close();
    await worker.evaluate(() => chrome.tabs.setZoom(1.5));
    await popup.open(page);
    await popup.expectSelection('Monitor · 125%', 'This tab · 150%');
    await popup.select(choice);
    await popup.expectSelection(choice);
    expect(await worker.evaluate(() => chrome.tabs.getZoom())).toBeCloseTo(expectedZoom);
  }
  await popup.close();
  await popup.open(page);
  await popup.expectSelection('Off');
});

test('toolbar explains conflicting zoom settings and still switches other tabs', async ({ context, sites }) => {
  const worker = await viewport(context);
  const popup = await toolbar(context, worker);
  const [eligible, conflict] = await openSites(worker, sites);
  const page = context.pages().find(page => page.url() === sites[1]);
  await setConflictingZoom(worker, conflict);
  const reason = 'This tab has conflicting zoom settings.';
  await popup.open(page);
  await popup.select('Monitor · 125%');
  await popup.expectSelection('Monitor · 125%', reason);
  expect(await zoom(worker, eligible, conflict)).toEqual([125, 175]);
  await popup.close();
  await popup.open(page);
  await popup.expectSelection('Monitor · 125%', reason);
  await popup.select('Laptop · 100%');
  await popup.expectSelection('Laptop · 100%', reason);
  expect(await zoom(worker, eligible, conflict)).toEqual([100, 175]);
});

test('toolbar explains Chrome’s zoom restriction on Settings and still switches other tabs', async ({ context, sites }) => {
  const worker = await viewport(context);
  const popup = await toolbar(context, worker);
  const [eligible, protectedTab] = await openSites(worker, [sites[0], 'chrome://settings/']);
  const settings = context.pages().find(page => page.url() === 'chrome://settings/');
  const reason = 'Chrome blocks zoom changes on this page.';
  await popup.open(settings);
  await popup.select('Monitor · 125%');
  await popup.expectSelection('Monitor · 125%', reason);
  expect(await zoom(worker, eligible, protectedTab)).toEqual([125, 100]);
  await popup.close();
  await popup.open(settings);
  await popup.expectSelection('Monitor · 125%', reason);
  await popup.select('Laptop · 100%');
  await popup.expectSelection('Laptop · 100%', reason);
  expect(await zoom(worker, eligible, protectedTab)).toEqual([100, 100]);
});
