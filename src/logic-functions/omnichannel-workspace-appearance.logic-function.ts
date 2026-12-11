import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';
import { IDS } from '../constants/ids.ts';
import { parseWorkspaceAppearance, WORKSPACE_APPEARANCE_ROUTE, WORKSPACE_APPEARANCE_VARIABLE } from '../lib/workspace-appearance.ts';

export default defineLogicFunction({
  universalIdentifier: IDS.WORKSPACE_APPEARANCE_LOGIC_FUNCTION,
  name: 'omnichannel-workspace-appearance',
  timeoutSeconds: 5,
  handler: async () => new Response({
    theme: parseWorkspaceAppearance(process.env[WORKSPACE_APPEARANCE_VARIABLE]) ?? null,
  }, { status: 200, headers: { 'cache-control': 'no-store' } }),
  httpRouteTriggerSettings: { path: WORKSPACE_APPEARANCE_ROUTE, httpMethod: 'GET', isAuthRequired: true },
});
