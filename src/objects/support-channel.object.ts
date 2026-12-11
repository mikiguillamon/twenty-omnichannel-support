import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

export default defineObject({
  universalIdentifier: IDS.CHANNEL_OBJECT,
  nameSingular: 'supportChannel', namePlural: 'supportChannels',
  labelSingular: 'Channel', labelPlural: 'Channels',
  description: 'Support channel instance (mailbox, WhatsApp number, or another channel). Operational data is updated through the API.',
  icon: 'IconPlug',
  fields: [
    { universalIdentifier: IDS.CHANNEL_CODE, name: 'code', label: 'Code', type: FieldType.TEXT, icon: 'IconHash', description: 'Stable, unique identifier such as email-informacion.' },
    { universalIdentifier: IDS.CHANNEL_TYPE, name: 'channelType', label: 'Type', type: FieldType.SELECT, icon: 'IconMessages', options: [
      {value:'EMAIL',label:'Email',position:0,color:'blue'},
      {value:'WHATSAPP',label:'WhatsApp',position:1,color:'green'},
      {value:'INSTAGRAM',label:'Instagram',position:2,color:'purple'},
      {value:'TELEGRAM',label:'Telegram',position:3,color:'blue'},
      {value:'PHONE',label:'Trucades',position:4,color:'green'},
    ]},
    { universalIdentifier: IDS.CHANNEL_PROVIDER, name: 'provider', label: 'Provider', type: FieldType.TEXT, icon: 'IconPlug' },
    { universalIdentifier: IDS.CHANNEL_EXTERNALID, name: 'externalIdentifier', label: 'External ID', type: FieldType.TEXT, icon: 'IconAt' },
    { universalIdentifier: IDS.CHANNEL_STATUS, name: 'status', label: 'Operational status', type: FieldType.SELECT, icon: 'IconCircleCheck', defaultValue:"'DISABLED'", options: [
      {value:'ACTIVE',label:'Active',position:0,color:'green'},
      {value:'PAUSED',label:'Paused',position:1,color:'orange'},
      {value:'DISABLED',label:'Disabled',position:2,color:'gray'},
    ]},
    { universalIdentifier: IDS.CHANNEL_HEALTH, name: 'health', label: 'Technical health', type: FieldType.SELECT, icon: 'IconHeartbeat', defaultValue:"'UNKNOWN'", options: [
      {value:'UNKNOWN',label:'No information',position:0,color:'gray'},
      {value:'HEALTHY',label:'Healthy',position:1,color:'green'},
      {value:'WARNING',label:'Warning',position:2,color:'orange'},
      {value:'CRITICAL',label:'Critical',position:3,color:'red'},
    ]},
    { universalIdentifier: IDS.CHANNEL_LASTEVENTAT, name: 'lastEventAt', label: 'Last event received', type: FieldType.DATE_TIME, icon: 'IconCalendarTime' },
    { universalIdentifier: IDS.CHANNEL_LASTHEARTBEATAT, name: 'lastHeartbeatAt', label: 'Last check', type: FieldType.DATE_TIME, icon: 'IconHeartbeat' },
    { universalIdentifier: IDS.CHANNEL_LASTERRORAT, name: 'lastErrorAt', label: 'Last error', type: FieldType.DATE_TIME, icon: 'IconCalendarTime' },
    { universalIdentifier: IDS.CHANNEL_ERROR_SUMMARY, name: 'errorSummary', label: 'Error summary (no secrets)', type: FieldType.TEXT, icon: 'IconAlertTriangle' },
    { universalIdentifier: IDS.CHANNEL_STALEAFTER, name: 'staleAfterMinutes', label: 'Inactivity threshold in minutes', type: FieldType.NUMBER, icon: 'IconClock' },
    { universalIdentifier: IDS.CHANNEL_GROUPING_MODE, name: 'groupingMode', label: 'Case grouping', type: FieldType.SELECT, icon: 'IconMessages', description: 'THREAD groups by provider thread, MESSAGE by incoming message, and SESSION by inactivity. HYBRID considers topic and activity, and MANUAL requires review.', options: [
      {value:'THREAD',label:'By thread',position:0,color:'blue'},
      {value:'MESSAGE',label:'By inbound message',position:1,color:'gray'},
      {value:'HYBRID',label:'Smart',position:2,color:'green'},
      {value:'SESSION',label:'By inactivity',position:3,color:'orange'},
      {value:'MANUAL',label:'Manual review',position:4,color:'gray'},
    ] },
    { universalIdentifier: IDS.CHANNEL_CONTINUATION_HOURS, name: 'continuationHours', label: 'Continuity (hours)', type: FieldType.NUMBER, icon: 'IconClock', description: 'Recent activity threshold for chats. This alone does not determine whether the topic is the same.' },
    { universalIdentifier: IDS.CHANNEL_REOPEN_HOURS, name: 'reopenHours', label: 'Reopening window (hours)', type: FieldType.NUMBER, icon: 'IconRefresh', description: 'Time window for reopening a resolved case if the new message is about the same issue.' },
    { universalIdentifier: IDS.CHANNEL_SEMANTIC_CLASSIFICATION, name: 'semanticClassification', label: 'Semantic classification', type: FieldType.BOOLEAN, icon: 'IconBrain', description: 'Allows n8n to request classification when a case is ambiguous. The app does not call any AI service.' },
    { universalIdentifier: IDS.CHANNEL_MIN_CONFIDENCE, name: 'minClassificationConfidence', label: 'Minimum confidence (0–1)', type: FieldType.NUMBER, icon: 'IconGauge', description: 'Threshold the n8n classifier must apply before automatically linking a message.' },
    { universalIdentifier: IDS.CHANNEL_AMBIGUOUS_ACTION, name: 'ambiguousAction', label: 'When in doubt', type: FieldType.SELECT, icon: 'IconHelp', description: 'REVIEW is the safe mode. n8n should only link a message to another case when there is a basis for doing so.', options: [
      {value:'REVIEW',label:'Request review',position:0,color:'orange'},
      {value:'NEW',label:'Create a new case',position:1,color:'blue'},
    ] },
    { universalIdentifier: IDS.CHANNEL_AUTO_CLOSE_ENABLED, name: 'autoCloseEnabled', label: 'Closure after inactivity', type: FieldType.BOOLEAN, icon: 'IconCircleCheck', description: 'Applies only if an external workflow implements it. The workflow must exclude cases awaiting human support.' },
    { universalIdentifier: IDS.CHANNEL_AUTO_CLOSE_DAYS, name: 'autoCloseDays', label: 'Days of inactivity before closure', type: FieldType.NUMBER, icon: 'IconCalendar', description: 'Used only when autoCloseEnabled is enabled.' },
  ],
});
