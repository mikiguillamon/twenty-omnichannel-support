import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

// A workspace-configurable catalog, like supportCategories. Not a fixed SELECT.
export default defineObject({
  universalIdentifier: IDS.TYPE_OBJECT,
  nameSingular: 'supportType',
  namePlural: 'supportTypes',
  labelSingular: 'Conversation type',
  labelPlural: 'Conversation types',
  description: 'Conversation types that can be configured per workspace, independently of categories.',
  icon: 'IconAdjustments',
  fields: [
    { universalIdentifier: IDS.TYPE_CODE, name: 'code', label: 'Code', type: FieldType.TEXT, icon: 'IconHash',
      description: 'Stable integration code such as CONSULTA, RECLAMACION, or RESERVA.' },
    { universalIdentifier: IDS.TYPE_ENABLED, name: 'enabled', label: 'Active', type: FieldType.BOOLEAN, icon: 'IconCircleCheck',
      description: 'Only active types can be assigned through the ingestion API.' },
    { universalIdentifier: IDS.TYPE_DESCRIPTION, name: 'description', label: 'Description', type: FieldType.TEXT, icon: 'IconNotes' },
  ],
});
