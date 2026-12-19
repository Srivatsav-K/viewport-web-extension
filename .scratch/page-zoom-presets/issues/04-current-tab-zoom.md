# 04: Explain the current tab’s zoom

Status: ready-for-agent

**Blocked by:** [01: Switch presets and restore open tabs](01-switch-and-restore.md).

**What to build:** Show why the current tab looks different from the active
preset. Keep the popup useful on a page that Chrome prevents Viewport from
zooming, so users can still change the other tabs.

**Scope:** [Page zoom presets](../spec.md), popup feedback in scenarios 3
and 6. Use existing open tabs, the example presets, and the outcomes from
01. Ticket 02 owns automatic application when a new document loads.

## Acceptance criteria

- [x] With Monitor active and the current tab manually zoomed to 150%, opening
      the popup shows both “Monitor · 125%” and “This tab · 150%”. Opening
      the popup leaves temporary zoom intact.
- [x] Switch to another tab at 125% and reopen the popup. The selected
      preset remains clear and the previous tab’s temporary zoom is gone
      from the display.
- [x] On a protected page, explain that Chrome blocks zoom changes there.
      For conflicting controls, use neutral wording such as “This tab has
      conflicting zoom settings.” Chrome does not identify their owner.
- [x] From either skipped page, selecting a preset still updates eligible
      tabs. The skipped page remains unchanged and the popup accurately
      reflects the selection and reason for skipping.
- [x] Reselecting Monitor clears the temporary difference on a managed tab.
      Choosing Off clears the active preset indication and any stale
      temporary zoom message.
- [x] Add automated popup checks for matching, temporary, protected,
      conflicting, and Off states. Verify the popup in Chrome using a
      manually zoomed tab and a protected page, and record the results.

## Comments

- Ticket 01 passed. Started from clean `8869268833493615701b052c68e164d2796f71b8`
  on `viewport-impl-04`. Implementation: `f0d7025`; review fixes:
  `e733faf`. Node 24.22.1, Playwright 1.66.1. `npm ci` and
  `npm run typecheck` passed.
- Playwright MCP lacked the Viewport worker. The project tests used
  `TMPDIR="$PWD/node_modules"` for disposable profiles, verified Viewport's
  service worker and opened the toolbar with `chrome.action.openPopup()`.
  An inactive extension page interacted with the toolbar's document while
  the site or Settings remained current. Chrome's native tab zoom API
  simulated manual zoom and measured the result independently of the popup.
- Playwright Chromium 161.0.8219.4: `npm test` passed 13/13.
- Installed Google Chrome 160.0.8195.19:
  `GOOGLE_CHROME=1 npm test -- --output=test-results-google` passed 13/13.
  Headless Chrome used Developer mode and the unpacked extension test flags.
  The native Load unpacked chooser was not exercised.
- In both browsers, Monitor stayed selected at 125% alongside “This tab ·
  150%”. Opening left that tab at 150%. The second same-site tab showed
  Monitor alone at 125%. Reselecting Monitor cleared the difference; Off
  cleared it and restored 90%, with Off still selected on reopening.
- On Settings and on a tab with conflicting per-tab zoom, the toolbar
  explained each skip after switching and on reopening. Both stayed at
  100% and 175% respectively as an eligible tab changed to 125% and 100%.
  Chrome reports ordinary zoom settings on Settings. Viewport remembers a
  rejected change for the tab so opening the popup never changes zoom.
- Review fixes in `e733faf` combined “This tab” zoom with the skip reason,
  shared tab-status classification between switching and feedback, guarded
  stale popup feedback, and updated test expectations. Re-verified against
  `8869268833493615701b052c68e164d2796f71b8` on `e733faf`:
  `npm run typecheck` passed;
  `TMPDIR="$PWD/node_modules" npm test -- --output=test-results` passed
  13/13 in Playwright Chromium 161.0.8219.4; and
  `TMPDIR="$PWD/node_modules" GOOGLE_CHROME=1 npm test -- --output=test-results-google`
  passed 13/13 in Google Chrome 160.0.8195.19. No unresolved findings or
  failures.
- Merged `feat/page-zoom-presets` (`9dc5811`, tickets 02 and 03) in
  `f0bea6c`, resolving ticket 04 conflicts only: kept load-trigger handling
  in the shared tab-status flow, feedback alongside preset editing and
  deletion, status styling, and both sets of tests. After the merge,
  `npm run typecheck` passed and both browsers passed the full 26/26 suite:
  `TMPDIR="$PWD/node_modules" npm test -- --output=test-results` in
  Playwright Chromium 161.0.8219.4 and
  `TMPDIR="$PWD/node_modules" GOOGLE_CHROME=1 npm test -- --output=test-results-google`
  in Google Chrome 160.0.8195.19.
- Review fix on `viewport-review-fixes` from integration tip `24e0efd`:
  `feedback.js` now compares the rounded observed tab percentage with the
  rounded active preset target, so matching Chrome 33% and 67% steps no
  longer show a false `This tab · 33%` or `This tab · 67%` difference while
  mismatched zoom still shows its value. Added real-toolbar popup checks for
  matching 33% and 67% and a 150% mismatch; verified failing before the fix
  and passing after it (Node 24.22.1, Playwright 1.66.1).
  `npm run typecheck` passed. `TMPDIR="$PWD/node_modules" npm test -- --reporter=line`
  passed 28/28 in Playwright Chromium 161.0.8219.4;
  `TMPDIR="$PWD/node_modules" GOOGLE_CHROME=1 npm test -- --output=test-results-google --reporter=line`
  passed 28/28 in Google Chrome 160.0.8195.19. Chrome ran headless with
  Developer mode and the unpacked extension test flags; the native Load
  unpacked chooser was not exercised. Runs used fresh disposable profiles and
  no private-state assertions. The new toolbar check repeated three times
  with two workers passed 6/6 in each browser alongside the custom preset
  restore check. No unresolved failures.
