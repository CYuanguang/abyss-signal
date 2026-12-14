import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {satellites,satelliteOffset,stepMs} from '../data/satellites.js';
import {limits} from '../data/ephemeris.js';
import {orbitTrace} from '../src/outer-system.js';
import {ids} from '../src/space-math.js';
import {cityGlow} from '../src/earth-night.js';
import {bend,deflection} from '../src/star-sky.js';
import {CRITICAL_B} from '../src/black-hole-rays.js';
import {scaleRows,projectAU} from '../src/black-hole-scale.js';
import {viewFragment,readViewFragment} from '../src/view-link.js';
import {radiusAU} from '../data/black-hole.js';

const {start,end}=limits;
assert.equal(satellites.length,11);
assert.equal(new Set(ids).size,ids.length);
for(const moon of satellites){
  const id=moon.id,step=stepMs(id);
  const volumeKm3=Math.PI/6*moon.diameterKm**3;
  assert.ok(Math.abs(moon.mass24*1e12/volumeKm3-moon.density)<.003,id);
  for(const url of [moon.texture.low,moon.texture.high]){
    const bytes=await readFile(new URL('../'+url,import.meta.url));
    if(url.endsWith('.webp')){
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
      assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
      assert.equal(bytes.readUInt16LE(26)&0x3fff,url===moon.texture.low?512:moon.texture.width);
    }else assert.equal(bytes.readUInt16BE(0),0xffd8);
  }
  const raw=await readFile(new URL('../data/moons/'+id+'.bin',import.meta.url));
  const data=new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4);
  assert.equal(data.length,6*(1+(end-start)/step));
  assert.ok(data.every(Number.isFinite));
  // Separate leave-out series: retain every second node and test against
  // the omitted records. This is NOT an error bound for the production grid.
  const half=data.filter((_,index)=>Math.floor(index/6)%2===0);
  let maxError=0;
  for(let j=0;j<data.length/6;j++){
    const t=start+j*step;
    const point=satelliteOffset(data,id,t);
    assert.deepEqual(point,Array.from(data.subarray(6*j,6*j+3)));
    const distance=Math.hypot(...point);
    assert.ok(distance>moon.axisKm*.9&&distance<moon.axisKm*1.1);
    if(j%2){
      const estimate=satelliteOffset(half,id,t,2*step);
      maxError=Math.max(maxError,Math.hypot(...estimate.map((v,i)=>v-point[i])));
    }
  }
  for(const t of [0,end-start,(end-start)/2]){
    const path=orbitTrace(data,t,step,moon.axisKm);
    assert.ok(path.length>=90&&path.every(p=>Math.abs(p.length()-1)<.12),id);
    assert.ok(path.at(-1).distanceTo(path[0])<.1,id);
  }
  assert.throws(()=>satelliteOffset(data,id,end+1),RangeError);
  assert.ok(maxError/moon.axisKm<.003);
  console.log(id, data.length/6,'nodes; coarsened grid max residual',maxError.toFixed(3),'km');
}
assert.equal(bend(CRITICAL_B),Infinity);
let last=Infinity;
for(const b of [CRITICAL_B+.00001,5.21,5.5,6,7,10,25,50,120,999,2000]){
  const d=bend(b);
  assert.ok(d>0&&d<last);
  assert.ok(Math.abs(d-deflection(b,4096))<.00002);
  last=d;
}
assert.ok(Math.abs(bend(6)-1.71938831)<.00002);
assert.ok(Math.abs(bend(10000)*10000-4)<.002);
for(const mass of [40.7,66]){
  const rows=scaleRows(mass);
  assert.equal(rows.length,17);
  const {horizon,shadow,disk}=Object.fromEntries(rows.map(r=>[r.id,r]));
  assert.equal(horizon.a,radiusAU(mass));
  assert.equal(disk.a,3*horizon.a);assert.equal(disk.b,60*horizon.a);
  assert.ok(Math.abs(shadow.a/horizon.a-1.5*Math.sqrt(3))<1e-12);
  for(const limit of [5,50,1500,100000])for(const log of [true,false]){
    assert.equal(projectAU(limit,limit,log),1);
    assert.equal(projectAU(0,limit,log),0);
    for(const row of rows){
      const t=projectAU(row.a,limit,log);
      assert.ok(t>=0&&t<=1);
      if(row.b)assert.ok(projectAU(row.b,limit,log)>=t);
    }
  }
}
const read=link=>readViewFragment(link,[...ids,'ton-618'],limits);
const camera={yaw:-.34,pitch:.51,zoom:1.44};
for(const obj of [
  {mode:'overview',camera:{...camera,zoom:.35},scale:'observation',showLabels:true,showOrbits:false,belts:true},
  {mode:'focus',camera,selected:'earth',night:false,system:true,grid:true,standardLight:false},
  {mode:'focus',camera,selected:'ton-618',disk:false,grid:false,standardLight:false},
  {mode:'focus',camera,selected:'europa',grid:false,standardLight:true},
  {mode:'scale',chart:{log:false,mass:66,max:1500,selected:'disk'}}
]){
  const model={selected:undefined,...obj,epoch:start};
  assert.deepEqual(read(viewFragment(model)),model);
}
assert.equal(read('body/mercury?system=1').system,undefined);
assert.equal(read('scale?object=constructor&mass=NaN&range=-1').chart.selected,'horizon');
const light={width:2,height:1,data:Uint8Array.of(255,0,0,255,0,0,0,255)};
assert.equal(cityGlow(light,-90,0,1),0);
assert.ok(cityGlow(light,-90,0,-1)>1);
assert.equal(cityGlow(light,180,0,-1),cityGlow(light,-180,0,-1));
console.log('Passed satellite tracks, night lights, lens deflection, view links and scale ranges.');
