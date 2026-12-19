# Require confirmation before taking over conflicting per-tab zoom

Chrome exposes zoom mode and scope without identifying the controller.
[Session storage](https://developer.chrome.com/docs/extensions/reference/api/storage#property-session)
survives a service worker restart, but reloading Viewport clears managed tab
records while open documents can retain per-tab zoom. Treat those tabs as
conflicts until the user confirms recovery or the document changes.

## Considered options

- Automatic takeover could override another extension. Matching a previous
  percentage cannot establish ownership and misses temporary zoom changes.
- Refreshing every affected page could lose unsaved work.
- **Confirmed recovery** shows the active percentage, count across windows,
  and override warning. Only the confirmed tabs can become managed, without
  refreshing documents or requesting access to browsing history.

## Consequences

Recheck the active preset and each candidate before writing. Skip loading
tabs because navigation can reset zoom scope. A successful recovery lets
Off restore saved site zoom; Viewport cannot reconstruct another extension’s
previous per-tab settings. See the [recovery contract](../../.scratch/page-zoom-presets/spec.md#tab-recovery).
