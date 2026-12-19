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

async function launch(profile, { restore = false } = {}) {
  const chrome = process.env.GOOGLE_CHROME === '1';
  const context = await chromium.launchPersistentContext(profile, {
    channel: chrome ? 'chrome' : 'chromium',
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
      ...(restore ? ['--restore-last-session'] : []),
      `--disable-extensions-except=${extension}`,
      chrome ? '--disable-features=DisableDisableExtensionsExceptCommandLineSwitch' : `--load-extension=${extension}`,
    ],
  });
  if (chrome) {
    const manager = restore ? await context.newPage() : context.pages()[0];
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

test('Chrome can decode each declared extension and toolbar icon at its advertised size', async ({ context }) => {
  const worker = await viewport(context);
  const sizes = await worker.evaluate(async () => {
    const { icons, action } = chrome.runtime.getManifest();
    return Promise.all([icons, action.default_icon].map(async set => {
      const dimensions = {};
      for (const [size, path] of Object.entries(set)) {
        const response = await fetch(chrome.runtime.getURL(path));
        const image = await createImageBitmap(await response.blob());
        dimensions[size] = [image.width, image.height];
        image.close();
      }
      return dimensions;
    }));
  });
  const toolbarIcons = { 16: [16, 16], 32: [32, 32], 48: [48, 48] };
  expect(sizes).toEqual([{ ...toolbarIcons, 128: [128, 128] }, toolbarIcons]);
});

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
  // Establish the conflict before selecting a preset: new pages now get it automatically.
  const observer = await viewport(context);
  const [foreign, normal] = await openSites(observer, sites);
  await setConflictingZoom(observer, foreign);
  const { worker, popup, ids } = await setupRestoration(context, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  expect(await zoom(worker, ...ids, foreign, normal)).toEqual([150, 100, 175, 100]);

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

test('new pages in existing and new windows use the active preset before loading finishes', async ({ context, sites }) => {
  const worker = await viewport(context);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  const ids = await openSites(worker, sites);
  await expect.poll(() => zoom(worker, ...ids)).toEqual([125, 125]);

  const page = context.pages().find(page => page.url() === sites[0]);
  const blocked = Promise.withResolvers();
  await page.route('**/slow', route => route.fulfill({
    contentType: 'text/html',
    body: '<img src="/pending">',
  }));
  await page.route('**/pending', route => blocked.resolve(route));
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  await page.goto(sites[0] + 'slow', { waitUntil: 'domcontentloaded' });
  const image = await blocked.promise;
  await expect.poll(() => zoom(worker, ...ids)).toEqual([125, 125]);
  await image.abort();
});

test('temporary zoom survives in-page history and worker restart until a new document loads', async ({ context, sites }) => {
  const worker = await viewport(context);
  const url = sites[0] + 'first';
  const [first, second] = await openSites(worker, [url, sites[0]]);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), first);
  const page = context.pages().find(page => page.url() === url);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), first);
  await page.bringToFront();
  await popup.bringToFront();
  await page.bringToFront();
  await page.getByRole('link', { name: 'Section' }).click();
  await expect(page).toHaveURL(url + '#section');
  const workers = await context.newPage();
  await workers.goto('chrome://serviceworker-internals/');
  await workers.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(workers.getByText('STOPPED', { exact: true })).toBeVisible();
  await page.evaluate(() => history.pushState(null, '', '/mail'));
  await page.goBack();
  await expect(page).toHaveURL(url + '#section');
  const next = await context.newPage();
  await next.goto(sites[1]);
  await expect(workers.getByText('RUNNING', { exact: true })).toBeVisible();
  expect(await zoom(popup, first, second)).toEqual([150, 125]);

  await page.reload();
  await expect.poll(() => zoom(popup, first, second)).toEqual([125, 125]);
  await popup.evaluate(id => chrome.tabs.setZoom(id, 1.5), first);
  await page.goto(sites[0] + 'next');
  await expect.poll(() => zoom(popup, first, second)).toEqual([125, 125]);
  await select(popup, 'Off');
  expect(await zoom(popup, first, second)).toEqual([90, 90]);
  await next.goto('chrome://settings/content/zoomLevels');
  await checkSavedZoom(next);
});

