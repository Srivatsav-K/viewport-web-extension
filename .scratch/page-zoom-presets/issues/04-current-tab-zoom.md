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

- [ ] With Monitor active and the current tab manually zoomed to 150%, opening
      the popup shows both “Monitor · 125%” and “This tab · 150%”. Opening
      the popup leaves temporary zoom intact.
- [ ] Switch to another tab at 125% and reopen the popup. The selected
      preset remains clear and the previous tab’s temporary zoom is gone
      from the display.
- [ ] On a protected page, explain that Chrome blocks zoom changes there.
      For conflicting controls, use neutral wording such as “This tab has
      conflicting zoom settings.” Chrome does not identify their owner.
- [ ] From either skipped page, selecting a preset still updates eligible
      tabs. The skipped page remains unchanged and the popup accurately
      reflects the selection and reason for skipping.
- [ ] Reselecting Monitor clears the temporary difference on a managed tab.
      Choosing Off clears the active preset indication and any stale
      temporary zoom message.
- [ ] Add automated popup checks for matching, temporary, protected,
      conflicting, and Off states. Verify the popup in Chrome using a
      manually zoomed tab and a protected page, and record the results.
