import { defineFrontComponent } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';
import { DashboardViewer } from '../ui/dashboard-reader.tsx';

export default defineFrontComponent({
  universalIdentifier:IDS.FRONT_SUPPORT_OVERVIEW,
  name:'support-overview',
  description:'View Omnichannel dashboards with your Twenty permissions.',
  component:DashboardViewer,
});
