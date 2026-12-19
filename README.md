# Viewport

Viewport switches page zoom across already open, eligible tabs in regular
Chrome windows. Open the toolbar popup and select **Monitor · 125%** or
**Laptop · 100%**. Select the active preset again to clear temporary zoom.
**Off** returns managed tabs to Chrome's saved site zoom.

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
contents or URLs. Chrome rejects changes to protected pages. Automatic
application on new documents, preset editing, and current-tab messages are
outside ticket 01.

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
restart check reopens that same profile. A local HTTP server serves two
distinct hosts (`localhost` and `127.0.0.1`). The tests verify the service
worker, use the popup document for global selections and the real toolbar
popup for rapid switching, and check tab zoom and Chrome's Zoom levels list
independently.

To repeat the restoration checks with installed Google Chrome:

```sh
GOOGLE_CHROME=1 npm test -- -g 'Off restores|during navigation'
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