test('session restore and new pages follow Monitor and then Off across browser restarts', async ({ context, sites, profile }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), ids[0]);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await popup.close();
  await context.close();

  for (const [name, expected] of [['Monitor', [125, 125]], ['Off', [90, 100]]]) {
    const restarted = await launch(profile, { restore: true });
    try {
      const observer = await viewport(restarted);
      await expect.poll(() => restarted.pages().map(page => page.url())).toEqual(expect.arrayContaining(sites));
      // Chrome also opens setup tabs. Window focus is unreliable in headless
      // mode; isolate the restored sites before measuring their native zoom.
      for (const page of restarted.pages()) {
        if (!sites.includes(page.url())) await page.close();
      }
      const restoredIds = await observer.evaluate(async () =>
        (await chrome.tabs.query({})).map(tab => tab.id));
      expect(restoredIds).toHaveLength(2);
      await expect.poll(async () => (await zoom(observer, ...restoredIds)).sort((a, b) => a - b)).toEqual(expected);
      const reopened = await openPopup(restarted, observer);
      await expect(reopened.getByRole('button', { name, pressed: true })).toBeVisible();
      const fresh = await openSites(observer, sites);
      await expect.poll(() => zoom(observer, ...fresh)).toEqual(expected);
      if (name === 'Monitor') {
        await observer.evaluate(ids => chrome.tabs.remove(ids), fresh);
        await select(reopened, 'Off');
        await reopened.close();
      }
    } finally {
      await restarted.close();
    }
  }
});

test('a discarded tab gets the current preset when reloaded', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [id] = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await select(popup, 'Laptop');
  const discarded = await worker.evaluate(async id => {
    const tab = await chrome.tabs.get(id);
    await chrome.tabs.create({ windowId: tab.windowId });
    return (await chrome.tabs.discard(id)).id;
  }, id);
  await select(popup, 'Monitor');
  expect(await worker.evaluate(async id => (await chrome.tabs.get(id)).discarded, discarded)).toBe(true);
  await worker.evaluate(id => chrome.tabs.reload(id), discarded);
  await expect.poll(() => worker.evaluate(id => chrome.tabs.get(id), discarded))
    .toMatchObject({ discarded: false, status: 'complete' });
  await expect.poll(() => zoom(worker, discarded)).toEqual([125]);
});

test('skipped tabs get the active preset on eligible documents while Incognito stays unchanged', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [settings, conflict] = await openSites(worker, ['chrome://settings/', sites[0]]);
  await setConflictingZoom(worker, conflict);
  const popup = await openPopup(context, worker);
  const privateWindow = await context.browser().newContext({ viewport: null });
  try {
    const page = await privateWindow.newPage();
    await page.goto(sites[0]);
    const scale = await page.evaluate(() => devicePixelRatio);
    await select(popup, 'Monitor');
    expect(await zoom(worker, settings, conflict)).toEqual([100, 175]);
    await page.goto(sites[1]);
    await worker.evaluate(async ([settings, conflict, url]) => {
      await chrome.tabs.update(settings, { url });
      await chrome.tabs.update(conflict, { url });
    }, [settings, conflict, sites[1]]);
    await expect.poll(() => zoom(worker, settings, conflict)).toEqual([125, 125]);
    expect(await page.evaluate(() => devicePixelRatio)).toBe(scale);
  } finally {
    await privateWindow.close();
  }
});

test('switching presets during navigation applies the latest selection without saving it', async ({ context, sites }) => {
  const { worker, settings, popup, ids } = await setupRestoration(context, sites);
  const moving = context.pages().find(page => page.url() === sites[1]);
  const destination = sites[0] + 'next';
  const pending = Promise.withResolvers();
  await moving.route(destination, route => pending.resolve(route));
  const navigation = moving.goto(destination);
  const request = await pending.promise;
  await select(popup, 'Monitor');
  await request.continue();
  await navigation;
  await expect.poll(() => zoom(worker, ...ids)).toEqual([125, 125]);
  await select(popup, 'Off');
  expect(await zoom(worker, ...ids)).toEqual([90, 90]);
  await checkSavedZoom(settings);
});

