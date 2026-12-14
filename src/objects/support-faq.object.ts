import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

export default defineObject({
  universalIdentifier: IDS.FAQ_OBJECT,
  nameSingular: 'supportFaq',
  namePlural: 'supportFaqs',
  labelSingular: 'FAQ',
  labelPlural: 'FAQs',
  description: 'Knowledge base that n8n bots can read.',
  icon: 'IconBook',
  fields: [
    { universalIdentifier: IDS.FAQ_ADDITIONAL_CATEGORIES, name: 'additionalCategoryIds', label: 'Additional category IDs', type: FieldType.ARRAY, icon: 'IconCategory', description: 'Secondary categories managed in Omnichannel.' },
    { universalIdentifier: IDS.FAQ_QUESTION, name: "question", label: 'Question', type: FieldType.TEXT, icon: "IconHelp", description: 'Text of the main question' },
    { universalIdentifier: IDS.FAQ_ANSWER, name: "answer", label: 'Reply', type: FieldType.TEXT, icon: "IconMessage2", description: 'Approved reply available to n8n' },
    { universalIdentifier: IDS.FAQ_VARIANTS, name: "variants", label: 'Question variants', type: FieldType.TEXT, icon: "IconList", description: 'Variants or synonyms, one per line' },
    { universalIdentifier: IDS.FAQ_LANGUAGE, name: "language", label: 'Language', type: FieldType.SELECT, icon: "IconLanguage", options: [{ value: "ES", label: "Español", position: 0, color: "gray" }, { value: "CA", label: "Català", position: 1, color: "blue" }, { value: "EN", label: "English", position: 2, color: "green" }], defaultValue: "'ES'" },
    { universalIdentifier: IDS.FAQ_STATUS, name: "status", label: 'Status', type: FieldType.SELECT, icon: "IconStatusChange", options: [{ value: "DRAFT", label: 'Draft', position: 0, color: "gray" }, { value: "PUBLISHED", label: 'Published', position: 1, color: "green" }, { value: "ARCHIVED", label: 'Archived', position: 2, color: "gray" }, { value: "UNANSWERED", label: 'Unanswered', position: 3, color: "orange" }], defaultValue: "'DRAFT'" },
    { universalIdentifier: IDS.FAQ_TAGS, name: "tags", label: 'Tags', type: FieldType.MULTI_SELECT, icon: "IconTags", options: [{ value: "URGENTE", label: 'Urgent', position: 0, color: "gray" }, { value: "INTERNA", label: 'Internal', position: 1, color: "blue" }, { value: "FRECUENTE", label: 'Frequent', position: 2, color: "green" }, { value: "REVISAR", label: 'Needs review', position: 3, color: "orange" }] },
    { universalIdentifier: IDS.FAQ_SCOPES, name: 'scopeTags', label: 'Scope', type: FieldType.ARRAY, icon: 'IconTags', description: 'Scope tags for bots, such as GENERAL, VERANO, or others defined in the workspace. Leave blank to keep this item from being published to bots.' },
    { universalIdentifier: IDS.FAQ_SOURCEURL, name: "sourceUrl", label: 'Reference URL', type: FieldType.TEXT, icon: "IconLink" },
    { universalIdentifier: IDS.FAQ_UPDATEDBYREFERENCE, name: "updatedByReference", label: 'Reviewed by', type: FieldType.TEXT, icon: "IconUser" },
    { universalIdentifier: IDS.FAQ_ASKED_COUNT, name: 'preguntado', label: 'Times asked', type: FieldType.NUMBER, icon: 'IconHash' },
    { universalIdentifier: IDS.FAQ_LAST_ASKED_AT, name: 'ultima', label: 'Last asked', type: FieldType.DATE_TIME, icon: 'IconClock' },
    { universalIdentifier: IDS.FAQ_REVISION, name: 'revision', label: 'Review', type: FieldType.NUMBER, icon: 'IconVersions' },
    { universalIdentifier: IDS.FAQ_PUBLISHED_AT, name: 'publishedAt', label: 'Published on', type: FieldType.DATE_TIME, icon: 'IconCalendarCheck' },
    { universalIdentifier: IDS.FAQ_SYNCED_AT, name: 'lastSyncedAt', label: 'Last sync', type: FieldType.DATE_TIME, icon: 'IconRefresh' },
    { universalIdentifier:IDS.FAQ_CUSTOM_TAGS, name:'customTags', label:'Custom tags', type:FieldType.ARRAY, icon:'IconTags', description:'Customer-specific text tags.' },
  ],
});
