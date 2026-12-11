import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filterFaqs, groupFaqsByCategory } from '../src/lib/faq-manager.ts';
import { filterChannels, channelStatusCounts, isChannelActivationConfirmed, effectivePolicy, channelPolicyChanged } from '../src/lib/support-channels.ts';
import { activeConversationFilterKeys } from '../src/lib/conversation-inbox.ts';
import { n8nDraft, hasN8nDraftChanges } from '../src/lib/n8n-settings.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('FAQ category filter uses category IDs, including uncategorized records',()=>{
  const base={question:'Pregunta',answer:'Respuesta',status:'PUBLISHED',language:'ES'};
  const rows=[{...base,id:'a',categoryId:'cat-a'},{...base,id:'b',categoryId:'cat-b'},{...base,id:'c',categoryId:null}];
  const options={query:'',status:'active',language:'all',scope:'all'};
  assert.deepEqual(filterFaqs(rows,{...options,category:'cat-a'}).map(row=>row.id),['a']);
  assert.deepEqual(filterFaqs(rows,{...options,category:'none'}).map(row=>row.id),['c']);
  assert.equal(filterFaqs(rows,{...options,category:'all'}).length,3);
  assert.equal(filterFaqs(rows,{...options,category:'cat-a',status:'DRAFT'}).length,0);
});
test('categories with identical names or inaccessible metadata remain distinct',()=>{
  const rows=[
    {id:'a',categoryId:'a',question:'Z',answer:''},
    {id:'b',categoryId:'b',question:'A',answer:''},
    {id:'c',categoryId:null,question:'C',answer:''},
    {id:'d',categoryId:'missing',question:'D',answer:''},
    {id:'e',categoryId:'a',question:'A',answer:''},
  ];
  const groups=groupFaqsByCategory(rows,new Map([['a','Igual'],['b','Igual']]));
  assert.equal(groups.length,4);
  assert.deepEqual(groups.find(group=>group.id==='a').rows.map(row=>row.id),['e','a']);
  assert.equal(groups.find(group=>group.id==='b').name,'Igual');
  assert.equal(groups.find(group=>group.id==='missing').name,'Category unavailable');
  assert.equal(groups.find(group=>group.id==='').name,'No category');
  assert.equal(rows[0].id,'a');
});
test('channel search combines actual state and type; counts describe only loaded records',()=>{
  const rows=[{id:'a',name:'Información',status:'ACTIVE',channelType:'EMAIL',code:'info'},{id:'b',name:'Informació',status:'PAUSED',channelType:'WHATSAPP'},{id:'c',name:'Otro',status:'DISABLED',channelType:'EMAIL'},{id:'d',name:'No disponible'}];
  assert.deepEqual(filterChannels(rows,{query:'informacion',status:'ACTIVE',type:'EMAIL'}).map(row=>row.id),['a']);
  assert.equal(filterChannels(rows,{query:'informacio',status:'all',type:'WHATSAPP'}).length,1);
  assert.equal(filterChannels(rows,{query:'',status:'DISABLED',type:'all'}).length,1);
  assert.deepEqual(channelStatusCounts(rows),{total:4,active:1,paused:1,disabled:1,unknown:1});
});
test('activation confirmation belongs to the exact channel, not the list',()=>{
  assert.equal(isChannelActivationConfirmed('channel-a','channel-a'),true);
  assert.equal(isChannelActivationConfirmed('channel-a','channel-b'),false);
  assert.equal(isChannelActivationConfirmed(null,'channel-a'),false);
});
test('policy changes compare effective values, not unrelated channel metadata',()=>{
  const channel={id:'a',channelType:'WHATSAPP',name:'Canal'};
  const initial=effectivePolicy(channel);
  assert.equal(channelPolicyChanged(initial,{...initial}),false);
  assert.equal(channelPolicyChanged(initial,{...initial,continuationHours:24}),true);
  assert.equal(channelPolicyChanged(null,initial),false);
});
test('active inbox filters do not include sort or blank values',()=>{
  assert.deepEqual(activeConversationFilterKeys({sort:'oldest'}),[]);
  assert.deepEqual(activeConversationFilterKeys({search:'consulta',channel:'EMAIL',status:'IN_PROGRESS',customTag:'Campus A',categoryId:'',sort:'recent'}),['search','channel','status','customTag']);
});
test('n8n draft changes track secret edits without exposing stored secrets',()=>{
  const snapshot={origin:'https://n8n.example.com',fingerprint:'a'.repeat(64),waitSecretConfigured:true,legacySecretConfigured:false};
  const initial=n8nDraft(snapshot);
  assert.equal(hasN8nDraftChanges(snapshot,initial),false);
  assert.equal(hasN8nDraftChanges(snapshot,{...initial,origin:'https://new.example.com'}),true);
  assert.equal(hasN8nDraftChanges(snapshot,{...initial,clearWaitSecret:true}),true);
  assert.equal(hasN8nDraftChanges(snapshot,{...initial,legacySecret:'new-value'}),true);
});
test('operational surfaces use category filtering, removable filters and per-channel activation',()=>{
  assert.match(read('src/ui/faq-manager-page.tsx'),/groupFaqsByCategory\(/);
  assert.match(read('src/ui/faq-manager-page.tsx'),/aria-label=\{t\('Category'\)\}/);
  assert.match(read('src/ui/conversation-inbox-page.tsx'),/activeConversationFilterKeys\(/);
  assert.match(read('src/ui/channel-setup-page.tsx'),/isChannelActivationConfirmed\(/);
  assert.match(read('src/ui/channel-policies-page.tsx'),/channelPolicyChanged\(/);
  assert.match(read('src/ui/n8n-integration-settings.tsx'),/hasN8nDraftChanges\(/);
});
