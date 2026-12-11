import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

export default defineObject({
  universalIdentifier: IDS.ID_ALIAS_OBJECT,
  nameSingular: 'supportIdentityAlias',
  namePlural: 'supportIdentityAliases',
  labelSingular: 'Identity alias',
  labelPlural: 'Identity alias',
  description: 'Equivalent identifiers observed for an external identity within a specific provider and account.',
  icon: 'IconLink',
  fields: [
    { universalIdentifier: IDS.ID_ALIAS_EXTERNALKEY, name: 'externalKey', label: 'Unique alias key', type: FieldType.TEXT, icon: 'IconHash', description: 'Key in the format tipo:proveedor:cuenta:identificador normalizado. It must be unique within each workspace.' },
    { universalIdentifier: IDS.ID_ALIAS_VALUE, name: 'aliasValue', label: 'Original ID', type: FieldType.TEXT, icon: 'IconAt', description: 'WhatsApp JID or LID, or another platform identifier. Do not store tokens.' },
    { universalIdentifier: IDS.ID_ALIAS_KIND, name: 'aliasType', label: 'Identifier type', type: FieldType.SELECT, icon: 'IconFingerprint', options: [
      {value:'WHATSAPP_PN',label:'WhatsApp phone (PN)',position:0,color:'green'},
      {value:'WHATSAPP_LID',label:'WhatsApp LID',position:1,color:'blue'},
      {value:'PROVIDER_ID',label:'Provider ID',position:2,color:'gray'},
    ] },
    { universalIdentifier: IDS.ID_ALIAS_EVIDENCE, name: 'evidence', label: 'Link source', type: FieldType.TEXT, icon: 'IconShieldCheck', description: 'For example, a provider event with remoteJid and remoteJidAlt. This does not verify the person\'s identity.' },
    { universalIdentifier: IDS.ID_ALIAS_LASTSEEN, name: 'lastSeenAt', label: 'Last seen', type: FieldType.DATE_TIME, icon: 'IconClock' },
  ],
});
