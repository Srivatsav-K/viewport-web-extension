# 01: Switch presets and restore open tabs

Status: ready-for-agent

**Blocked by:** None (can start immediately).

**What to build:** Deliver a loadable Manifest V3 extension. From the toolbar
popup, select Laptop or Monitor to change page zoom across open tabs. Choose
Off to return each managed tab to its saved site zoom.

**Scope:** [Page zoom presets](../spec.md), scenarios 1–3 and 6 for already
open tabs. Read the restoration risk before implementing Off. Expose the
current selection and the outcome for each tab so later tickets can reuse
switching, restoration, and eligibility checks. Automatic application on
page loads, preset editing, and tab-specific popup messages belong to 02–04.

## Acceptance criteria

- [x] First use leaves existing zoom untouched. The popup shows Off selected,
      Laptop at 100%, and Monitor at 125%. Store the list and selection
      locally in this Chrome profile. Reopening the popup keeps the selection.
- [x] Selecting Monitor immediately sets all eligible tabs in two regular
      windows to 125%, including background tabs and sites with saved zoom.
      Selecting Laptop then sets those same tabs to 100%.
- [x] Manually zooming one of two tabs on the same site affects only that tab.
      Reselecting the active preset clears temporary zoom across eligible tabs.
- [x] Skip Incognito, protected pages, and conflicting zoom controls. A tab
      closing or failing during the operation leaves other tabs free to update.
- [x] Off immediately restores only managed tabs, including a manually zoomed
      tab. This still works after the extension service worker restarts.
      Chrome’s normal zoom controls work while Off.
- [x] Add automated checks for switching, reselecting, skipping, and restoring.
      Provide repeatable instructions to load the extension and run the tests.
- [x] In an isolated Chrome profile, run scenario 2 with a 110% default,
      a site saved at 90%, and a site without a saved value. Check both
      after reopening and verify the latter has no new saved entry. Repeat
      Off during navigation and check both sites for unintended preferences.
      Record the Chrome version, observed results, and any remaining race.

## Comments

- No blockers. Review baseline: `4688204e971d9e21563480b27465e42fbda559fa`
  (clean `main` before creating `feat/page-zoom-presets`). Approved test
  boundaries: popup interactions and observable browser behavior in
  disposable profiles.
- Implementation `f34d440`. [Build, load and test instructions](../../../README.md).
  Playwright MCP was connected but lacked the Viewport worker. Each test
  launched a disposable persistent profile, verified the worker's manifest,
  and removed the profile afterward. Node 24.22.1; Playwright 1.66.1.
- `npx playwright install chromium --no-shell`, `npm run typecheck`, and
  `npm test` passed (8/8 in Playwright Chromium 161.0.8219.4).
- `GOOGLE_CHROME=1 npm test -- --output=test-results-google` passed
  (8/8 in installed Google Chrome 160.0.8195.19). Chrome ran headless
  with Developer mode enabled at `chrome://extensions`. The native Load
  unpacked chooser was unavailable to automation; the test launched the
  unpacked directory with the test flags documented in `tests/zoom.spec.js`.
- In both browsers, Chrome's Zoom levels list showed only `localhost` at
  90%; `127.0.0.1` used the 110% default. Native tab zoom was 90/110,
  125/125 on Monitor, 100/100 on Laptop, then 90/110 on Off and after
  reopening. The saved list still contained only `localhost` at 90%.
  Stopping the worker at `chrome://serviceworker-internals/` before Off
  also restored a 150% temporary zoom, left an unrelated per-tab setting
  at 175%, and allowed Chrome zoom changes to propagate between normal tabs.
- `npm test -- -g 'during navigation' --repeat-each=4 --workers=2` and
  the same with `GOOGLE_CHROME=1` passed 4/4 each. Released a pending
  navigation from the default host to the saved host during Off: both
  tabs ended at 90%, reopening the hosts gave 90/110, and no entry changed.
  Chrome offers no atomic scope check and zoom reset. Navigation between
  calls remains a race; a brief intermediate zoom may be visible.
- The real toolbar popup reproduced overlapping Monitor and Off requests
  leaving tabs in per-tab mode. Serializing selections fixed this in both
  browsers (`npm test -- -g 'quick switch'`). Other tests drive the popup
  document as a tab; no current-tab UI is under test. Chrome's tab zoom
  API simulates manual zoom changes. The close-during-switch check races
  a real tab close; it cannot guarantee the exact call that sees the close.
- Review against `4688204`: handled worker storage and lock errors, corrected
  test terminology, shared ownership cleanup and conflict setup, and checked
  the toolbar's actual return to Off. Both browsers reproduced an observed
  conflict followed by another controller's 175% being overwritten with
  125%. Clearing ownership on conflict preserved 175% across switching and
  Off. Chrome cannot identify a different controller that takes over without
  an observable mode or scope change. Added coverage for 150% temporary
  zoom surviving tab switches and a section link before reselection.
- Final verification after review: `npm ci`, `npm run typecheck`, `npm test`
  (9/9 Chromium 161.0.8219.4), and
  `GOOGLE_CHROME=1 npm test -- --output=test-results-google`
  (9/9 Google Chrome 160.0.8195.19) passed. No unresolved test failures.

### Restoration gate recheck — 2026-12-19

- Passed on `881bcb6` (`feat/page-zoom-presets`), with no implementation or
  test changes. Node 24.22.1, Playwright 1.66.1. `npm ci` and
  `npm run typecheck` passed. Browser commands used `TMPDIR="$PWD/node_modules"`
  for a fresh disposable profile per test. Each launch confirmed the Viewport
  service worker by manifest name.
- Playwright Chromium 161.0.8219.4: `npm test` passed 9/9;
  `npm test -- -g 'during navigation' --repeat-each=4 --workers=2` passed 4/4.
- Google Chrome 160.0.8195.19: `GOOGLE_CHROME=1 npm test -- --output=test-results-google`
  passed 9/9; the same command with `-g 'during navigation' --repeat-each=4 --workers=2`
  passed 4/4. Headless Chrome used Developer mode and the unpacked extension
  test flags; the native Load unpacked chooser was not exercised.
- In both browsers, scenario 2 measured `localhost` / `127.0.0.1` at
  90% / 110%, then 125% / 125% on Monitor, 100% / 100% on Laptop and
  90% / 110% on Off and after reopening. Only `localhost` had a saved entry
  (90%) before and after. Off during navigation to `localhost` left both
  tabs at 90%, the same single entry and 90% / 110% on reopening. No race
  reproduced; the separate Chrome calls still allow a navigation between them.
  Off after a worker restart and rapid switching in the real toolbar popup
  also passed. No outstanding restoration failures.
