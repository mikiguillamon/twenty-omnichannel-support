import { defineFrontComponent } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';
import { DashboardViewer } from '../ui/dashboard-page.tsx';

export default defineFrontComponent({
  universalIdentifier:IDS.FRONT_SUPPORT_OVERVIEW,
  name:'support-overview',
  description:'Consulta de dashboards Omnichannel con los permisos del usuario de Twenty.',
  component:DashboardViewer,
});
