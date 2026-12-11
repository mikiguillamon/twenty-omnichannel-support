import { defineFrontComponent } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';
import { ChannelPolicies } from '../ui/channel-policies-page.tsx';

export default defineFrontComponent({
  universalIdentifier: IDS.FRONT_CHANNEL_POLICIES,
  name: 'channel-policies',
  description: 'Edit grouping, reopening, and classification rules for each channel.',
  component: ChannelPolicies,
});
