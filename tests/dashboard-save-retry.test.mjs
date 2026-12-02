import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboard, createDraftHistory, DASHBOARD_PREFIX } from '../src/lib/dashboard-model.ts';
import * as store from '../src/lib/dashboard-store.ts';

const httpError = (status) => Object.assign(new Error('HTTP '+status),{status});
function workspace() {
  const rows=new Map(), writes=[];
  return {rows,writes,client:{
    async post(path,body) {
      assert.equal(path,'/rest/supportDashboards');
      writes.push(['post',body.dashboardKey]);
      if(rows.has(body.dashboardKey))throw httpError(409);
      const row={...body,id:'record-'+rows.size};
      rows.set(body.dashboardKey,row);
      return {data:{createSupportDashboard:{id:row.id}}};
    },
    async patch(path,body) {
      const row=[...rows.values()].find(record=>path==='/rest/supportDashboards/'+record.id);
      assert.ok(row);
      writes.push(['patch',row.dashboardKey]);
      Object.assign(row,body);
    },
    async get(path,{query}) {
      assert.equal(path,'/rest/supportDashboards');
      const row=[...rows.values()].find(record=>query.filter==='dashboardKey[eq]:'+JSON.stringify(record.dashboardKey));
      return {data:{supportDashboards:row?[row]:[]}};
    },
  }};
}

for(const origin of ['dedicated','legacy'])test('retry after a partial default switch from '+origin+' preserves acknowledged rows',async()=>{
  const {client,rows,writes}=workspace();
  const incumbent={...createDashboard('Anterior'),isDefault:true};
  const next={...createDashboard('Nuevo'),isDefault:true};
  const oldKey=DASHBOARD_PREFIX+incumbent.id,newKey=DASHBOARD_PREFIX+next.id;
  const settingId=origin==='legacy'?'legacy-id':await store.persistDashboard(client,incumbent,null);
  const stored=new Map([[incumbent.id,{settingId,storage:origin,dashboard:incumbent}]]);
  const remember=entry=>stored.set(entry.dashboard.id,entry);
  const failedClient={...client,
    patch:async()=>{throw httpError(403);},
    post:async(path,body)=>{if(body.dashboardKey===oldKey)throw httpError(403);return client.post(path,body);},
  };
  await assert.rejects(store.saveDashboardWithDefaults(failedClient,next,[...stored.values()],remember),{status:403});
  assert.equal(stored.get(next.id).settingId,rows.get(newKey).id);
  assert.equal(stored.get(incumbent.id).dashboard.isDefault,true);
  const reopened=createDraftHistory(stored.get(next.id).dashboard);
  assert.equal(reopened.present,reopened.initial);
  assert.equal(store.previousDefaultDashboards(reopened.present,[...stored.values()]).length,1);
  const retry=origin==='dedicated'?reopened.present:{...next,title:'Corregido'};
  await store.saveDashboardWithDefaults(client,retry,[...stored.values()],remember);
  assert.equal(writes.filter(([verb,key])=>verb==='post'&&key===newKey).length,1);
  assert.equal(JSON.parse(rows.get(newKey).configJson).title,retry.title);
  assert.equal(JSON.parse(rows.get(oldKey).configJson).isDefault,false);
  assert.equal(stored.get(incumbent.id).storage,'dedicated');
  assert.equal(store.previousDefaultDashboards(reopened.present,[...stored.values()]).length,0);
});

test('a lost create acknowledgement uses only the exact active record visible to the same client',async()=>{
  const entry=createDashboard('Nueva definición');
  for(const outcome of ['confirmed','changed','archived','unreadable']){
    const {client,rows}=workspace(), lost=new Error('connection lost');
    const uncertain={...client,async post(path,body) {
      await client.post(path,body);
      const row=rows.get(body.dashboardKey);
      if(outcome==='changed')row.configJson=JSON.stringify({...JSON.parse(body.configJson),title:'Otro autor'});
      if(outcome==='archived')row.enabled=false;
      throw lost;
    },get:outcome==='unreadable'?async()=>{throw httpError(403);}:client.get};
    if(outcome==='confirmed')assert.equal(await store.persistDashboard(uncertain,entry,null),'record-0');
    else await assert.rejects(store.persistDashboard(uncertain,entry,null),error=>error===lost);
  }
});

test('a rejected create never adopts or overwrites a conflicting or forbidden row',async()=>{
  for(const status of [400,401,403,409]){
    let reads=0;
    const client={async post(){throw httpError(status);},async get(){reads++;throw Error('unexpected read');}};
    await assert.rejects(store.persistDashboard(client,createDashboard(),null),{status});
    assert.equal(reads,0);
  }
});
