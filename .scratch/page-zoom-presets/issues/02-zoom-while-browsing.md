# 02: Keep zoom consistent as you browse

Status: ready-for-agent

**Blocked by:** [01: Switch presets and restore open tabs](01-switch-and-restore.md).

**What to build:** Keep the active preset in effect as pages open, reload,
and return after a restart. Let someone briefly zoom in to read a page without
losing that change when they switch tabs or move within the same document.

**Scope:** [Page zoom presets](../spec.md), scenarios 1, 3, and 6. Use the
two example presets from 01. This ticket owns when zoom changes as a user
browses. Preset editing and popup feedback are covered separately.

## Acceptance criteria

- [x] With Monitor active, opening a website in an existing or new regular
      window applies 125% as the page becomes available. A discarded tab
      receives the current preset when it loads.
- [x] A protected or conflicting tab stays untouched. If it later loads an
      eligible document, apply the active preset. Incognito remains unaffected.
- [x] Manually zoom one of two same-site tabs to 150%. It keeps 150% across
      tab switches, section links, in-page history changes, and service worker
      restarts. The other tab stays at 125%.
- [x] Reloading or loading another document, including a new page on the same
      site, returns that tab to 125%. Its saved site zoom remains intact.
- [x] After restarting Chrome, restored and newly opened tabs use the last
      selected preset. Repeat with Off selected: Chrome retains control.
- [x] Switching presets or choosing Off while a page loads leaves the page
      consistent with the latest selection. A delayed update cannot reinstate
      an earlier preset or overwrite saved site zoom.
- [x] Add automated regression checks for these transitions. Verify real
      document loads, same-document navigation, and a browser restart in
      an isolated Chrome profile. Record the results.

## Comments

- Ticket 01's restoration gate passed at the clean review baseline
  `8869268833493615701b052c68e164d2796f71b8`. Implementation: `58565bb`.
  `npm ci` and `npm run typecheck` passed. Node 24.22.1. Used the project's
  Playwright runner because MCP lacked Viewport. Each test used
  `TMPDIR="$PWD/node_modules"` and a fresh disposable profile, checked the
  worker's manifest name on each launch and reopened the same profile for
  `--restore-last-session`. Google Chrome ran headless using Developer mode
  and the unpacked extension test flags in `tests/zoom.spec.js`; the native
  Load unpacked chooser was not exercised.
- New tabs in two windows initially stayed at 100%. Applying Monitor on
  loading fixed that, including before a slow image finished loading. Both
  browsers also emitted loading events for changes within a document.
  Checking Chrome's per-tab scope preserved 150% temporary zoom across
  tab switches, a section link, history changes and a worker stop/restart.
  The other same-site tab stayed at 125%. Reload and full same-site
  navigation restored 125%. Off returned both to 90%; Chrome's Zoom levels
  list still showed only `localhost` at 90%.
- `npm test -- -g 'session restore' --repeat-each=3 --workers=2` passed
  3/3 in Chromium and 3/3 with `GOOGLE_CHROME=1` in Chrome. A first
  attempt to identify restored tabs by window focus measured a setup tab.
  Closing setup tabs before querying Chrome isolated both restored sites:
  125% / 125% with Monitor and 90% / 100% after restarting with Off, also
  verified on fresh tabs. The popup retained each selection.
- A discarded tab stayed discarded during selection and got Monitor on
  reload. Chrome settings and another controller's 175% stayed unchanged,
  then both tabs reached 125% after navigating to eligible documents.
  Incognito page scale stayed unchanged. Global selections used the popup
  document, and `chrome.tabs.setZoom` simulated manual controls. Ticket 04
  covers current-tab feedback in the real toolbar popup.
- Merged-build diagnosis: on `9dc5811`, the serial session restore check
  failed 5/5 with `[90, 100]` or `[90, 125]` instead of `[125, 125]`.
  Instrumented runs with disposable profiles showed restored tabs could finish
  loading before Viewport's service worker registered `tabs.onUpdated`, so
  their load events were missed. This was a real startup race, not a test
  issue. Fix `0f15d6a` reconciles the active preset once per browser session
  when the worker starts, also handles completed loads, and preserves
  managed temporary zoom across worker restarts. The existing session restore
  test is red before the fix and green after it.
- Merged current `feat/page-zoom-presets` (`cd8093c`, with ticket 04) into
  `viewport-impl-02` at `227c0c9` with no conflicts. On the combined build
  with Node 24.22.1, `npm run typecheck` passed. Playwright Chromium
  Chrome/161.0.8219.4: full suite `npm test -- --reporter=line` passed 26/26;
  `-g 'session restore' --repeat-each=5 --workers=1` passed 5/5 and
  `--workers=2` passed 5/5. Google Chrome Chrome/160.0.8195.19:
  `GOOGLE_CHROME=1 npm test -- --output=test-results-google --reporter=line`
  passed 26/26; session restore repeats passed 5/5 serially and 5/5 with two
  workers. All browser checks used fresh disposable profiles and
  `TMPDIR="$PWD/node_modules"`; Chrome ran headless with the test flags above.
  No unresolved failures for this ticket.
- Final review from `24e0efd`: the worker now marks startup complete after
  reading the selection and finishing the restored-tab pass. Off completes
  without changing tabs. Conflicts use one check before the load guard;
  ownership is still rechecked before zoom changes and restoration.
  `npm run typecheck` passed. With `TMPDIR="$PWD/node_modules"` and disposable
  profiles, `npm test -- --reporter=line` passed 28/28 on Playwright Chromium
  161.0.8219.4 and `GOOGLE_CHROME=1 npm test -- --output=test-results-google --reporter=line`
  passed 28/28 on headless Google Chrome 160.0.8195.19. Both included
  session restore, worker restart, conflicting controls and Off during
  navigation. Startup storage or query failures were not injected.
