# Page zoom presets

People switch between named presets to set a common page zoom across websites.

## Language

**Page zoom**:
The scale of a web page in Chrome, expressed as a percentage. At 100%, the page is at its original scale.
_Avoid_: Display scaling, text size

**Preset**:
A saved name and target **Page zoom**, such as “Laptop” at 100%.
_Avoid_: Profile, device

**Active preset**:
The single **Preset** selected for open and future tabs across all regular windows in a Chrome profile.
_Avoid_: Default preset

**Saved site zoom**:
The **Page zoom** Chrome remembers for a website, or Chrome’s default when the site has no saved preference.
_Avoid_: Original zoom

**Temporary zoom**:
A manual change to **Page zoom** for the current document in one tab, including changes of view within that document. It leaves the **Active preset** and **Saved site zoom** unchanged.
_Avoid_: Site exception

**Managed tab**:
A tab where the **Active preset** governs **Page zoom**, even during a **Temporary zoom** change.
_Avoid_: Active tab

**Recoverable tab**:
A fully loaded regular tab with conflicting per-tab zoom that Viewport can take over with confirmation. Another extension may control its zoom.

**Tab recovery**:
Applying the **Active preset** to confirmed **Recoverable tabs** without refreshing their pages. Each successful recovery makes the tab a **Managed tab**.

**Off**:
The state in which there is no **Active preset**. Choosing Off restores **Saved site zoom** in **Managed tabs** and leaves other tabs alone.
_Avoid_: 100% preset