async function savePreset(popup, name, percent) {
  await popup.getByRole('textbox', { name: 'Name' }).fill(name);
  await popup.getByRole('combobox').selectOption({ label: 'Custom' });
  await popup.getByRole('spinbutton').fill(String(percent));
  await popup.getByRole('button', { name: 'Save' }).click();
}

test('adding Reading keeps temporary zoom until selection and persists across restarts', async ({ context, sites, profile }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  await popup.getByRole('button', { name: 'Add' }).click();
  await savePreset(popup, '  Reading  ', 115);
  await expect(popup.getByRole('button', { name: 'Reading · 115%', pressed: false })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Monitor', pressed: true })).toBeVisible();
  expect(await zoom(worker, ...ids)).toEqual([150, 125]);
  await select(popup, 'Reading');
  expect(await zoom(worker, ...ids)).toEqual([115, 115]);

  async function checkChoices(page) {
    for (const name of ['Off', 'Laptop · 100%', 'Monitor · 125%', 'Reading · 115%']) {
      await expect(page.getByRole('button', { name, exact: true, pressed: name.startsWith('Reading') })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Add' })).toBeVisible();
  }
  await popup.close();
  await checkChoices(await openPopup(context, worker));
  await context.close();
  const restarted = await launch(profile);
  try {
    await checkChoices(await openPopup(restarted, await viewport(restarted)));
  } finally {
    await restarted.close();
  }
});

test('custom Reading preset stays selected and applies to restored and new pages after session restore', async ({ context, sites, profile }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await popup.getByRole('button', { name: 'Add' }).click();
  await savePreset(popup, 'Reading', 115);
  await expect(popup.getByRole('button', { name: 'Reading · 115%', pressed: false })).toBeVisible();
  await select(popup, 'Reading · 115%');
  expect(await zoom(worker, ...ids)).toEqual([115, 115]);

  const navigatedUrl = sites[0] + 'next';
  const page = context.pages().find(page => page.url() === sites[0]);
  await page.goto(navigatedUrl);
  await expect.poll(() => zoom(worker, ...ids)).toEqual([115, 115]);
  await popup.close();
  await context.close();

  const restarted = await launch(profile, { restore: true });
  try {
    const observer = await viewport(restarted);
    const restoredUrls = [navigatedUrl, sites[1]];
    await expect.poll(() => restarted.pages().map(page => page.url()))
      .toEqual(expect.arrayContaining(restoredUrls));
    for (const page of restarted.pages()) {
      if (!restoredUrls.includes(page.url())) await page.close();
    }
    const restoredIds = await observer.evaluate(async () =>
      (await chrome.tabs.query({})).map(tab => tab.id));
    expect(restoredIds).toHaveLength(2);
    await expect.poll(() => zoom(observer, ...restoredIds)).toEqual([115, 115]);
    const reopened = await openPopup(restarted, observer);
    await expect(reopened.getByRole('button', { name: 'Reading · 115%', pressed: true })).toBeVisible();
    const fresh = await openSites(observer, sites);
    await expect.poll(() => zoom(observer, ...fresh)).toEqual([115, 115]);
  } finally {
    await restarted.close();
  }
});

test('reject invalid names and custom zoom without changing the saved list, selection or tabs', async ({ context, sites }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  const add = popup.getByRole('button', { name: 'Add' });
  await add.click();
  await savePreset(popup, 'Reading', 115);
  await add.click();
  for (const [name, percent, error] of [
    [' reading ', 125, /already/], ['   ', 125, /enter a name/i],
    ['Low', 24, /whole/], ['High', 501, /whole/], ['Fraction', 115.5, /whole/],
  ]) {
    await savePreset(popup, name, percent);
    await expect(popup.getByRole('alert')).toHaveText(error);
    expect(await zoom(worker, ...ids)).toEqual([150, 125]);
  }
  await popup.getByRole('button', { name: 'Cancel' }).click();
  await popup.reload();
  await expect(popup.getByRole('button', { name: /%$/ })).toHaveText([
    'Laptop · 100%', 'Monitor · 125%', 'Reading · 115%',
  ]);
  await expect(popup.getByRole('button', { name: 'Monitor', pressed: true })).toBeVisible();
  for (const [name, percent] of [['Small', 25], ['Large', 500], ['Book', 115]]) {
    await add.click();
    await savePreset(popup, name, percent);
    await expect(popup.getByRole('button', { name: `${name} · ${percent}%`, pressed: false })).toBeVisible();
  }
  expect(await zoom(worker, ...ids)).toEqual([150, 125]);
});

test('Chrome’s standard zoom steps include the exact one-third step alongside Custom', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [first] = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await popup.getByRole('button', { name: 'Add' }).click();
  const steps = popup.getByRole('combobox', { name: 'Page zoom' });
  await expect(steps.getByRole('option')).toHaveText([
    '25%', '33%', '50%', '67%', '75%', '80%', '90%', '100%', '110%',
    '125%', '150%', '175%', '200%', '250%', '300%', '400%', '500%', 'Custom',
  ]);
  await steps.selectOption({ label: '33%' });
  await popup.getByRole('textbox', { name: 'Name' }).fill('Overview');
  await popup.getByRole('button', { name: 'Save' }).click();
  await select(popup, 'Overview · 33%');
  expect(await worker.evaluate(id => chrome.tabs.getZoom(id), first)).toBeCloseTo(1 / 3, 5);
});

async function editPreset(popup, name) {
  await popup.getByRole('group', { name, exact: true }).getByRole('button', { name: 'Edit' }).click();
}

test('renaming the active preset and editing another preserve selection and temporary zoom', async ({ context, sites }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await popup.getByRole('button', { name: 'Add' }).click();
  await savePreset(popup, 'Reading', 115);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  await editPreset(popup, 'Monitor');
  const name = popup.getByRole('textbox', { name: 'Name' });
  await expect(name).toHaveValue('Monitor');
  const save = popup.getByRole('button', { name: 'Save' });
  for (const [invalid, error] of [[' reading ', /already/], ['  ', /enter a name/i]]) {
    await name.fill(invalid);
    await save.click();
    await expect(popup.getByRole('alert')).toHaveText(error);
  }
  await name.fill('  Desk  ');
  await save.click();
  const active = popup.getByRole('button', { name: 'Desk · 125%', pressed: true });
  await expect(active).toBeVisible();
  expect(await zoom(worker, ...ids)).toEqual([150, 125]);
  await editPreset(popup, 'Laptop');
  await savePreset(popup, 'Travel', 115);
  await expect(popup.getByRole('button', { name: 'Travel · 115%', pressed: false })).toBeVisible();
  await popup.reload();
  await expect(active).toBeVisible();
  await expect(popup.getByRole('button', { name: /%$/ })).toHaveText([
    'Travel · 115%', 'Desk · 125%', 'Reading · 115%',
  ]);
  expect(await zoom(worker, ...ids)).toEqual([150, 125]);
});

test('only saving a different active percentage clears temporary zoom across windows', async ({ context, sites }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  await editPreset(popup, 'Monitor');
  await savePreset(popup, 'Monitor', 115.5);
  await expect(popup.getByRole('alert')).toHaveText(/whole/);
  expect(await zoom(worker, ...ids)).toEqual([150, 125]);
  await savePreset(popup, 'Monitor', 115);
  await expect(popup.getByRole('button', { name: 'Monitor · 115%', pressed: true })).toBeVisible();
  expect(await zoom(worker, ...ids)).toEqual([115, 115]);
});

async function requestDeletion(popup, name) {
  await editPreset(popup, name);
  await popup.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(popup.getByText(`Delete “${name}”?`, { exact: true })).toBeVisible();
}

test('deleting an inactive preset requires confirmation and preserves temporary zoom', async ({ context, sites }) => {
  const worker = await viewport(context);
  const ids = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  await requestDeletion(popup, 'Laptop');
  await popup.getByRole('button', { name: 'Cancel' }).click();
  await expect(popup.getByRole('button', { name: 'Laptop · 100%' })).toBeVisible();
  await requestDeletion(popup, 'Laptop');
  await popup.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(popup.getByRole('button', { name: 'Monitor', pressed: true })).toBeVisible();
  await popup.reload();
  await expect(popup.getByRole('button', { name: /%$/ })).toHaveText(['Monitor · 125%']);
  expect(await zoom(worker, ...ids)).toEqual([150, 125]);
});

test('confirming active deletion restores saved site zoom and an empty list stays Off after restart', async ({ context, sites, profile }) => {
  const { worker, settings, popup, ids } = await setupRestoration(context, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), ids[0]);
  await requestDeletion(popup, 'Laptop');
  await expect(popup.getByText(/Off.*restore.*saved site zoom/i)).toBeVisible();
  await popup.getByRole('button', { name: 'Cancel' }).click();
  await expect(popup.getByRole('button', { name: 'Laptop', pressed: true })).toBeVisible();
  expect(await zoom(worker, ...ids)).toEqual([150, 100]);
  await requestDeletion(popup, 'Laptop');
  const confirm = popup.getByRole('button', { name: 'Confirm deletion' });
  await confirm.click();
  await expect(popup.getByRole('button', { name: 'Off', pressed: true })).toBeVisible();
  await expect(popup.getByRole('button', { name: /%$/ })).toHaveText(['Monitor · 125%']);
  expect(await zoom(worker, ...ids)).toEqual([90, 110]);
  await checkSavedZoom(settings);
  await requestDeletion(popup, 'Monitor');
  await confirm.click();
  async function checkEmpty(page) {
    await expect(page.getByRole('button', { name: 'Off', pressed: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add' })).toBeEnabled();
    await expect(page.getByRole('button', { name: /%$/ })).toHaveCount(0);
  }
  await checkEmpty(popup);
  await context.close();
  const restarted = await launch(profile);
  try {
    await checkEmpty(await openPopup(restarted, await viewport(restarted)));
  } finally {
    await restarted.close();
  }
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

test('toolbar treats matching standard 33% and 67% tabs as matching but still reports differences', async ({ context, sites }) => {
  const worker = await viewport(context);
  const creator = await openPopup(context, worker);
  for (const [name, label] of [['Third', '33%'], ['Two-thirds', '67%']]) {
    await creator.getByRole('button', { name: 'Add' }).click();
    await creator.getByRole('textbox', { name: 'Name' }).fill(name);
    await creator.getByRole('combobox').selectOption({ label });
    await creator.getByRole('button', { name: 'Save' }).click();
    await expect(creator.getByRole('button', { name: `${name} · ${label}`, pressed: false })).toBeVisible();
  }
  await creator.close();

  const popup = await toolbar(context, worker);
  const page = await context.newPage();
  await page.goto(sites[0]);
  await popup.open(page);
  await popup.select('Third · 33%');
  await popup.expectSelection('Third · 33%');
  expect(await worker.evaluate(() => chrome.tabs.getZoom())).toBeCloseTo(1 / 3, 5);
  await popup.select('Two-thirds · 67%');
  await popup.expectSelection('Two-thirds · 67%');
  expect(await worker.evaluate(() => chrome.tabs.getZoom())).toBeCloseTo(2 / 3, 5);
  await popup.close();
  await worker.evaluate(() => chrome.tabs.setZoom(1.5));
  await popup.open(page);
  await popup.expectSelection('Two-thirds · 67%', 'This tab · 150%');
});

async function checkSkippedTab({ worker, popup, page, ids, percent, monitor, laptop }) {
  await popup.open(page);
  await popup.select('Monitor · 125%');
  await popup.expectSelection('Monitor · 125%', monitor);
  expect(await zoom(worker, ...ids)).toEqual([125, percent]);
  await popup.close();
  await popup.open(page);
  await popup.expectSelection('Monitor · 125%', monitor);
  await popup.select('Laptop · 100%');
  await popup.expectSelection('Laptop · 100%', laptop);
  expect(await zoom(worker, ...ids)).toEqual([100, percent]);
}

test('recovery after Reload in the extensions manager keeps existing documents', async ({ context, sites }) => {
  const worker = await viewport(context);
  const manager = context.pages()[0];
  await manager.goto('chrome://extensions');
  const developer = manager.getByRole('switch', { name: 'Developer mode' });
  if (!await developer.isChecked()) await developer.click();
  const ids = await openSites(worker, sites);
  const pages = context.pages().filter(page => sites.includes(page.url()));
  expect(pages).toHaveLength(2);
  for (const page of pages) await page.evaluate(() => document.body.append('Unsaved draft'));
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), ids[0]);
  const before = await openPopup(context, worker);
  const url = before.url();
  await select(before, 'Laptop');
  await before.close();
  await manager.bringToFront();
  await manager.locator('extensions-item').filter({ hasText: 'Viewport' })
    .locator('#dev-reload-button').click({ timeout: 3000 });
  await expect(manager.getByText(/Reloaded|Extension reloaded/i).first()).toBeVisible({ timeout: 3000 });
  const popup = await context.newPage();
  await popup.goto(url);
  await select(popup, 'Monitor');
  // The original worker was destroyed by Reload. Read zoom from the new popup.
  const recover = popup.getByRole('button', { name: 'Recover tabs…' });
  await recover.click();
  await expect(popup.getByRole('heading', { name: 'Apply 125% to 2 tabs?' })).toBeVisible();
  await expect(popup.getByText(/override another extension/)).toBeVisible();
  await popup.getByRole('button', { name: 'Cancel' }).click();
  expect(await zoom(popup, ...ids)).toEqual([100, 100]);
  await recover.click();
  await popup.getByRole('button', { name: 'Confirm recovery' }).click();
  await expect.poll(() => zoom(popup, ...ids)).toEqual([125, 125]);
  for (const page of pages) await expect(page.locator('body')).toContainText('Unsaved draft');
  await select(popup, 'Off');
  expect(await zoom(popup, ...ids)).toEqual([90, 100]);
  await expect(recover).toBeHidden();
});

test('recovery preserves temporary zoom and reports when no recoverable tabs remain', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [managed, conflict] = await openSites(worker, sites);
  await setConflictingZoom(worker, conflict);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await worker.evaluate(id => chrome.tabs.setZoom(id, 1.5), managed);
  const recover = popup.getByRole('button', { name: 'Recover tabs…' });
  await recover.click();
  await expect(popup.getByRole('heading', { name: 'Apply 125% to 1 tab?' })).toBeVisible();
  await popup.getByRole('button', { name: 'Confirm recovery' }).click();
  await expect(popup.getByText('Recovered 1 of 1 tab.')).toBeVisible();
  await recover.click();
  await expect(popup.getByText('No tabs with conflicting per-tab zoom found.')).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Confirm recovery' })).toBeHidden();
  expect(await zoom(worker, managed, conflict)).toEqual([150, 125]);
});

test('recovery rejects a confirmation after another popup switches presets', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [regular, conflict] = await openSites(worker, sites);
  await setConflictingZoom(worker, conflict);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await popup.getByRole('button', { name: 'Recover tabs…' }).click();
  await expect(popup.getByRole('heading', { name: 'Apply 125% to 1 tab?' })).toBeVisible();
  await select(await openPopup(context, worker), 'Laptop');
  await popup.getByRole('button', { name: 'Confirm recovery' }).click();
  await expect(popup.getByRole('alert')).toContainText('Could not recover tabs');
  expect(await zoom(worker, regular, conflict)).toEqual([100, 175]);
});

test('recovery skips pending navigation and preserves both sites’ saved zoom', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [first, second] = await openSites(worker, sites);
  await worker.evaluate(id => chrome.tabs.setZoom(id, 0.9), first);
  await setConflictingZoom(worker, second);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await popup.getByRole('button', { name: 'Recover tabs…' }).click();
  const confirm = popup.getByRole('button', { name: 'Confirm recovery' });
  await expect(confirm).toBeVisible();
  const moving = context.pages().find(page => page.url() === sites[1]);
  const pending = Promise.withResolvers();
  await moving.route(sites[0], route => pending.resolve(route));
  const navigation = moving.goto(sites[0]);
  const request = await pending.promise;
  await confirm.click();
  await expect(popup.getByText('Recovered 0 of 1 tab.')).toBeVisible();
  expect(await zoom(worker, second)).toEqual([175]);
  await request.continue();
  await navigation;
  await expect.poll(() => zoom(worker, second)).toEqual([125]);
  await select(popup, 'Off');
  expect(await zoom(worker, ...await openSites(worker, sites))).toEqual([90, 100]);
});

test('recovery rechecks scope and skips new conflicts outside the confirmed list', async ({ context, sites }) => {
  const worker = await viewport(context);
  const [changed, later] = await openSites(worker, sites);
  await setConflictingZoom(worker, changed);
  await worker.evaluate(id => chrome.tabs.setZoomSettings(id, { mode: 'disabled' }), later);
  const popup = await openPopup(context, worker);
  await select(popup, 'Monitor');
  await popup.getByRole('button', { name: 'Recover tabs…' }).click();
  await expect(popup.getByRole('heading', { name: 'Apply 125% to 1 tab?' })).toBeVisible();
  await worker.evaluate(id => chrome.tabs.setZoomSettings(id, { mode: 'disabled' }), changed);
  await setConflictingZoom(worker, later);
  await popup.getByRole('button', { name: 'Confirm recovery' }).click();
  await expect(popup.getByText('Recovered 0 of 1 tab.')).toBeVisible();
  expect(await zoom(worker, changed, later)).toEqual([100, 175]);
});

const conflictMessage = 'This tab has conflicting zoom settings. Use Recover tabs… or reload this page.';

test('toolbar explains how to recover when an extension reload clears managed tab records', async ({ context, sites }) => {
  const worker = await viewport(context);
  const toolbarPopup = await toolbar(context, worker);
  const [, id] = await openSites(worker, sites);
  const popup = await openPopup(context, worker);
  await select(popup, 'Laptop');
  await expect.poll(() => worker.evaluate(id => chrome.tabs.getZoomSettings(id), id))
    .toMatchObject({ scope: 'per-tab' });
  await popup.close();
  // Simulate an extension reload: the document keeps per-tab zoom but session storage is lost.
  await worker.evaluate(() => chrome.storage.session.clear());
  const page = context.pages().find(page => page.url() === sites[1]);
  await toolbarPopup.open(page);
  await toolbarPopup.select('Monitor · 125%');
  await toolbarPopup.expectSelection('Monitor · 125%', `This tab · 100%\n${conflictMessage}`);
  expect(await zoom(worker, id)).toEqual([100]);
  await toolbarPopup.close();
  const fresh = await worker.evaluate(async url => (await chrome.tabs.create({ url })).id, sites[0]);
  await expect.poll(() => zoom(worker, fresh)).toEqual([125]);
  await page.reload();
  await expect.poll(() => zoom(worker, id)).toEqual([125]);
});

test('toolbar explains conflicting zoom settings and still switches other tabs', async ({ context, sites }) => {
  const worker = await viewport(context);
  const popup = await toolbar(context, worker);
  const ids = await openSites(worker, sites);
  const page = context.pages().find(page => page.url() === sites[1]);
  await setConflictingZoom(worker, ids[1]);
  const reason = `This tab · 175%\n${conflictMessage}`;
  await checkSkippedTab({ worker, popup, page, ids, percent: 175, monitor: reason, laptop: reason });
});

test('toolbar explains Chrome’s zoom restriction on Settings and still switches other tabs', async ({ context, sites }) => {
  const worker = await viewport(context);
  const popup = await toolbar(context, worker);
  const ids = await openSites(worker, [sites[0], 'chrome://settings/']);
  const page = context.pages().find(page => page.url() === 'chrome://settings/');
  const reason = 'Chrome blocks zoom changes on this page.';
  await checkSkippedTab({
    worker, popup, page, ids, percent: 100, monitor: `This tab · 100%\n${reason}`, laptop: reason,
  });
});
