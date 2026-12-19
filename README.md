# Viewport

Viewport lets you switch page zoom across Chrome windows with one preset.
Choose **Off** to restore each site's saved zoom.

## Install locally after cloning

The [extension/](extension/) folder is ready to load. **No Node.js, npm, or
build step is required.**

1. Open Google Chrome in the profile where you want to use Viewport.
2. Enter `chrome://extensions` in the address bar and press Enter.
3. Turn on **Developer mode** in the upper-right corner.
4. Click **Load unpacked** and select the **`extension/`** folder inside
   the cloned repository. If you cloned into `viewport-web`, select
   `viewport-web/extension/`. It contains [manifest.json](extension/manifest.json).
5. Find **Viewport** on the extensions page. Open the **Extensions** menu
   (puzzle piece) in the toolbar and click the pin next to **Viewport**.

Keep the cloned folder in place. Chrome loads the extension directly from it.
Repeat these steps for each browser profile where you want to use Viewport.

**Other Chromium-based browsers:** In Microsoft Edge, open `edge://extensions`.
In Brave, open `brave://extensions`. Look for **Developer mode** and
**Load unpacked**, then select the same folder. Viewport has been tested in
Google Chrome and Chromium; Edge and Brave are unverified.

## Try it

1. Open two regular websites and click **Viewport** in the toolbar.
   On first use, **Off** is selected and your existing zoom is unchanged.
2. Choose **Monitor · 125%** to zoom both pages, then **Laptop · 100%**
   to switch them back to 100%.
3. Choose **Off** to restore each site's saved zoom. Use **Add** to create
   your own preset, or **Edit** to change or delete one.

The active preset applies to eligible tabs across regular windows, including
new and restored pages. Discarded tabs get the current preset when they load.
Chrome remembers your selection, including Off, across restarts.

Use Chrome's zoom controls for a temporary change in one tab. It lasts through
tab switches, section links and other changes within the document. Reloading
or opening a different document reapplies the active preset. Select the
active preset again to clear temporary zoom in all managed tabs.

**Why does a second zoom popup appear?** Chrome may briefly show its own
zoom controls with Viewport's icon when a preset changes page zoom. The icon
identifies which extension made the change. Chrome controls this popup;
Viewport cannot hide it. It dismisses automatically.

## Update or remove Viewport

**Choose Off first** so Viewport can restore saved site zoom before Chrome
clears its record of managed tabs.

- **Update:** Run `git pull` in the cloned repository, then open
  `chrome://extensions` and click the **Reload** icon on the Viewport card.
- **Remove:** Open `chrome://extensions` and click **Remove** on the
  Viewport card. Confirm when prompted.

If you reloaded Viewport with a preset active, existing tabs may report
**conflicting zoom settings**. Chrome can keep the tab's zoom while clearing
Viewport's record of managing it. To recover without refreshing pages:

1. Keep your active preset or select the one you want. Click **Recover tabs…**.
2. Review the percentage and number of tabs across all regular windows.
   Chrome cannot tell Viewport which extension set their zoom.
3. Choose **Confirm recovery** to apply the preset, or **Cancel** to leave
   the tabs alone. Recovery may override another extension's zoom. You can
   also refresh individual pages to reapply the preset as they load.

Recovery only includes fully loaded tabs with automatic per-tab zoom outside
Viewport's control. It skips managed tabs, including those with temporary
zoom. The popup reports how many tabs were recovered. **Off** restores saved
site zoom in recovered tabs.

## Privacy and permissions

Only `storage` is requested. Presets and selection stay in local storage for
this Chrome profile. Session storage holds tab IDs across service worker
restarts. Viewport uses Chrome's native zoom controls without reading page
contents or URLs. Viewport skips Incognito and protected pages. Ordinary
preset changes skip conflicting zoom controls. A regular tab can become
eligible again when it loads another page.

## Developer checks (optional)

Use Node.js 24 and npm from the repository root:

```sh
npm ci
npx playwright install chromium --no-shell
npm run typecheck
npm test
```

`npm run typecheck` checks the extension JavaScript. `npm test` runs
Playwright's bundled Chromium with a fresh temporary profile per test. The
session restore check reopens that same profile with `--restore-last-session`,
with Monitor, Off, and a custom Reading preset at 115%. A local HTTP server serves two
distinct hosts (`localhost` and `127.0.0.1`). The tests verify the service
worker, use the popup document for global selections and the real toolbar
popup for rapid switching and current-tab feedback, and check tab zoom and Chrome's Zoom levels list
independently. The [recovery checks](.scratch/page-zoom-presets/issues/05-tab-recovery.md)
include reloading Viewport from `chrome://extensions` with a preset active.

To repeat the suite with installed Google Chrome:

```sh
GOOGLE_CHROME=1 npm test -- --output=test-results-google
```

This runs headless with a disposable profile. It uses a version-dependent
Chrome test flag to load the unpacked directory. If the worker fails to
load, follow the installation steps above in a disposable Chrome profile
and verify manually:

1. While Off, set Chrome's default page zoom to 110% in Appearance. Open
   sites on distinct hosts. Set the first to 90% with Chrome's zoom
   controls. At `chrome://settings/content/zoomLevels`, verify only that
   host has an entry.
2. Select Monitor, then Laptop. Verify both pages at 125%, then 100%.
   Select Off. Check 90% and 110%, close and reopen both sites, and check
   those percentages and the single 90% entry again.
3. Repeat, choosing Off while the second site navigates to the first.
   Reopen both and check the same values and saved entry. Chrome's scope
   check, zoom reset and return to per-origin mode are separate calls.
   A transient zoom change is possible, and a navigation committing between
   calls can still race with restoration.
