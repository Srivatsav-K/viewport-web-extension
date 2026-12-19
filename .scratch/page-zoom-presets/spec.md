# Viewport: page zoom presets

Status: ready-for-agent

## Goal

Switch every eligible website to a chosen page zoom in two clicks: open the
Chrome toolbar popup, then select a preset. For example, selecting Monitor at
125% takes tabs at 90% and 150% to 125% each. Choosing Off brings back each
site’s own zoom.

See the [glossary](../../GLOSSARY.md) for the terms used below.

## Scope

- One active preset covers all regular windows in the current Chrome profile
  on this computer, including background tabs and windows on other displays.
- Apply the preset to open tabs on selection and to new or restored pages as
  they become available. A discarded tab gets the preset when it loads.
- Remember the preset list and selection, including Off, across Chrome restarts.
  Keep them local to this profile and computer.
- Skip Incognito, pages where Chrome blocks zoom changes, and tabs already
  under conflicting zoom controls. A saved site zoom is never a conflict.
  Failure in one tab must not stop other tabs from updating.
- Laptop and Monitor are editable names. Switching is manual. Display detection,
  site exceptions, device sync, keyboard shortcuts, and other display settings
  are outside v1.

## Popup

On first use, show **Off** selected, **Laptop · 100%**, and **Monitor · 125%**.
Leave existing tabs untouched. Seed the examples once, even if the user later
deletes every preset.

Show each name and percentage, mark the current selection, and keep Off and
Add available. Include editing and deletion in the popup. Selecting a preset
applies it immediately without an Apply button.

When the current tab differs from the active preset, show both values, for
example, “Monitor · 125%” and “This tab · 150%”. For a protected page or
conflicting zoom controls, explain why the tab was skipped. Keep switching
available for other tabs. Reconsider a skipped tab when it loads a new page.

### Preset rules

- Trim surrounding spaces. Require a nonempty name unique without regard to
  case. Different names may share a percentage.
- Offer Chrome’s standard zoom steps and custom whole percentages from 25%
  through 500%, inclusive. Reject invalid entries without changing any tabs.
- Confirm every deletion. For the active preset, explain that deleting it
  turns the extension Off and restores saved site zoom.

| Action | Effect |
| --- | --- |
| Create a preset | Save it without changing the selection or any tab. |
| Select a preset, including the active one | Apply its percentage to all eligible tabs, clearing temporary zoom. |
| Change the active percentage and save | Apply the new percentage just as if the preset were selected again. |
| Rename only, edit an inactive preset, or delete an inactive preset | Leave tab zoom and the selection unchanged. |
| Choose Off or confirm deletion of the active preset | Clear the selection and immediately restore saved site zoom in managed tabs. Leave other tabs alone. |
| Delete the last preset | Stay Off with an empty list and the option to add a preset. |

## Temporary zoom

Chrome’s manual zoom controls remain usable. A manual change affects only
the current document in that tab, including when the same website is open in
another tab. Keep the change across tab switches, section links, and in-page
navigation such as opening an email without a document load.

Reloading or loading another document, even on the same site, reapplies the
active preset. Neither the preset nor temporary zoom should replace Chrome’s
saved site zoom. While Off, leave Chrome’s normal zoom behavior alone.

## Acceptance scenarios

1. **First use and persistence:** Install with two windows open. Verify the
   examples appear and no zoom changes. Select Monitor, restart Chrome, and
   verify restored tabs and a newly opened site use 125%.
2. **Absolute zoom and restoration:** Set Chrome’s default to 110%, save 90%
   for one site, and leave another site without a saved value. Switch from
   Monitor to Laptop. Both sites should be at 100%. Choose Off and verify
   90% and 110% respectively. Reopen both sites and verify the same values
   and no new saved entry for the second site.
3. **Isolation:** With Monitor active, zoom one of two tabs on the same site
   to 150%. Verify the other stays at 125% and the popup reports both values.
   Switch tabs and follow a section link; 150% persists. Reload and verify
   125%. Repeat with a full same-site navigation and with reselecting Monitor.
4. **Editing:** Create Reading at 115%. Reject ` reading `, blank names, 24%,
   115.5%, and 501% as custom entries. Accept 25% and 500%. Rename the active
   preset while a tab has temporary zoom; it persists. Change the active
   percentage to 115%; every eligible tab now uses 115%.
5. **Deletion:** Cancel deletion and verify nothing changes. Confirm deletion
   of the active preset while others remain. Verify Off, including restoration
   in a manually zoomed tab. Delete the remaining presets and restart Chrome;
   the list stays empty.
6. **Skipped tabs:** Include a Chrome settings page, a tab with conflicting
   zoom controls, and an Incognito window. Confirm they remain unchanged while
   eligible tabs update. Verify the popup explains skipped regular tabs and
   that navigating a skipped regular tab to an eligible page applies the preset.

## Browser testing

Use Playwright MCP for interactive checks when its browser has Viewport
loaded. For repeatable end-to-end tests, launch [Playwright's bundled
Chromium](https://playwright.dev/docs/chrome-extensions) with the unpacked
extension in a persistent context. Verify the extension is running before
testing zoom. Use a disposable profile per run and reopen that same profile
for restart checks. Keep personal profiles out of the tests.

Use distinct hostnames for the two sites in scenario 2. Two ports on
localhost can share saved site zoom. Before switching presets, verify that
the first site has a saved 90% entry and the second uses the 110% default
with no entry. Check actual tab zoom and saved site preferences independently
of the popup. Record the browser and version used. See the
[workflow](../../WORKFLOW.md#browser-checks) for the separate Google Chrome checks.

## Chrome implementation notes to verify

Use [Chrome’s native tab zoom](https://developer.chrome.com/docs/extensions/reference/api/tabs#type-ZoomSettingsScope)
in automatic, per-tab mode. Chrome resets this mode on a new document.
Track which tabs Viewport manages across service worker restarts. Chrome
exposes zoom settings without identifying the owner; avoid claiming tabs
already in a special mode. These behaviors should be possible with local and
session storage, without reading page content or collecting browsing history.

**Restoration risk:** [Chromium’s zoom controller](https://github.com/chromium/chromium/blob/main/components/zoom/zoom_controller.cc#L321-L345)
can save the current temporary value when returning to per-origin zoom on a
site without a saved preference. Test resetting to Chrome’s current default
while still in per-tab mode, then returning to automatic per-origin zoom.
Recheck ownership and scope before changes. The calls are separate, so a
brief change in zoom may be visible and navigation can race with restoration.
Test Off during navigation and check that neither site acquires an unintended
preference. This sequence requires browser validation.
