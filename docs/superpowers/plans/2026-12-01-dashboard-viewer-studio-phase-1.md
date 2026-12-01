# Dashboard Viewer / Studio — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Published dashboard links open only a read-only dashboard, and admins can preview their draft without persisting it.

**Architecture:** Keep the existing analytics and configuration schema, use explicit viewer and studio entry points around the same dashboard rendering logic, and use the delegated REST and metadata APIs. Separate the viewer's dedicated record load from the admin's legacy migration load.

**Tech Stack:** React 19, Twenty SDK/client 2.50.0, TypeScript, node:test.
**Spec:** docs/superpowers/specs/2026-12-01-omnichannel-2.0-product-redesign-design.md

## Global constraints
- No Twenty Core/instance changes; preserve application, layout, widget and dashboard IDs, links and schema 2.
- Read-only means no dashboard mutations, no administrative controls, no legacy Settings read. Twenty ACLs enforce backend permissions; no application token.
- Preview visual only, uses the current session, no persistence, no cross-user impersonation.
- Keep existing data queries, filters, charts and permissions; layout and chart overhaul belong to later phases.
- Isolated remote branch; no release or main merge without verification.

## Review focus
- Duplicate/malformed/missing dashboard IDs must never render another dashboard.
- Navigating between links, including missing links, must resolve selection before querying widget data.
- Preview of a new unsaved dashboard must not load stored definitions or legacy settings and must not mutate the draft.
- Failed admin permission check and restricted write permissions must fail closed; actual backend denial must be tested separately in a real workspace.
- Catalog failure must not trigger broad reads based on the built-in catalog in viewer/preview.

### Task 1 — Explicit link resolution
Files: src/lib/dashboard-links.ts, tests/dashboard-viewer.test.mjs, src/ui/dashboard-page.tsx.
Interfaces: readDashboardRequest(search): {kind:'list'} | {kind:'dashboard',id:string} | {kind:'invalid'}; resolveDashboardSelection(ids, request, active): string | null.
- [ ] Add failing tests for missing, invalid, duplicate, valid direct ID, list fallback and changed direct IDs.
- [ ] Run node --test tests/dashboard-viewer.test.mjs (red).
- [ ] Implement pure selection; derive selection synchronously in viewer; never render or fetch a different dashboard for invalid/missing link.
- [ ] Verify focused tests and existing dashboard link tests.

### Task 2 — Reader and Studio data boundaries
Files: src/lib/dashboard-store.ts, src/ui/dashboard-page.tsx, src/front-components/support-overview.tsx, src/front-components/admin-center.tsx, tests/dashboard-migration.test.mjs.
- [ ] Add regression test ensuring viewer load with includeLegacy:false makes only supportDashboards requests; preserve migration default behavior.
- [ ] Introduce explicit viewer/studio modes, default to viewer; hide admin toolbar/handlers, guard write callbacks and avoid querying Settings in reader mode.
- [ ] Studio entry is only mounted from the admin gate, and checks effective management permissions; preserve delegated REST authorization.
- [ ] Disable fallback built-in dataset reads when readable catalog is unavailable in viewer. Show recoverable error. Verify tests and SDK typecheck.

### Task 3 — Preview and UX
Files: src/ui/dashboard-page.tsx, docs/DASHBOARD.md, tests/dashboard-viewer.test.mjs.
- [ ] Add preview from studio using the same read-only rendering mode and draft snapshot; independent exploration and period state, no persistence, label current session. Preserve unsaved draft on exit.
- [ ] For direct links show only requested dashboard and reader actions; for generic page show available dashboards with a reader-only picker. Missing link and empty/error/loading states distinct.
- [ ] Update user instructions and explicit role requirements. Add integration checks for entry points and no reader writes; validate real Member/Admin sessions and backend permission denials in a test workspace.
- [ ] Run full CI commands in .github/workflows/ci.yml, inspect result and review diff. No release without actual host verification.

Execution note: repository network access from local sandbox is unavailable (DNS lookup for github.com fails). Use the authorized remote GitHub branch/CI and local dependency-free tests where possible. Record any unexecuted tests and visual/ACL validation explicitly.