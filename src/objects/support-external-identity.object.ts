import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

export default defineObject({
  universalIdentifier: IDS.EXT_IDENTITY_OBJECT,
  nameSingular: 'supportExternalIdentity',
  namePlural: 'supportExternalIdentities',
  labelSingular: 'External identity',
  labelPlural: 'External identities',
  description: 'Logical identity of a contact within a provider and account. Their JID, LID, and other identifiers are stored as linked aliases.',
  icon: 'IconFingerprint',
  fields: [
    { universalIdentifier: IDS.EXT_IDENTITY_EXTERNALKEY, name: 'externalKey', label: 'Unique key', type: FieldType.TEXT, icon: 'IconHash', description: 'Stable key in the format tipo:proveedor:cuenta:idUsuario. Do not include tokens.' },
    { universalIdentifier: IDS.EXT_IDENTITY_PROVIDER, name: 'provider', label: 'Provider', type: FieldType.TEXT, icon: 'IconPlug' },
    { universalIdentifier: IDS.EXT_IDENTITY_USERID, name: 'externalUserId', label: 'User ID', type: FieldType.TEXT, icon: 'IconAt', description: 'Legacy primary identifier for the identity. For WhatsApp, always resolve its PN/LID aliases as well. Do not automatically replace this key if the JID changes.' },
    { universalIdentifier: IDS.EXT_IDENTITY_ACCOUNTID, name: 'externalAccountId', label: 'Source account', type: FieldType.TEXT, icon: 'IconAddressBook', description: 'Identifier for the mailbox, number, bot, or account. It prevents collisions between providers.' },
    { universalIdentifier: IDS.EXT_IDENTITY_DISPLAYNAME, name: 'displayName', label: 'Display name', type: FieldType.TEXT, icon: 'IconUser' },
    { universalIdentifier: IDS.EXT_IDENTITY_VERIFIED, name: 'verified', label: 'Verified link', type: FieldType.BOOLEAN, icon: 'IconShieldCheck', defaultValue: false },
    { universalIdentifier: IDS.EXT_IDENTITY_LASTSEEN, name: 'lastSeenAt', label: 'Last activity', type: FieldType.DATE_TIME, icon: 'IconClock' },
  ],
});
