# Viewport — Chrome Web Store assets

Last updated: 2026-12-19

## Graphics & Assets

Use [the 128 × 128 icon](extension/icons/128.png) for the listing. Refresh any
screenshots that show the pinned toolbar icon or a selected preset.
The [source artwork](assets/viewport.svg) and [extension icons](extension/icons/)
use the same teal zoom design. Capture the popup after Chrome’s own zoom
controls disappear so they don’t obscure the active preset.

## Recovery and privacy

With a preset active, **Recover tabs…** shows how many tabs can be recovered
without refreshing pages. Confirming may override another extension’s zoom.
Choosing Off restores saved site zoom in recovered tabs.

The `storage` permission lets Viewport remember presets and the selection
locally and track managed tabs during the session. Recovery requires no
additional permissions. Viewport does not read page contents or URLs or
send browsing data to a server.

## Version History

- 0.1.0 (2026-12-19): Added the teal zoom icon to the toolbar and extension list.
  Recover tabs lets you reapply a preset across windows after an update without
  refreshing pages. Review the count before confirming, since recovery can
  override another extension’s zoom.
