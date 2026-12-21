import test from 'node:test';
import assert from 'node:assert/strict';
import { loadInboxReferences } from '../src/lib/conversation-inbox.ts';

const id='d76cffcd-d60d-43e9-824f-7458fe02932f';
const page = (...items) => ({edges:items.map(node=>({node})),pageInfo:{hasNextPage:false}});
const data = {
  supportChannels:page({id,name:'A'}),supportTypes:page(),supportCategories:page({id,enabled:true}),
  supportConversationViews:page({id,viewName:' Saved ',configJson:'{"version":1,"filters":{"sort":"oldest"}}'},{id,viewName:'invalid'}),
};
const settle = result => Promise.all([result.channels,result.types,result.categories,result.views]);

test('one delegated query supplies four independent lists, preserving view validation',async()=>{
  const controller=new AbortController();
  let requests=0;
  const results=await settle(loadInboxReferences({async post(path,body,options){
    requests++;
    assert.equal(path,'/graphql');
    assert.equal(options.signal,controller.signal);
    for(const key of Object.keys(data))assert.ok(body.query.includes(key));
    return {data};
  }},controller.signal));
  assert.equal(requests,1);
  assert.deepEqual(results,[[{id,name:'A'}],[],[{id,enabled:true}],[{id,name:'Saved',filters:{sort:'oldest'}}]]);
});

test('only an incomplete list returns to its paginated REST loader',async()=>{
  const calls=[];
  const results=await settle(loadInboxReferences({
    async post(){return {data:{...data,supportTypes:{edges:[],pageInfo:{hasNextPage:true}}}};},
    async get(path){calls.push(path);return {data:{supportTypes:[{id}]}};},
  },new AbortController().signal));
  assert.deepEqual(calls,['/rest/supportTypes']);
  assert.deepEqual(results[1],[{id}]);
});

test('restricted schema uses individual delegated reads and isolates a denied resource',async()=>{
  const result=loadInboxReferences({
    async post(){return {errors:[{message:'restricted'}]};},
    async get(path){
      if(path.endsWith('supportTypes'))throw {status:403};
      return {data:{[path.split('/').pop()]:[]}};
    },
  },new AbortController().signal);
  assert.deepEqual(await Promise.all([result.channels,result.categories,result.views]),[[],[],[]]);
  await assert.rejects(result.types,{status:403});
});

test('abort and overload do not fan out into four retries',async()=>{
  for(const abort of [true,false]){
    const controller=new AbortController();
    let reads=0;
    const result=loadInboxReferences({
      async post(){if(abort){controller.abort();return {data};}throw {status:503};},
      async get(){reads++},
    },controller.signal);
    const outcomes=await Promise.allSettled(Object.values(result));
    assert.equal(outcomes.filter(item=>item.status==='rejected').length,4);
    assert.equal(reads,0);
  }
});
