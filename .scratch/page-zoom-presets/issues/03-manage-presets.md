# 03: Create, edit, and delete presets

Status: ready-for-agent

**Blocked by:** [01: Switch presets and restore open tabs](01-switch-and-restore.md).

**What to build:** Let users manage their own presets in the toolbar popup,
including the original examples. Apply a changed active percentage immediately
and return to Off when the active preset is deleted.

**Scope:** [Page zoom presets](../spec.md), preset rules and scenarios 4–5.
Use open tabs and the switching and restoration behavior from 01. Verify
saved list contents across restarts independently of restored tab zoom.

## Acceptance criteria

- [x] Add Reading at 115% without changing the active preset or any tab.
      Selecting Reading then applies 115% across eligible tabs. Reopen the
      popup and verify that each preset shows its name and percentage,
      Reading is marked active, and Off and Add remain available.
- [x] Trim surrounding spaces. Reject blank names and case-insensitive
      duplicates such as ` reading ` on both creation and editing. Allow
      distinct names to share a percentage.
- [x] Offer Chrome’s standard zoom steps and custom whole percentages. Accept
      25% and 500%; reject 24%, 115.5%, and 501% as custom entries. Invalid
      input leaves the saved list, selection, and tab zoom unchanged.
- [x] Renaming the active preset preserves its selection and temporary zoom.
      Editing or deleting an inactive preset leaves the selection and tabs
      untouched.
- [x] Saving a different active percentage immediately applies it across
      eligible tabs and clears temporary zoom.
- [x] Confirm every deletion. Warn that deleting the active preset switches
      to Off and restores saved site zoom. Cancellation changes nothing.
      Confirmation restores managed tabs even when other presets remain.
- [x] Saved changes survive reopening the popup and restarting Chrome.
      Deleting the last preset leaves Off selected, Add available, and the
      list empty after restart. The examples appear only on first use.
- [x] Add automated checks covering validation, selection effects, and
      persistence. Exercise scenarios 4–5 through the popup, including
      a manually zoomed tab, and record the results.

## Comments

- Ticket 01 passed its restoration gate. Started on clean `viewport-impl-03`
  at `8869268833493615701b052c68e164d2796f71b8`. Implementation `1d0e21d`.
  `npm ci` and `npm run typecheck` passed (Node 24.22.1). Browser runs used
  `TMPDIR="$PWD/node_modules"` and a fresh disposable profile per test,
  reopening that profile for restarts. Each launch checked the Viewport
  service worker. The project Playwright runner loaded the unpacked build;
  MCP lacked the worker. Chrome used Developer mode and headless test flags,
  without the native Load unpacked chooser.
- `npm test`: 16/16 passed on Playwright Chromium 161.0.8219.4.
- Scenario 4: adding Reading left Monitor selected and two windows at
  150%/125%. Selecting Reading set both to 115%; the popup showed Reading
  selected after reopening and restarting. Blank and duplicate names were
  rejected on creation and editing, as were invalid custom values. The popup
  accepted 25%, 500%, and different names at 115%. Chrome's standard 33%
  step produced one-third zoom. Renaming Monitor to Desk and editing or
  deleting an inactive preset preserved 150%/125%. Changing the active
  percentage to 115% gave 115%/115%.
- Scenario 5: canceling deletion left the active Laptop preset and 150%/100%
  intact. Confirming deletion switched to Off with Monitor still available.
  Chrome restored 90%/110%; Zoom levels still showed just `localhost` at 90%.
  After deleting Monitor and restarting, Off and Add remained with no presets.
- These tests drive the popup document as a tab and simulate a manual zoom
  change with `chrome.tabs.setZoom`. A separate Playwright smoke check via
  `chrome.action.openPopup()` and `chrome.extension.getViews` also created
  Reading at 115% in the real toolbar popup in Chromium and Google Chrome.
  Restart checks here verify the saved list and selection independently of
  automatic application on restored tabs (ticket 02).
- Combined-branch verification on `viewport-review-fixes` from integration
  tip `24e0efd` (Node 24.22.1, Playwright 1.66.1; the criteria and original
  comments above were recovered from the `viewport-impl-03` working tree):
  `npm run typecheck` passed.
  `TMPDIR="$PWD/node_modules" npm test -- --reporter=line` passed 28/28 in
  Playwright Chromium 161.0.8219.4 and
  `TMPDIR="$PWD/node_modules" GOOGLE_CHROME=1 npm test -- --output=test-results-google --reporter=line`
  passed 28/28 in Google Chrome 160.0.8195.19. Chrome ran headless with
  Developer mode and the unpacked extension test flags; the native Load
  unpacked chooser was not exercised. All runs used fresh disposable profiles;
  restart checks reopened the same profile with `--restore-last-session`.
- Added permanent session-restore coverage for custom presets. Through the
  popup, the test created and selected Reading at 115%, navigated a tab, and
  restarted the same disposable profile. Both browsers verified the Viewport
  service worker, actual 115% zoom independently on both restored tabs and
  newly opened sites, and Reading still selected in the popup. Repeating this
  check plus the matching 33%/67% toolbar feedback check with
  `-g 'custom Reading|matching standard' --repeat-each=3 --workers=2 --reporter=dot`
  passed 6/6 in each browser. No private-state assertions; checks
  used popup interactions and observable browser behavior. No unresolved
  failures.
