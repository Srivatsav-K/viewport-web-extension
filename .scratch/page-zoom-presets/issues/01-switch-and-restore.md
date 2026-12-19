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

- [ ] First use leaves existing zoom untouched. The popup shows Off selected,
      Laptop at 100%, and Monitor at 125%. Store the list and selection
      locally in this Chrome profile. Reopening the popup keeps the selection.
- [ ] Selecting Monitor immediately sets all eligible tabs in two regular
      windows to 125%, including background tabs and sites with saved zoom.
      Selecting Laptop then sets those same tabs to 100%.
- [ ] Manually zooming one of two tabs on the same site affects only that tab.
      Reselecting the active preset clears temporary zoom across eligible tabs.
- [ ] Skip Incognito, protected pages, and conflicting zoom controls. A tab
      closing or failing during the operation leaves other tabs free to update.
- [ ] Off immediately restores only managed tabs, including a manually zoomed
      tab. This still works after the extension service worker restarts.
      Chrome’s normal zoom controls work while Off.
- [ ] Add automated checks for switching, reselecting, skipping, and restoring.
      Provide repeatable instructions to load the extension and run the tests.
- [ ] In an isolated Chrome profile, run scenario 2 with a 110% default,
      a site saved at 90%, and a site without a saved value. Check both
      after reopening and verify the latter has no new saved entry. Repeat
      Off during navigation and check both sites for unintended preferences.
      Record the Chrome version, observed results, and any remaining race.

## Comments

- No blockers. Review baseline: `4688204e971d9e21563480b27465e42fbda559fa`
  (clean `main` before creating `feat/page-zoom-presets`). Approved test
  boundaries: popup interactions and observable browser behavior in
  disposable profiles.
