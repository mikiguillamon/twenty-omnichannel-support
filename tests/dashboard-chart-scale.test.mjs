import test from 'node:test';
import assert from 'node:assert/strict';
import { chartScale, barGeometry, chartSegments } from '../src/lib/dashboard-chart-scale.ts';
import { summarize } from '../src/lib/dashboard-analytics.ts';
import { normalizeAnalysisQuery } from '../src/lib/dashboard-advanced-config.ts';
import { makeWidget } from '../src/lib/dashboard-model.ts';

test('signed scales preserve zero, negative and positive magnitudes',()=>{
  const scale=chartScale([-10,30,null,0]);
  assert.deepEqual([scale.min,scale.max],[-10,30]);
  assert(Math.abs(scale.zero-25)<1e-10);
  assert.deepEqual(barGeometry(-10,scale),{start:0,size:25});
  assert.deepEqual(barGeometry(30,scale),{start:25,size:75});
  assert.deepEqual(barGeometry(0,scale),{start:25,size:0});
  assert.equal(barGeometry(null,scale),null);
  const negative=chartScale([-20,-10]);
  assert.equal(negative.zero,100);
  assert.deepEqual(barGeometry(-20,negative),{start:0,size:100});
  assert.equal(chartScale([0,null]).position(0),0);
  const extreme=chartScale([-Number.MAX_VALUE,Number.MAX_VALUE]);
  assert.equal(extreme.position(0),50);
  assert.equal(extreme.position(-Number.MAX_VALUE),0);
  assert.equal(extreme.position(Number.MAX_VALUE),100);
  const fractional=chartScale([-0.1,0.3]);
  assert(Math.abs(fractional.zero-25)<1e-10);
  const tiny=chartScale([Number.MIN_VALUE]);
  assert.equal(tiny.position(Number.MIN_VALUE),100);
});
test('timeline gaps are not interpolated across missing values',()=>{
  assert.deepEqual(chartSegments([{value:0},{value:null},{value:-2},{value:3},{value:null}]),[[{index:0,value:0}],[{index:2,value:-2},{index:3,value:3}]]);
});
test('simple aggregations keep null means distinct from zero and support rating metadata',()=>{
  const rows=[{id:'a',createdAt:'2026-11-18T10:00:00',score:'RATING_5',branch:'Norte'},{id:'b',createdAt:'2026-11-20T10:00:00',score:'RATING_1',branch:'Norte'},{id:'c',createdAt:'2026-11-20T10:00:00',score:null,branch:'Sur'}];
  const data={rows,complete:true,total:3,fields:new Map([['score',{kind:'rating',key:'score',column:'score',label:'Nota'}]])};
  const widget={...makeWidget('bar','submissions'),dateField:'createdAt',aggregation:'avg',valueField:'score',groupBy:'branch'};
  assert.equal(summarize(data,widget,{key:'all'}).value,3);
  assert.deepEqual(summarize(data,widget,{key:'all'}).points,[{name:'Norte',value:3},{name:'Sur',value:null}]);
  const trend=summarize(data,{...widget,kind:'line'},{key:'7d'},new Date(2026,10,20,12));
  assert.equal(trend.points.find(point=>point.name==='2026-11-19').value,null);
  assert.equal(trend.points.find(point=>point.name==='2026-11-20').value,1);
});
test('new chart configuration remains bounded and preserves legacy defaults',()=>{
  assert.equal(normalizeAnalysisQuery({visual:'groupedVertical'}).visual,'groupedVertical');
  assert.equal(normalizeAnalysisQuery({visual:'kpis'}).visual,'kpis');
  assert.equal(normalizeAnalysisQuery({visual:'unknown'}).visual,'horizontal');
  const query=normalizeAnalysisQuery({metrics:[{field:'q1',aggregation:'avg',color:'#223344'},{field:'q2',aggregation:'avg',color:'url(evil)'}]});
  assert.equal(query.metrics[0].color,'#223344');
  assert.equal(query.metrics[1].color,undefined);
});
