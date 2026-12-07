import assert from 'node:assert/strict';
import { solarAnalyticsSeries } from '../src/solar-evolution-analytics.js';
import { coolingDataEnd, sampleEvolution, stageStops } from '../data/stellar-track.js';

const {mist,bedard}=solarAnalyticsSeries();
assert.equal(mist[0].ageYears,4.57e9);
assert.equal(mist[0].progress,0);
assert.equal(bedard[0].progress,stageStops[6]);
assert(mist.at(-1).progress < bedard[0].progress);
assert(Math.abs(mist.at(-1).tempK-bedard[0].tempK)<.001);
assert.notEqual(mist.at(-1).luminositySolar,bedard[0].luminositySolar);
assert.equal(bedard.at(-1).progress,coolingDataEnd);
assert.equal(sampleEvolution(coolingDataEnd+.001).dataAvailable,false);
for(const [key, points, ageKey] of [['mist',mist,'ageYears'],['bedard',bedard,'coolingAgeYears']]){
  const lo=Math.ceil(points[0].modelIndex);
  const hi=Math.floor(points.at(-1).modelIndex+1e-7);
  const rows=new Set(points.map(p=>Math.abs(p.modelIndex-Math.round(p.modelIndex))<1e-7?Math.round(p.modelIndex):null));
  for(let i=lo;i<=hi;i++)assert(rows.has(i),key+' source row '+i);
  for(let i=0;i<points.length;i++){
    const n=points[i];
    assert.equal(n.branch,key);assert(Number.isFinite(n[ageKey]));assert(n.tempK>0);assert(n.luminositySolar>0);
    if(i>0){assert(n.progress>=points[i-1].progress);assert(n[ageKey]>=points[i-1][ageKey]);}
  }
}
assert.equal(mist.some(p=>p.corePressurePa!==null),false);
assert(bedard.every(p=>p.corePressurePa>0));
console.log('Solar analytics: 2 separate model clocks; every native model row retained; no numbers beyond cooling table.');
