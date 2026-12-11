import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

// Categories are RECORDS, not SELECT options: each workspace manages its own categories.
export default defineObject({
  universalIdentifier: IDS.CATEGORY_OBJECT,
  nameSingular: 'supportCategory',
  namePlural: 'supportCategories',
  labelSingular: 'Category',
  labelPlural: 'Categories',
  description: 'Editable categories for FAQs and cases in this workspace.',
  icon: 'IconCategory',
  fields: [
    { universalIdentifier: IDS.CATEGORY_CODE, name: 'code', label: 'Code', type: FieldType.TEXT, icon: 'IconHash', description: 'Stable internal code such as FACTURACION.' },
    { universalIdentifier: IDS.CATEGORY_ENABLED, name: 'enabled', label: 'Active', type: FieldType.BOOLEAN, icon: 'IconCircleCheck', description: 'Use only active categories for new cases.' },
    { universalIdentifier: IDS.CATEGORY_DESCRIPTION, name: 'description', label: 'Description', type: FieldType.TEXT, icon: 'IconNotes' },
  ],
});
