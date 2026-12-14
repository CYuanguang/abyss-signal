import nodes from '../data/stellar-nodes.json' with {type:'json'};
import {sampleEvolution,stageStops,coolingDataEnd} from '../data/stellar-track.js';
import {seekSolarAge} from './solar-lab-tools.js';

function radiusPeak(lo,hi) {
  const i=nodes.metadata.firstEEP;
  const row=nodes.mist.slice(lo-i,hi-i).reduce((a,b)=>a[3]>=b[3]?a:b);
  return seekSolarAge('mist',row[0]);
}
export const solarMoments=Object.freeze([
  {id:'birth', name:'原太阳', desc:'原太阳收缩，尚未进入稳定的核心氢聚变。'},
  {id:'today', name:'今日太阳', t:0, desc:'氢在核心融合，太阳仍处于主序。'},
  {id:'rgb', name:'红巨星支顶端附近', t:seekSolarAge('mist',nodes.mist[604-nodes.metadata.firstEEP][0]), desc:'氢在壳层燃烧，外包层大幅膨胀。'},
  {id:'he', name:'核心氦燃烧', t:seekSolarAge('mist',nodes.mist[631-nodes.metadata.firstEEP][0]), desc:'核心进入稳定氦燃烧，外包层较峰值收缩。'},
  {id:'agb', name:'渐近巨星最大半径', t:radiusPeak(808,1409), desc:'双燃烧壳推动演化，恒星大量失去物质。'},
  {id:'loss', name:'包层抛射', t:stageStops[5], desc:'抛出的气体可能发亮，星云与恒星不共用一个直径。'},
  {id:'hot', name:'热白矮星', t:stageStops[6], desc:'只剩致密核心，已无持续核聚变。'},
  {id:'cool', name:'冷白矮星', t:coolingDataEnd, desc:'白矮星持续冷却；模型以外不外推成黑矮星日期。'},
].map(m=>Object.freeze({...m,sample:m.t==null?null:sampleEvolution(m.t)})));

const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function logDiameterPosition(solarRadii){
  return Number.isFinite(solarRadii)&&solarRadii>0 ? clamp((Math.log10(solarRadii)+2)/5*100,0,100) : null;
}
