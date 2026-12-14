import assert from 'node:assert/strict';
import early from '../data/stellar-early.json' with {type:'json'};
import grid from '../data/stellar-nodes.json' with {type:'json'};
import {chapters} from '../data/solar-evolution.js';
import {sampleEvolution} from '../data/stellar-track.js';
import {clockRanges,fromEEP,fromProgress,lastMeasured,lenses,lifeAt,locateAge,readSolarLink,solarLink,sourceCSV} from '../src/solar-clock.js';
import {completeSeries,metrics,plotDomain,quantity} from '../src/solar-evolution-analytics.js';
import {appearance} from '../src/stellar-diagram.js';
import {layersOf,sectionGeometry} from '../src/radial-view.js';

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,`${a} ≠ ${b}`);
assert.equal(chapters.length,11);
for(const c of chapters){
  const s=lifeAt(c.index);
  assert.equal(s.chapter,c.index);
  assert.equal(s.name,c.name);
  assert.equal(readSolarLink('#evolution?stage='+c.id).x,c.index);
  assert.deepEqual(layersOf(s).at(-1)?.[1],s.dataAvailable?1:undefined);
}
assert.equal(fromEEP(early.zamsEEP),1);
assert.equal(lifeAt(1).preMS,false);
assert.equal(lifeAt(2).ageYears,4570000000);
for(const [i,row] of early.rows.entries()){
  const s=lifeAt(fromEEP(early.firstEEP+i));
  near(s.ageYears,row[0],1e-4);
  // EEP 354 occurs in both files. As in the CSV, retain the main grid's precision.
  const source=i+early.firstEEP===grid.metadata.firstEEP?grid.mist[0]:row;
  near(s.tempK,10**source[2]);
}
let prev;
for(let i=0;i<=10000;i++){
  const x=i/1000,s=lifeAt(x),age=s.ageYears??s.coolingAgeYears;
  assert.ok(!prev||prev.chapter<=s.chapter);
  assert.equal(s.branch,x<8?'mist':x<=lastMeasured?'bedard':'theory');
  assert.equal(s.dataAvailable,x<=lastMeasured);
  const art=appearance(s);
  assert.ok(art.radius>0&&art.radius<.5&&art.tint.every(Number.isFinite));
  if(s.dataAvailable){
    assert.ok((s.ageYears===null)!==(s.coolingAgeYears===null));
    if(prev?.branch===s.branch)assert.ok(age>(prev.ageYears??prev.coolingAgeYears));
    if(i%25===0)near(locateAge(s.branch,age),x,1e-7);
  }else{
    assert.equal(age,null);
    for(const [,key] of metrics)assert.equal(quantity(s,key),null);
  }
  prev=s;
}
for(const [k,[a,b]] of Object.entries(clockRanges)){
  assert.equal(locateAge(k,a-1),null);assert.equal(locateAge(k,b+1),null);
  for(const bound of [a,b]){
    const s=lifeAt(locateAge(k,bound));
    assert.equal(s.branch,k);near(s.ageYears??s.coolingAgeYears,bound,1e-4);
  }
}
assert.equal(locateAge('mist',clockRanges.mist[0]),0);
assert.equal(locateAge('bedard',clockRanges.bedard[1]),lastMeasured);
for(const t of [0,.15,.25,.4,.52,.66,.77,.89,.98,1]){
  const x=readSolarLink('#evolution?t='+t).x;
  assert.equal(x,fromProgress(t));assert.equal(lifeAt(x).branch,sampleEvolution(t).branch);
}
for(const mode of lenses){
  const state=readSolarLink('#evolution?at=6.34567&lens='+mode+'&scale=-12&probe=0.02&pin=8.5&nucleus=O16&electrons=0&matter=particles');
  const copy=readSolarLink(solarLink(state));
  for(const key of ['mode','x','pin','probe','species','electrons','display'])assert.equal(copy[key],state[key]);
  if(mode==='custom')assert.equal(copy.log,state.log);
}
const bad=readSolarLink('#evolution?at=Infinity&lens=custom&scale=300&pin=bad&probe=-2&nucleus=__proto__');
assert.equal(bad.x,2);assert.equal(bad.pin,2);assert.equal(bad.mode,'section');
assert.equal(bad.species,'auto');assert.equal(bad.probe,null);
assert.equal(readSolarLink('#evolution?t=0&physical=1').mode,'section');
assert.equal(sectionGeometry(500,450,2,5).r,200);

const [mist,bedard]=completeSeries();
assert.equal(mist[0].x,0);near(mist.at(-1).x,8);
assert.equal(bedard[0].x,8);near(bedard.at(-1).x,lastMeasured);
for(const [,key] of metrics){
  const {lo,hi,linear}=plotDomain(key);
  assert.ok(Number.isFinite(lo)&&Number.isFinite(hi)&&hi>lo);
  for(const s of [...mist,...bedard]){
    const q=quantity(s,key);if(q===null)continue;
    const value=linear?q:Math.log10(q);
    assert.ok(value>=lo&&value<=hi,key+' outside plot');
  }
}
const lines=sourceCSV().trim().split(/\r?\n/);
assert.equal(lines.length,early.rows.length+grid.mist.length+grid.cooling.length);
const rows=lines.slice(1).map(line=>line.split(','));
assert.equal(new Set(rows.map(([model,index])=>model+':'+index)).size,rows.length);
for(const r of rows)assert.ok((r[2]==='')!==(r[3]===''));
console.log('Solar lifecycle: 11 chapters, 10001 samples, age lookup, plot bounds, links and '+rows.length+' unique source rows passed.');
