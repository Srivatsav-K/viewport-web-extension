# Implement Viewport with OpenCode

Use **one fresh chat per ticket** in the same checkout. Start with 01. It
proves that Off can restore saved site zoom safely. Once it passes, 02–04
can run in any order. Working through them sequentially avoids competing
edits to the popup and shared browser state. Run 05 after 02 and 04.

For an existing checkout with the tickets implemented, start with the
[developer checks](README.md#developer-checks-optional) and [browser checks](#browser-checks).

## Start here

1. Open the repository root in OpenCode. Check `git status --short --branch`.
   Start from a clean `main`. Keep unrelated work separate.
2. Create the implementation branch once: `git switch -c feat/page-zoom-presets`.
   Stay on that branch across chats. `@implement` commits to the current branch.
3. Run `opencode mcp list` in the terminal or open `/mcps` in OpenCode to
   check Playwright. The [OpenCode skill syntax](https://opencode.ai/docs/skills/#loading)
   is `@skill-id` in a prompt. The Chrome skills live in this repo. The
   implementation, TDD, and review skills come from your local installation.
4. Paste this into the first chat:

```text
@implement .scratch/page-zoom-presets/issues/01-switch-and-restore.md

Work only on this ticket. Read its linked spec and follow "Per-ticket
checks" in WORKFLOW.md. Check blockers and record the starting commit
for review. Use the Chrome extension skills and TDD. Propose the public
behaviors to test and get my confirmation before writing tests.
Commit the implementation and review fixes locally. Do not push.
```

For each new chat, reuse that prompt with the first line replaced by the
next ticket's line. A fresh chat gets its own context budget. The ticket,
spec, test results, and commits carry the work forward.

| Ticket | First line of the prompt | What to verify |
| --- | --- | --- |
| [02](.scratch/page-zoom-presets/issues/02-zoom-while-browsing.md) | `@implement .scratch/page-zoom-presets/issues/02-zoom-while-browsing.md` | A manual change survives an in-page jump. A reload restores the active preset. |
| [03](.scratch/page-zoom-presets/issues/03-manage-presets.md) | `@implement .scratch/page-zoom-presets/issues/03-manage-presets.md` | Renaming preserves temporary zoom. Changing the active percentage reapplies it. |
| [04](.scratch/page-zoom-presets/issues/04-current-tab-zoom.md) | `@implement .scratch/page-zoom-presets/issues/04-current-tab-zoom.md` | The popup explains temporary zoom and skipped tabs while switching still works. |
| [05](.scratch/page-zoom-presets/issues/05-tab-recovery.md) | `@implement .scratch/page-zoom-presets/issues/05-tab-recovery.md` | Confirmed recovery preserves documents and saved site zoom after an extension reload. |

## Per-ticket checks

- **Before coding:** Read the [spec](.scratch/page-zoom-presets/spec.md) and
  [glossary](GLOSSARY.md). Read the [native zoom](docs/adr/0001-native-per-tab-zoom.md)
  and [recovery](docs/adr/0002-confirm-tab-recovery.md) decisions.
  Use `@chrome-extension` and `@chrome-extensions`
  for Manifest V3, permissions, and popup guidance. For native zoom and
  restoration, read the [Chrome notes](.scratch/page-zoom-presets/spec.md#chrome-implementation-notes-to-verify).
  Keep the scope local; no store submission. For 01, document repeatable
  build, load, and test commands for the next chat.
- **Testing:** `@implement` calls `@tdd`. Agree on the public behaviors
  covered by each test, then work one failing test at a time. A useful
  confirmation when the proposal fits is:

  ```text
  I approve testing through popup interactions and observable browser
  behavior: actual tab zoom, saved site zoom, and state after reopening.
  Cover the cases relevant to this ticket. Ask before adding a new test
  boundary. Keep browser checks in disposable profiles.
  ```

- **Browser evidence:** Follow the [browser checks](#browser-checks) below.
  Run the relevant tests, configured type checks, and full suite. Check off
  only verified criteria. Append commands, browser versions, results, and
  unresolved failures under `## Comments` in the ticket.
- **Review and commit:** `@implement` commits and calls `@code-review` against
  the starting commit. Give the review the ticket and spec. Fix findings,
  rerun affected checks, and commit the fixes and ticket updates. Report
  the commit IDs, remaining gaps, and working tree status.
- **Move on** once all criteria pass and review findings are resolved.
  `Status: ready-for-agent` describes triage. For this workflow, completed
  checkboxes and recorded evidence on the branch show completion. If 01
  still has unverified restoration behavior, keep 02–05 blocked.

## Browser checks

Follow the [spec's browser setup](.scratch/page-zoom-presets/spec.md#browser-testing).
An MCP connection alone doesn't prove Viewport is loaded. Check that the
extension's service worker is available. If MCP lacks the extension, use
the project’s Playwright tests with bundled Chromium.

For a Google Chrome check, create a disposable profile, open
`chrome://extensions`, enable Developer mode, choose **Load unpacked**, and
select the directory containing `manifest.json` documented by 01.
For 01, run [scenario 2](.scratch/page-zoom-presets/spec.md#acceptance-scenarios)
and repeat Off during navigation. Check both sites for unintended saved zoom.
Use the real toolbar popup for current-tab checks. Opening its HTML as a
tab can change which tab is active. Record Chrome and Chromium results
separately and flag any check that could not run.

For 05, run scenario 7 using **Reload** on the extension card. Restarting
the worker or refreshing a website exercises different behavior. For a
visual check, pin Viewport, switch from Monitor to Laptop and look for the
teal toolbar icon. Chrome may briefly display its own zoom bubble. Its
visibility and timing are outside the automated popup checks.

If a check fails intermittently, continue in that ticket's chat:

```text
@diagnosing-bugs Reproduce this failed acceptance check in an isolated
profile. Find a repeatable failing command, fix the cause, add a regression
test where it catches the symptom, and rerun the original scenario.
```

## Final verification

After all five tickets pass, use a fresh chat on the implementation branch.
Include a custom preset in the restart test: this checks that preset editing
and automatic application work together.

```text
@code-review Review the whole branch against main using
.scratch/page-zoom-presets/spec.md and its five tickets. Run the full suite
and verify all seven acceptance scenarios on the combined build. Also create
and select Reading at 115%, navigate, restart with session restore enabled,
and verify Reading stays selected and both restored and new tabs use 115%.
Report standards and spec findings separately, with test evidence, skipped
checks, and reproduction steps. Leave the branch unmerged and unpublished.
```

Resolve outstanding findings and repeat the affected checks before merging.

## Alternative: delegate the five tickets

Choose this path to have one agent manage separate branches and worktrees
for the entire build. Start from a clean `main` with the planning docs
committed. Use separate browser profiles for concurrent runs. The orchestrator
performs the review on the combined branch.

```text
@implement-spec .scratch/page-zoom-presets/spec.md
Use the five tickets in .scratch/page-zoom-presets/issues/.
Agree the TDD test boundaries with me before delegating. Require 01's
restoration checks to pass before starting 02–04. Run 05 after 02 and 04.
Give each implementer an isolated worktree and disposable browser profile.
Follow WORKFLOW.md for
browser evidence and ticket completion. Run the Final verification checks
from WORKFLOW.md on the integration branch, including the custom preset
restart test. Review against main and report the branch and unresolved
checks. Do not push, publish, or merge into main.
```
