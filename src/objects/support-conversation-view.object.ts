import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

export default defineObject({
  universalIdentifier: IDS.CONVERSATION_VIEW_OBJECT,
  nameSingular: 'supportConversationView',
  namePlural: 'supportConversationViews',
  labelSingular: 'Conversation view',
  labelPlural: 'Conversation views',
  description: 'Saved filters and sort order for the Omnichannel inbox.',
  icon: 'IconFilter',
  labelIdentifierFieldMetadataUniversalIdentifier: IDS.CONVERSATION_VIEW_NAME,
  fields: [
    {
      universalIdentifier: IDS.CONVERSATION_VIEW_NAME,
      name: 'viewName',
      label: 'View name',
      type: FieldType.TEXT,
      icon: 'IconTag',
    },
    {
      universalIdentifier: IDS.CONVERSATION_VIEW_CONFIG,
      name: 'configJson',
      label: 'View configuration',
      type: FieldType.TEXT,
      icon: 'IconFilter',
    },
  ],
});
