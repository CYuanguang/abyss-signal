import assert from 'node:assert/strict';
import {phaseTextureKind,texturePixels} from '../src/material-texture.js';
import {materialFacts} from '../src/material-data.js';
import {sampleEvolution} from '../data/stellar-track.js';
for(const [i,kind] of [[0,'plasma'],[.77,'liquid'],[.98,'crystal'],[1,null]]){
  const s=sampleEvolution(i),f=materialFacts({sample:s,stageIndex:s.stageIndex,logMeters:-3});
  assert.equal(phaseTextureKind(f,s),kind);
}
const p=['plasma','liquid','crystal'].map(k=>texturePixels(k,90,60));
assert.deepEqual(p[0],texturePixels('plasma',90,60));
assert.notDeepEqual(p[0],p[1]);
assert.notDeepEqual(p[1],p[2]);
for(const raster of p){
  assert.equal(raster.length,90*60*4);
  assert.ok(raster.every((n,k)=>k%4!==3||n===255));
  const values=raster.filter((_,k)=>k%4===0);
  assert.ok(Math.max(...values)-Math.min(...values)>45);
}
assert.throws(()=>texturePixels('unknown',20,10),RangeError);
console.log('Matter textures: phase validity, distinct deterministic rasters, safe unknown-state fallback.');
