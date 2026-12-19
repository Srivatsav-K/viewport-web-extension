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

- [ ] With Monitor active, opening a website in an existing or new regular
      window applies 125% as the page becomes available. A discarded tab
      receives the current preset when it loads.
- [ ] A protected or conflicting tab stays untouched. If it later loads an
      eligible document, apply the active preset. Incognito remains unaffected.
- [ ] Manually zoom one of two same-site tabs to 150%. It keeps 150% across
      tab switches, section links, in-page history changes, and service worker
      restarts. The other tab stays at 125%.
- [ ] Reloading or loading another document, including a new page on the same
      site, returns that tab to 125%. Its saved site zoom remains intact.
- [ ] After restarting Chrome, restored and newly opened tabs use the last
      selected preset. Repeat with Off selected: Chrome retains control.
- [ ] Switching presets or choosing Off while a page loads leaves the page
      consistent with the latest selection. A delayed update cannot reinstate
      an earlier preset or overwrite saved site zoom.
- [ ] Add automated regression checks for these transitions. Verify real
      document loads, same-document navigation, and a browser restart in
      an isolated Chrome profile. Record the results.
