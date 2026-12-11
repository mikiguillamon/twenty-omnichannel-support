import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

// Dashboard definitions are ordinary workspace records. This keeps the
// operational read permission independent of administrative supportSettings.
export default defineObject({
  universalIdentifier: IDS.DASHBOARD_OBJECT,
  nameSingular: 'supportDashboard',
  namePlural: 'supportDashboards',
  labelSingular: 'Support dashboard',
  labelPlural: 'Support dashboards',
  description: 'Omnichannel dashboard definitions per workspace.',
  icon: 'IconLayoutDashboard',
  fields: [
    {
      universalIdentifier: IDS.DASHBOARD_KEY,
      name: 'dashboardKey',
      label: 'Dashboard ID',
      type: FieldType.TEXT,
      icon: 'IconKey',
      description: 'Stable key omnichannel.dashboard.v2.<id> used for idempotent migrations.',
    },
    {
      universalIdentifier: IDS.DASHBOARD_DATA,
      name: 'configJson',
      label: 'JSON configuration',
      type: FieldType.TEXT,
      icon: 'IconCode',
      description: 'Validated configuration for the dashboard and its widgets. It contains no secrets.',
    },
    {
      universalIdentifier: IDS.DASHBOARD_ENABLED,
      name: 'enabled',
      label: 'Active',
      type: FieldType.BOOLEAN,
      icon: 'IconToggleRight',
    },
  ],
});
