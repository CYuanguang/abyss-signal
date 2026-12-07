import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createEarthReliefManager, earthReliefLevel, loadEarthRelief,
  sampleEarthElevation, sampleEarthTerrain } from '../src/earth-relief.js';

const source=new URL('../data/earth-relief/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',source),'utf8'));
const requested=[];
const originalFetch=globalThis.fetch;
globalThis.fetch=async url=>{
  const data=await readFile(url);
  const level=/([a-z]+)\.bin$/.exec(url.pathname)[1];
  requested.push(level);
  const {sha256,bytes}=manifest[level];
  assert.equal(data.byteLength,bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'),sha256);
  return new Response(data);
};

const context={focus:true,preview:false,radiusPx:460,maxSize:16384};
assert.equal(earthReliefLevel({...context,preview:true}),null);
assert.equal(earthReliefLevel({overview:true,radiusPx:10}),null);
assert.equal(earthReliefLevel({overview:true,radiusPx:42}), 'base');
assert.equal(earthReliefLevel({...context,radiusPx:210}), 'base');
assert.equal(earthReliefLevel({...context,zoom:1.55}), 'medium');
assert.equal(earthReliefLevel({...context,zoom:1.55,hd:true}), 'detail');
assert.equal(earthReliefLevel({...context,zoom:1.55,hd:true,maxSize:4096}), 'medium');
assert.equal(earthReliefLevel({...context,zoom:1.55,hd:true,software:true}), 'medium');
assert.equal(earthReliefLevel({...context,zoom:2,saveData:true}), 'base');
assert.equal(earthReliefLevel({...context,zoom:2,hd:true,constrained:true}), 'medium');
assert.equal(earthReliefLevel({...context,maxSize:1024}),null);

let resolved;
const relief=createEarthReliefManager(()=>resolved?.());
const notification=()=>new Promise(done=>{resolved=done;});
let wait=notification();
assert.equal(relief.update('base').pending,true);
assert.equal(relief.update('base').pending,true);
await wait;
assert.deepEqual(requested,['base']);
assert.equal(relief.update('base').width,1800);
wait=notification();
let upgrading=relief.update('detail');
assert.equal(upgrading.level,'base');
assert.equal(upgrading.target,7200);
assert.equal(upgrading.pending,true);
await wait;
assert.deepEqual(requested,['base','detail']); // No hidden medium fetch.
assert.equal(relief.update('detail').width,7200);
assert.equal(relief.update('detail').pending,false);

const places={
  'Tibetan Plateau':[88.5,32.5], 'central Pacific':[-145,0],
  'Greenland ice sheet':[-42,72], 'Andean Altiplano':[-67.5,-21],
  'Dead Sea':[35.45,31.5],
};
for(const [level,info] of Object.entries(manifest)){
  const grid=await loadEarthRelief(level);
  const {width,height}=grid;
  assert.deepEqual([width,height],[info.width,info.height]);
  for(const [name,[lon,lat]] of Object.entries(places)){
    const col=Math.floor((lon+180)*width/360), row=Math.floor((90-lat)*height/180);
    const centerLon=(col+.5)*360/width-180,centerLat=90-(row+.5)*180/height;
    assert(Math.abs(sampleEarthElevation(grid,centerLon,centerLat)-info.testCells[name])<1e-7,name);
  }
  for(const lat of [-90,-70,-20,0,33,65,90]){
    assert.equal(sampleEarthElevation(grid,-180,lat),sampleEarthElevation(grid,180,lat));
    assert(Math.abs(sampleEarthElevation(grid,-180.00001,lat)-sampleEarthElevation(grid,179.99999,lat))<1e-6);
    const result=[],cos=Math.cos(lat*Math.PI/180);
    sampleEarthTerrain(grid,-180,lat,cos,result);
    assert(result.every(Number.isFinite));
    assert.equal(result[0],sampleEarthElevation(grid,-180,lat));
  }
  console.log(`${level}: ${width}×${height}, five real landmarks, seam/poles and hashes verified.`);
}
relief.dispose();
globalThis.fetch=originalFetch;
console.log('Adaptive relief check passed: base → detail requests two tiers, fallback remains visible while loading.');
