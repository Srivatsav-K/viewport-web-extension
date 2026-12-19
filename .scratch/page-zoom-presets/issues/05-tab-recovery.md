# 05: Recover tabs after an extension reload

Status: ready-for-agent

**Blocked by:** [02: Zoom while browsing](02-zoom-while-browsing.md) and
[04: Current tab zoom](04-current-tab-zoom.md).

**Scope:** [Tab recovery](../spec.md#tab-recovery), acceptance scenario 7.
See [ADR 0002](../../../docs/adr/0002-confirm-tab-recovery.md) for why
ordinary preset changes must continue to skip conflicting tabs.

## Acceptance criteria

- [x] After reloading Viewport with Laptop active, selecting Monitor leaves
      conflicting tabs at 100%. Explain recovery in the toolbar popup.
- [x] Show the count across regular windows, target percentage and override
      warning. Cancel leaves tabs unchanged. Hide recovery while Off.
- [x] Apply the preset to confirmed recoverable tabs without refreshing
      pages. Preserve drafts and restore saved site zoom when switched Off.
- [x] Leave temporary zoom in managed tabs alone. Report successful recovery
      and explain when there are no recoverable tabs.
- [x] Reject a stale selection. Skip tabs navigating during confirmation,
      tabs whose zoom mode changed and new conflicts outside the preview.

## Comments

- `8aeb5cb` added confirmed recovery. `eb6e260` excluded loading tabs to
  reduce the risk of writing a preset to saved site zoom during navigation.
  Chrome still checks scope and changes zoom in separate calls.
- 2026-12-19: `npm run typecheck` passed. `npm test` passed 35/35 in
  Playwright Chromium 161.0.8219.4. `GOOGLE_CHROME=1 npm test -- --output=test-results-google`
  passed 35/35 in Google Chrome 160.0.8195.19. Both used disposable profiles.
- The [browser tests](../../../tests/zoom.spec.js) reload Viewport through
  the extensions manager and check page content and actual tab zoom across
  two windows. A separate toolbar test simulates loss of session records.
  Icon checks decode the declared assets; Chrome’s native zoom bubble is
  outside the popup document and is a [manual check](../../../WORKFLOW.md#browser-checks).
