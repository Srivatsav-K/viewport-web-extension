# Issue tracker: Local Markdown

Use one directory per feature: `.scratch/<feature-slug>/`.

- Publish specs as `spec.md` and each ticket as `issues/NN-<slug>.md`, starting at `01`. Create directories as needed.
- Fetch tickets by path or by number within the feature.
- Put `Status:` near the top using `triage-labels.md`. Append discussion under `## Comments`.

## Wayfinding

For `/wayfinder`, use `.scratch/<effort>/map.md` with `## Notes`, `## Decisions so far`, and `## Fog`.

- Store each question in a numbered ticket under `issues/`. Set `Type:` to `research`, `prototype`, `grilling`, or `task`.
- For these tickets, use `Status: open`, `Status: claimed`, or `Status: resolved`.
- List dependencies as `Blocked by: 01, 02`. All listed tickets must be resolved before work starts.
- Pick the lowest-numbered open, unblocked ticket. Save `Status: claimed` before starting.
- Append the answer under `## Answer`, set `Status: resolved`, and add a summary and link under `## Decisions so far` in `map.md`.
