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

- [ ] Add Reading at 115% without changing the active preset or any tab.
      Selecting Reading then applies 115% across eligible tabs. Reopen the
      popup and verify that each preset shows its name and percentage,
      Reading is marked active, and Off and Add remain available.
- [ ] Trim surrounding spaces. Reject blank names and case-insensitive
      duplicates such as ` reading ` on both creation and editing. Allow
      distinct names to share a percentage.
- [ ] Offer Chrome’s standard zoom steps and custom whole percentages. Accept
      25% and 500%; reject 24%, 115.5%, and 501% as custom entries. Invalid
      input leaves the saved list, selection, and tab zoom unchanged.
- [ ] Renaming the active preset preserves its selection and temporary zoom.
      Editing or deleting an inactive preset leaves the selection and tabs
      untouched.
- [ ] Saving a different active percentage immediately applies it across
      eligible tabs and clears temporary zoom.
- [ ] Confirm every deletion. Warn that deleting the active preset switches
      to Off and restores saved site zoom. Cancellation changes nothing.
      Confirmation restores managed tabs even when other presets remain.
- [ ] Saved changes survive reopening the popup and restarting Chrome.
      Deleting the last preset leaves Off selected, Add available, and the
      list empty after restart. The examples appear only on first use.
- [ ] Add automated checks covering validation, selection effects, and
      persistence. Exercise scenarios 4–5 through the popup, including
      a manually zoomed tab, and record the results.
