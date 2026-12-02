import test from 'node:test';
import assert from 'node:assert/strict';
import { changeWidgetGrouping, changeWidgetSource, createWidgetDraft } from '../src/lib/dashboard-widget-draft.ts';

const source=(key,label)=>({key,label,fields:new Map([
  ['name',{key:'name',kind:'text',label:'Nombre'}],
  ['region',{key:'region',kind:'select',label:'Región'}],
  ['signed',{key:'signed',kind:'date',label:'Firma'}],
  ['changed',{key:'changed',kind:'dateTime',label:'Actualización'}],
])});
const firms=source('companies','Empresas'),sales=source('deals','Ventas');

test('gallery selects a categorical field for rankings and a timestamp for hours',()=>{
  const rank=createWidgetDraft('bar',firms);
  assert.equal(rank.groupBy,'region');
  assert.equal(rank.title,'Empresas por Región');
  assert.equal(createWidgetDraft('hour',firms).dateField,'changed');
  assert.equal(createWidgetDraft('kpi',firms).title,'Empresas');
  assert.equal(createWidgetDraft('text').title,'Texto');
});

test('changing grouping or source updates suggested titles and preserves custom titles and layout',()=>{
  const chart={...createWidgetDraft('bar',firms),position:{x:1,y:4},width:7};
  const renamed=changeWidgetGrouping(chart,'name',firms);
  assert.equal(renamed.title,'Empresas por Nombre');
  const moved=changeWidgetSource(renamed,firms,sales);
  assert.equal(moved.title,'Ventas por Región');
  assert.equal(moved.width,7);
  assert.deepEqual(moved.position,chart.position);
  assert.equal(moved.id,chart.id);
  const own=changeWidgetGrouping({...chart,title:'Mi cartera'},'name',firms);
  assert.equal(changeWidgetSource(own,firms,sales).title,'Mi cartera');
});
