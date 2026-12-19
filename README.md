# Viewport

Open Viewport from the Chrome toolbar and select **Monitor · 125%** or
**Laptop · 100%**. The active preset applies to eligible tabs across regular
windows, including new and restored pages. Discarded tabs get the current
preset when they load. **Off** returns managed tabs to Chrome's saved site
zoom. Chrome remembers your selection, including Off, across restarts.

Use Chrome's zoom controls for a temporary change in one tab. It lasts through
tab switches, section links and other changes within the document. Reloading
or opening a different document reapplies the active preset. Select the
active preset again to clear temporary zoom in all managed tabs.

## Load locally

The `extension/` directory is the complete Manifest V3 build. No compilation
or dependency installation is needed to load it.

1. In a disposable Chrome profile, visit `chrome://extensions`, enable
   **Developer mode**, choose **Load unpacked**, and select `extension/`.
2. Pin Viewport from the Extensions menu. Open two websites, then click
   Viewport. Off should be selected on first use.
3. After changing extension files, click **Reload** on the extension card.
   Choose Off before reloading or disabling the extension: reloading clears
   the session records used to identify managed tabs.

Only `storage` is requested. Presets and selection stay in local storage for
this Chrome profile. Session storage holds tab IDs across service worker
restarts. Viewport uses Chrome's native zoom controls without reading page
contents or URLs. Viewport skips Incognito, protected pages and tabs with
conflicting zoom controls. A regular tab can become eligible again when it
loads another page.

## Verify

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
first with Monitor selected and then with Off. A local HTTP server serves two
distinct hosts (`localhost` and `127.0.0.1`). The tests verify the service
worker, use the popup document for global selections and the real toolbar
popup for rapid switching, and check tab zoom and Chrome's Zoom levels list
independently.

To repeat the restoration and browsing checks with installed Google Chrome:

```sh
GOOGLE_CHROME=1 npm test -- --output=test-results-google
```

This runs headless with a disposable profile. It uses a version-dependent
Chrome test flag to load the unpacked directory. If the worker fails to
load, use the interactive steps above and verify manually:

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
