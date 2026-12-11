import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDS} from '../src/constants/ids.ts';
import appRole from '../src/roles/default-role.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('channel dependencies preserve historical cases and identities',()=>{
  for (const field of ['case-channel-instance','external-identity-channel']) {
    assert.match(read('src/fields/'+field+'.field.ts'),/OnDeleteAction\.SET_NULL/);
  }
});

test('deletion rechecks the identity and disabled state',()=>{
  const source=read('src/lib/support-channels.ts');
  assert.match(source,/destroyDisabledChannel/);
  assert.match(source,/channel\.id !== id/);
  assert.match(source,/channel\.status !== 'DISABLED'/);
  assert.match(source,/client\.delete\(path, \{ query: \{ soft_delete: 'false' \} \}\)/);
  assert.doesNotMatch(source,/delete\('\/rest\/support(?:Cases|Messages|ExternalIdentities)/);
});

test('confirmation requires stopped external workflows and exact code',()=>{
  const source=read('src/ui/channel-setup-page.tsx');
  assert.match(source,/!externalStopped/);
  assert.match(source,/removalCode!==\(row\.code\|\|row\.id\)/);
  assert.match(source,/destroyDisabledChannel\(row\.id,row\.code\?\?null\)/);
});

test('app role limits Destroy to channels and grants soft deletion for FAQs', () => {
  assert.equal(appRole.success,true);
  const { canDestroyAllObjectRecords, canSoftDeleteAllObjectRecords, objectPermissions } = appRole.config;
  assert.equal(canDestroyAllObjectRecords, false);
  assert.equal(canSoftDeleteAllObjectRecords, false);
  const destroyable = objectPermissions.filter(permission => permission.canDestroyObjectRecords);
  assert.deepEqual(destroyable.map(permission => permission.objectUniversalIdentifier), [IDS.CHANNEL_OBJECT]);
  const faq = objectPermissions.find(permission => permission.objectUniversalIdentifier === IDS.FAQ_OBJECT);
  assert.equal(faq.canSoftDeleteObjectRecords, true);
  for (const id of [IDS.CHANNEL_OBJECT, IDS.CASE_OBJECT]) {
    const permission = objectPermissions.find(entry => entry.objectUniversalIdentifier === id);
    assert.equal(permission.canReadObjectRecords, true);
    assert.equal(permission.canUpdateObjectRecords, true);
    assert.equal(permission.canSoftDeleteObjectRecords, false);
  }
});
