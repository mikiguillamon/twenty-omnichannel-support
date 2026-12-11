import { defineApplication } from 'twenty-sdk/define';
import { IDS } from './constants/ids.ts';

export default defineApplication({
  universalIdentifier: IDS.APPLICATION,
  displayName: 'Omnichannel Support',
  description: 'Customer support cases, conversations, FAQs and channel management inside Twenty CRM.',
  defaultRoleUniversalIdentifier: IDS.ROLE,
  applicationVariables: {
    OMNICHANNEL_WORKSPACE_APPEARANCE: {
      universalIdentifier: IDS.WORKSPACE_APPEARANCE_VAR,
      label: 'Omnichannel workspace appearance',
      description: 'Default accent color and chart palette for this workspace.',
      value: '',
      isSecret: false,
    },
    OMNICHANNEL_N8N_ORIGIN: {
      universalIdentifier: IDS.N8N_WAIT_ORIGIN_VAR,
      label: 'n8n base URL',
      description: 'Public HTTPS base URL for resuming n8n Wait executions.',
      value: '',
    },
    OMNICHANNEL_N8N_WAIT_SECRET: {
      universalIdentifier: IDS.N8N_WAIT_SECRET_VAR,
      label: 'n8n Wait secret',
      description: 'Optional value of the X-Omnichannel-Webhook-Secret header configured in Wait.',
      isSecret: true,
    },
    OMNICHANNEL_N8N_CREDENTIAL_FINGERPRINT: {
      universalIdentifier: IDS.N8N_CREDENTIAL_FINGERPRINT_VAR,
      label: 'Fingerprint of the n8n Twenty credential',
      description: 'Copy the fingerprint from Connection → Get Credential Fingerprint in the Omnichannel node to authorize suggested replies and messages by ID.',
      value: '',
    },
    OMNICHANNEL_N8N_PROPOSAL_SECRET: {
      universalIdentifier: IDS.N8N_PROPOSAL_SECRET_VAR,
      label: 'n8n integration key',
      description: 'Secret for the X-Omnichannel-Proposal-Key header used to submit suggested replies or append messages by conversation ID.',
      isSecret: true,
    },
  },
  author: 'Just For Fun 360, S.L.',
  category: 'Communication',
  logo: 'public/logo.png',
  websiteUrl: 'https://github.com/mikiguillamon/twenty-omnichannel-support',
  issueReportUrl: 'https://github.com/mikiguillamon/twenty-omnichannel-support/issues',
});
