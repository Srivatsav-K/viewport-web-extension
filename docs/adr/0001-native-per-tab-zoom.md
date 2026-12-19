# Use Chrome’s native automatic per-tab zoom

Viewport uses [automatic per-tab zoom](https://developer.chrome.com/docs/extensions/reference/api/tabs#type-ZoomSettingsScope)
so Chrome’s zoom controls keep working and two tabs on the same site can have
different temporary zoom. Per-origin changes could overwrite saved site zoom;
scaling page content would require page access and change how zoom works.

## Consequences

- Chrome resets per-tab scope on a new document. Reapply the active preset
  on load, preserving temporary zoom during in-page navigation.
- Before returning a managed tab to per-origin scope, reset its zoom to
  Chrome’s default while isolated. Otherwise Chrome can save the temporary
  value as a site preference. Scope checks and writes are separate calls,
  so navigation can still race with them.
- Chrome may show its native zoom bubble with Viewport’s icon. Chromium
  [attributes the change to the extension](https://github.com/chromium/chromium/blob/main/chrome/browser/ui/views/location_bar/zoom_bubble_view.cc)
  and [restricts bubble suppression](https://github.com/chromium/chromium/blob/main/extensions/common/api/_behavior_features.json)
  to an allowlist. Viewport accepts this browser UI.
