# Omnichannel Support 1.8.0

Published dashboard links now open a read-only viewer, separate from Dashboard Studio. Administrators can preview saved dashboards and unsaved drafts with the same viewer without persisting changes. Studio checks the current user's effective Twenty permissions; the viewer uses delegated data access without reading administrative settings. Invalid or unavailable dashboard links no longer fall back to another dashboard.

Existing dashboard IDs, configurations, and menu links are preserved. Legacy dashboards still stored in support settings must be migrated through Studio before they can be opened in the viewer. Client preview uses the administrator's current session, not role impersonation. Read-only access to the dashboard definitions and the relevant business objects must be configured in Twenty for each client role.

This release contains the first phase of the 2.0 redesign, not the new grid or chart renderer. Automated checks passed for the merged implementation; real-workspace visual and role-based smoke testing remains outstanding. No Twenty core changes or n8n node upgrade are required.
