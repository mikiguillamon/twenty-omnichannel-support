import test from 'node:test';
import assert from 'node:assert/strict';
import { startAppearanceLoad } from '../src/lib/workspace-appearance-load.ts';

function load(t, signedIn=true) {
  t.mock.timers.enable({apis:['setTimeout']});
  const response = Promise.withResolvers();
  const events = [];
  const controller = startAppearanceLoad({
    read: signedIn ? () => response.promise : undefined,
    reveal: () => events.push('show'),
    apply: theme => events.push(theme),
  });
  return {events, controller, respond:async theme => {
    response.resolve({theme});
    await new Promise(resolve => setImmediate(resolve));
  }};
}

test('fast workspace colors arrive before any fallback and stale timers are cleared', async t => {
  const {events, respond, controller} = load(t);
  t.mock.timers.tick(180);
  await respond({accent:'#123456'});
  t.mock.timers.tick(6000);
  assert.deepEqual(events,[{accent:'#123456'}]);
  assert.equal(controller.signal.aborted,false);
});

test('slow workspace colors do not hold up the inbox and still apply when ready',async t=>{
  const {events, respond, controller} = load(t);
  t.mock.timers.tick(299);
  assert.deepEqual(events,[]);
  t.mock.timers.tick(1);
  assert.deepEqual(events,['show']);
  assert.equal(controller.signal.aborted,false);
  await respond({accent:'#123456'});
  assert.deepEqual(events,['show',{accent:'#123456'}]);
});

test('leaving or saving prevents both the reveal and a stale server theme',async t=>{
  const {events, respond, controller} = load(t);
  controller.abort();
  t.mock.timers.tick(6000);
  await respond({accent:'#123456'});
  assert.deepEqual(events,[]);
});

test('a stalled request stops at the original hard deadline',async t=>{
  const {events, respond, controller} = load(t);
  t.mock.timers.tick(5500);
  assert.equal(controller.signal.aborted,true);
  await respond({accent:'#123456'});
  assert.deepEqual(events,['show']);
});

test('no early reveal while waiting for the host user context',t=>{
  const {events} = load(t,false);
  t.mock.timers.tick(300);
  assert.deepEqual(events,[]);
  t.mock.timers.tick(5200);
  assert.deepEqual(events,['show']);
});
