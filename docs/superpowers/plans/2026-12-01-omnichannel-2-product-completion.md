# Omnichannel 2.0 — product completion slice

Base: main after PR #35. The 1.8.0 npm workflow verified latest; the grid merge is not a new npm version. Continue remotely without cloning. Keep Twenty 2.50 and delegated permissions, existing IDs, schema and analytics contracts.

## Scope of this PR

- Chart presentation: a separate bounded chart configuration and pure scale/arc/stack geometry. Optional axis bounds expand the domain, never crop actual values. Multiple palettes, targets, lollipop ranks, hourly heat map, stacked and normalized stacks only for compatible additive metrics. Exact tables and CSV remain. Upgrade existing renderers using declarative SVG and CSS rather than claiming a browser-dependent library works inside Remote DOM. Do not equate this with a completed third-party compatibility spike.
- Direct menu publication: resolve the installed operational layout, check LAYOUTS, match and manage only workspace-owned marked links, reject shared duplicate destinations. Searchable icon catalogue based on icon names already declared by the app. Preserve manual links and arbitrary existing icons on name-only edits. No app-role token or core changes.
- Template portability: preflight against readable destination catalog; explicit object/field remap, no silent field removal, no data reads during preflight. Portable template exports omit filter predicates/ratio values and URL targets by default; text/labels still need review for sensitive values. Imported copies retain layout and do not publish links automatically.
- Admin UX: group navigation by work, retain an open Studio draft when switching internal tabs, improve consistent labels/states and shared visual system. Preserve data logic and permissions.
- Test-first commit on isolated branch. Since GitHub Actions only runs on PR/main, do not open a knowingly incomplete PR; complete implementation before opening. Remote red-green evidence is unavailable until CI executes; do not claim a watched red run. Full automated verification and actual Twenty host QA remain separate gates.

## Remaining release gates

Visual/keyboard/touch/role testing in Twenty 2.50, two-workspace import/permissions, actual pointer geometry, chart performance and library compatibility, full surface-specific visual review, migration/rollback documentation and version bump only after acceptance. No release 2.0.0 merely for passing static checks.
