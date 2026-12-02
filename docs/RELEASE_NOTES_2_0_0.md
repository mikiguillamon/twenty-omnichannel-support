# Omnichannel Support 2.0.0

## Dashboard Studio

Create dashboards for each workspace, arrange widgets on a persistent 12-column grid, and undo or redo edits. The inspector brings data, appearance and position together. Existing dashboards retain their IDs and data sources.

The client viewer is separate from the editor. Published links open a read-only dashboard, and administrators can preview saved dashboards and drafts without persisting changes. Preview uses the current administrator's permissions; it does not impersonate a client.

Charts include configurable palettes, targets, non-cropping axis limits, lollipop ranks, SVG donuts, hourly heatmaps, KPI progress and stacked bars for compatible additive metrics. Exact data tables, temporary exploration and CSV remain available. No external chart runtime is required.

Publish a saved dashboard directly to the shared Twenty menu, choose one of 23 native icon identifiers, and edit or remove managed links without deleting the dashboard. Import portable templates by reviewing objects and fields in the destination workspace.

Studio can restore indented JSON backups whose compact configuration fits the storage limit. During import, field assignments follow the original field through renames and swaps. Percentage widgets flag missing destination options and let you select their local equivalent.

## Operational improvements

The administration groups navigation by work area and preserves a Studio draft when switching internal sections. FAQ category filters and compact reading, removable inbox filters, channel search, per-channel activation confirmation and unsaved-change indicators simplify daily work. The native Twenty permissions and n8n integration contracts are unchanged.

## Upgrade from 1.8.0

The package targets Twenty 2.50.x. Update the existing app; do not uninstall it. Back up dashboard configurations and workspace data before upgrading. No new Twenty object schema or n8n node upgrade is introduced by this release.

Legacy dashboard definitions in support settings still require the existing Studio migration before the client viewer can open them. Export formats 2 and 3 can be imported. Older versions do not preserve the new coordinates; keep a copy of the complete JSON before any rollback.

Client roles need read access to dashboard definitions and the business objects and fields used by the widgets, without dashboard write or application administration permissions. Menu publication requires LAYOUTS. Publishing a menu entry does not grant data access and is not an individual-dashboard ACL.

## Verification and limitations

The release candidate passed 303 automated tests, TypeScript, schema validation, the Twenty SDK build and license packaging. [Release PR checks](https://github.com/mikiguillamon/twenty-omnichannel-support/pull/38/checks)

On local Twenty 2.50.0 hosts, the upgrade from 1.8.0 preserved the installed application's identifiers and a saved dashboard. A Member opened a published dashboard from the shared menu and saw the same company count as the administrator. The template checks also validated a field mapping between two workspaces with different schemas. Chrome supported dragging onto another card, keyboard positioning, undo and redo. Resizing on that host required the Position inspector. Field-level role restrictions, touch and assistive technology still need acceptance testing.

Use the [2.0 acceptance checklist](QA_2_0_0.md) before rolling out to customer workspaces. Check the installed version after Marketplace synchronization.
