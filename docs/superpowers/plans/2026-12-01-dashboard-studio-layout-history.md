# Dashboard Studio — Phase 2A: layout and reversible editing

Base: verified 1.8.0 release commit. Remote-only development, no local repository clone. Scope: deterministic 12-column coordinates, collision handling, persistent layout, keyboard positioning, gesture preview/cancel, undo/redo, and inspector/widget insertion UX.

- Tests first: legacy rows and immutable inputs, collision/bounds, new widgets, schema 2/3 round-trip, undo/redo branching, Studio integration.
- Keep the existing five supported widths (3/4/6/8/12) and heights 2–12 for compatibility. Store optional position on each widget rather than a separate keyed map, avoiding remapping on duplication. Explicit layouts export schema 3; old non-positional exports stay schema 2. Existing record keys/IDs remain.
- Resolve collisions with the moved item taking priority and subsequent items displaced down, bounded to 432 rows. Preserve explicit non-colliding positions. Use deterministic row placement for legacy dashboards.
- Keep temporary pointer previews separate from committed draft state. Commit once on release, cancel without a history entry. Measure the actual grid if the host supports synchronous geometry; otherwise use card-target drag and exact inspector/keyboard controls. No guessed horizontal pixel divisor. No external drag dependency before a real SDK spike.
- Reuse the read-only viewer's layout and responsive reflow. Preserve the existing query engine and permissions. Do not fetch data on position-only changes.
- Verification: GitHub Actions on PR, plus real Twenty 2.50 Admin/Member host verification before claiming polished gestures. No publishing or merging in this branch.
