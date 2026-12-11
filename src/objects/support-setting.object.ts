import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

// Non-secret settings per workspace. Tokens and API credentials belong in secure integrations.
export default defineObject({
  universalIdentifier: IDS.SETTING_OBJECT,
  nameSingular: 'supportSetting', namePlural: 'supportSettings',
  labelSingular: 'Support setting', labelPlural: 'Support settings',
  description: 'Settings without secrets that can be edited in Twenty for each workspace and read by n8n.',
  icon: 'IconSettings',
  fields: [
    { universalIdentifier: IDS.SETTING_KEY, name: 'key', label: 'Key', type: FieldType.TEXT, icon: 'IconKey', description: 'Stable, unique key such as email.auto_reply_enabled.' },
    { universalIdentifier: IDS.SETTING_VALUE_TYPE, name: 'valueType', label: 'Type', type: FieldType.SELECT, icon: 'IconAdjustments', options: [
      { value: 'TEXT', label: 'Text', position: 0, color: 'gray' },
      { value: 'NUMBER', label: 'Number', position: 1, color: 'blue' },
      { value: 'BOOLEAN', label: 'Yes/No', position: 2, color: 'green' },
    ], defaultValue: "'TEXT'" },
    { universalIdentifier: IDS.SETTING_VALUE_TEXT, name: 'valueText', label: 'Text value', type: FieldType.TEXT, icon: 'IconTextSize' },
    { universalIdentifier: IDS.SETTING_VALUE_NUMBER, name: 'valueNumber', label: 'Numeric value', type: FieldType.NUMBER, icon: 'Icon123' },
    { universalIdentifier: IDS.SETTING_VALUE_BOOLEAN, name: 'valueBoolean', label: 'Yes/no value', type: FieldType.BOOLEAN, icon: 'IconToggleRight' },
    { universalIdentifier: IDS.SETTING_ENABLED, name: 'enabled', label: 'Active', type: FieldType.BOOLEAN, icon: 'IconCircleCheck' },
    { universalIdentifier: IDS.SETTING_DESCRIPTION, name: 'description', label: 'Description', type: FieldType.TEXT, icon: 'IconNotes' },
  ],
});
