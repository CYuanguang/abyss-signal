// Decoded inputs are shared across WebGL views and the software fallback.
import { loadEarthRelief } from './earth-relief.js';
import { loadEarthBiomes } from './earth-biome.js';

function decodeLand(buffer) {
  if(buffer.byteLength<20) throw new Error('Incomplete coastline');
  const header=new DataView(buffer), magic=header.getUint32(0);
  if(magic!==0x454c3031 && magic!==0x454c3032) throw new Error('Unknown coastline format');
  const fine=magic===0x454c3032, ArrayType=fine?Int32Array:Int16Array;
  const [vertices,indices,rings,points]=[4,8,12,16].map(i=>header.getUint32(i,true));
  const pairBytes=2*ArrayType.BYTES_PER_ELEMENT;
  if(buffer.byteLength!==20+(vertices+points)*pairBytes+4*(indices+rings)) throw new Error('Incomplete coastline');
  let offset=20;
  const coordinates=new ArrayType(buffer,offset,vertices*2); offset+=vertices*pairBytes;
  const triangles=new Uint32Array(buffer,offset,indices); offset+=indices*4;
  const lengths=new Uint32Array(buffer,offset,rings); offset+=rings*4;
  const coast=new ArrayType(buffer,offset,points*2);
  return {coordinates,triangles,lengths,coast,scale:fine?10000:100,rowsPerDegree:fine?80:12};
}

function indexCoast(data) {
  const {coast,lengths,scale,rowsPerDegree}=data;
  const rows=Array.from({length:180*rowsPerDegree},()=>[]);
  for(let r=0,start=0;r<lengths.length;r++) {
    const end=start+lengths[r]*2;
    for(let j=start,k=end-2;j<end;k=j,j+=2) {
      const x0=coast[k]/scale,x1=coast[j]/scale,y0=coast[k+1]/scale,y1=coast[j+1]/scale;
      const first=Math.max(0,Math.ceil((Math.min(y0,y1)+90)*rowsPerDegree-.5));
      const last=Math.min(rows.length,Math.ceil((Math.max(y0,y1)+90)*rowsPerDegree-.5));
      for(let row=first;row<last;row++) {
        const latitude=(row+.5)/rowsPerDegree-90;
        rows[row].push(x0+(x1-x0)*(latitude-y0)/(y1-y0));
      }
    }
    start=end;
  }
  return rows.map(row=>Float32Array.from(row.sort((a,b)=>a-b)));
}

export function isLand(data,lon,lat) {
  if(!data) return false;
  data.rows??=indexCoast(data);
  const rows=data.rows, row=rows[Math.max(0,Math.min(rows.length-1,Math.floor((lat+90)*data.rowsPerDegree)))];
  let lo=0,hi=row.length;
  while(lo<hi) {
    const mid=(lo+hi)>>>1;
    if(row[mid]<=lon)lo=mid+1; else hi=mid;
  }
  return (lo&1)!==0;
}

function asset(load) {
  let value, pending, retryAfter=0;
  const listeners=new Set();
  return {
    get value(){return value;},
    request(invalidate) {
      if(value||Date.now()<retryAfter) return;
      if(invalidate) listeners.add(invalidate);
      if(!pending) pending=load().then(result=>{
        value=result;
        for(const notify of listeners) notify();
      }).catch(error=>{
        console.warn('地球地理数据载入失败',error);retryAfter=Date.now()+20000;
      }).finally(()=>{pending=null;listeners.clear();});
      return pending;
    }
  };
}
const landAsset=name=>asset(async()=>{
  const response=await fetch(new URL('../data/'+name,import.meta.url));
  if(!response.ok) throw new Error(name+' HTTP '+response.status);
  return decodeLand(await response.arrayBuffer());
});
const coast=landAsset('earth-land.bin'),fineCoast=landAsset('earth-land-hd.bin');
const biomes=asset(loadEarthBiomes);
const relief=Object.fromEntries(['base','medium','detail'].map(level=>[level,asset(()=>loadEarthRelief(level))]));

export function geography(invalidate,{radiusPx=0,highDetail=false,maxTextureSize=8192}={}) {
  const detailed=radiusPx>140;
  const want=radiusPx>(highDetail?520:750) && maxTextureSize>=7200 ? 'detail' :
             radiusPx>145 && maxTextureSize>=3600 ? 'medium' : 'base';
  coast.request(invalidate);
  if(detailed) fineCoast.request(invalidate);
  relief.base.request(invalidate);
  if(want!=='base') relief[want].request(invalidate);
  biomes.request(invalidate);
  const highResolutionCoast=detailed && fineCoast.value;
  const heights=relief[want].value || (want==='detail' && relief.medium.value) || relief.base.value;
  return {land:highResolutionCoast || coast.value,heights,biomes:biomes.value,
    info:{earthHdCoast:Boolean(highResolutionCoast),earthReliefWidth:heights?.width || 0}};
}
