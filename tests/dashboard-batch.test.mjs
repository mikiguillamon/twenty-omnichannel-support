import test from 'node:test';
import assert from 'node:assert/strict';
import * as batch from '../src/lib/dashboard-batch.ts';

test('a batch limits independent reads and skips queued work after a period change',async()=>{
  const controller=new AbortController(),gate=Promise.withResolvers();
  let active=0,peak=0,requests=0;
  const api=batch.limitDashboardReads({async get(){
    requests++;
    peak=Math.max(peak,++active);
    await gate.promise;
    active--;
    return requests;
  }});
  const jobs=Array.from({length:10},()=>api.get('/rest/submissions/groupBy',{query:{},signal:controller.signal}));
  await new Promise(resolve=>setImmediate(resolve));
  controller.abort();
  gate.resolve();
  const results=await Promise.allSettled(jobs);
  assert.equal(peak,6);
  assert.equal(requests,6);
  assert.equal(results.filter(item=>item.status==='rejected'&&item.reason.name==='AbortError').length,4);
});

test('one failed read releases its slot for the next queued chart', async()=>{
  const gate=Promise.withResolvers();
  let active=0,peak=0;
  const api=batch.limitDashboardReads({async get(path){
    peak=Math.max(peak,++active);
    try {
      if(path==='failed')throw Error('offline');
      if(path==='last')gate.resolve();
      await gate.promise;
      return path;
    }finally{active--;}
  }});
  const paths=['failed','a','b','c','d','e','last'];
  const results=await Promise.allSettled(paths.map(path=>api.get(path,{query:{}})));
  assert.equal(peak,6);
  assert.equal(results[0].reason.message,'offline');
  assert.deepEqual(results.slice(1).map(item=>item.value),paths.slice(1));
});
