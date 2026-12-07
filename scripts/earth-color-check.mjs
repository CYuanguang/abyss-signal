import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { earthColorLevel, sampleEarthColor } from '../src/earth-color.js';
const root=new URL('../assets/maps/',import.meta.url);
const data=JSON.parse(await readFile(new URL('earth-viirs.json',root),'utf8'));
assert.equal(data.dates.length,12);
assert.equal(data.dates.at(-1),'2026-12-01');
for(const [tier,{bytes,sha256,width,height}] of Object.entries(data.files)) {
 const image=await readFile(new URL('earth-viirs-'+tier+'.webp',root));
 assert.equal(image.byteLength,bytes);
 assert.equal(createHash('sha256').update(image).digest('hex'),sha256);
 assert.equal(height,width/2);
}
assert.equal(earthColorLevel({focus:true,hd:true,zoom:1}), 'medium');
assert.equal(earthColorLevel({focus:true,hd:true,zoom:2.8}), 'high');
assert.equal(earthColorLevel({focus:true,hd:true,zoom:2.8,limited:true}), 'medium');
assert.equal(earthColorLevel({focus:true,preview:true,hd:true,zoom:2.8}), null);
const map={width:2,height:2,data:new Uint8Array([40,60,70,255,100,80,90,255,200,160,80,0,20,40,60,0])};
assert.deepEqual(sampleEarthColor(map,-90,45,[]),[40,60,70,255]);
assert.deepEqual(sampleEarthColor(map,-180,0,[]),sampleEarthColor(map,180,0,[]));
assert.deepEqual(sampleEarthColor(map,90,-90,[]),[20,40,60,0]);
console.log('Earth VIIRS source hashes, graphics tiers, orientation and antimeridian verified.');
