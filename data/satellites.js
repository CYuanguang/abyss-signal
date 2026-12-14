import { bodyById } from './bodies.js';
import { limits } from './ephemeris.js';

// Volume-equivalent mean radius (km), mean semi-major axis (km), bulk density (g/cm³).
// https://ssd.jpl.nasa.gov/sats/phys_par/ and https://ssd.jpl.nasa.gov/sats/elem/
const records=[
  ['moon','月球','Moon','earth',1737.4,384400,3.344,2048,'月面上较暗的月海是古老的熔岩平原。转动月球，比较正面与背面的撞击坑。'],
  ['io','木卫一','Io','jupiter',1821.49,421800,3.5276,4096,'木星的潮汐作用使内部持续受热，火山沉积物在表面留下多种色彩。'],
  ['europa','木卫二','Europa','jupiter',1560.8,671100,3.013,4096,'长条状裂纹交错穿过冰壳。冰层下方可能存在液态海洋。'],
  ['ganymede','木卫三','Ganymede','jupiter',2631.2,1070400,1.9416,2048,'太阳系最大的卫星。明亮的沟槽地形与较暗的古老区域相邻。'],
  ['callisto','木卫四','Callisto','jupiter',2410.3,1882700,1.834,2048,'较暗的冰岩表面布满撞击坑，大型撞击盆地周围可见同心环。'],
  ['enceladus','土卫二','Enceladus','saturn',252.1,238400,1.6097,4096,'南极的平行裂隙会喷出冰粒与水蒸气，为土星 E 环补充物质。'],
  ['rhea','土卫五','Rhea','saturn',763.5,527200,1.2372,4096,'土星第二大卫星。浅色冰崖和密集的撞击坑记录了表面变化。'],
  ['titan','土卫六','Titan','saturn',2574.76,1221900,1.8814,4096,'浓密的含氮大气笼罩着土卫六，极区分布液态甲烷与乙烷形成的湖海。'],
  ['titania','天卫三','Titania','uranus',788.9,436298,1.653,2048,'天王星最大的卫星。旅行者 2 号拍到了长峡谷和冰质断崖。'],
  ['oberon','天卫四','Oberon','uranus',761.4,583511,1.664,2048,'位于天王星五颗主要卫星的最外侧，表面留有众多撞击坑。'],
  ['triton','海卫一','Triton','neptune',1352.6,354800,2.0649,4096,'这颗卫星沿逆行轨道绕海王星运行。旅行者 2 号在南半球观测到了喷流。']
];
// JPL satellite GM in km³/s². Divide by G with units converted to 10²⁴ kg.
const gm={moon:4902.800,io:5959.91547,europa:3202.71210,ganymede:9887.83275,callisto:7179.28340,
  enceladus:7.21037,rhea:153.94175,titan:8978.13710,titania:226.9,oberon:205.3,triton:1428.49546};
const G=6.67430e-11;
export const satelliteSources=['https://ssd.jpl.nasa.gov/sats/phys_par/','https://ssd.jpl.nasa.gov/sats/elem/','https://ssd.jpl.nasa.gov/horizons/'];
export const satellites=records.map(([id,name,en,parent,r,a,density,width,description])=>{
  const moon=id==='moon', prefix='./assets/maps/'+id+'-';
  const low=moon?prefix+'lroc.jpg':prefix+'low.webp', high=moon?low:prefix+'high.webp';
  return {id,name,en,parent,diameterKm:2*r,axisKm:a,mass24:gm[id]*1e-15/G,density,description,
    type:bodyById[parent].name+'的卫星',thumbnail:low,aliases:moon?['月亮','Luna']:[],
    texture:{low,medium:low,high,lowWidth:moon?2048:512,mediumWidth:moon?2048:512,width,height:width/2,
      source:moon?'https://svs.gsfc.nasa.gov/4720/':'https://science.nasa.gov/resource/'+id+'-3d-model/',
      credit:moon?'NASA / GSFC / Arizona State University · LRO WAC 与 LOLA':'NASA Science · '+en+' 3D Model'}};
});
export const moons=Object.fromEntries(satellites.map(b=>[b.id,b]));
export const stepMs=id=>(id==='moon'?12:3)*3600000;
const recordsFor=new Map(), waiting=new Map();
export function satelliteOffset(data,id,epoch,dt=stepMs(id)) {
  const end=(limits.end-limits.start)/dt;
  if(data.length!==6*(end+1)||!Number.isFinite(epoch)||epoch<limits.start||epoch>limits.end) throw RangeError('卫星星历超出范围');
  // Fifth-degree Hermite using 3 consecutive position and velocity nodes.
  const f=(epoch-limits.start)/dt, k=Math.min(end-2,Math.max(0,Math.floor(f)-1)), x=f-k;
  const values=[0,0,0],weights=[(x-1)*(x-2)/2,x*(2-x),x*(x-1)/2];
  for(let j=0;j<3;j++){
    const i=(k+j)*6, u=x-j, w=weights[j]**2;
    for(let axis=0;axis<3;axis++)values[axis]+=w*((1-3*(j-1)*u)*data[i+axis]+u*dt/1000*data[i+axis+3]);
  }
  return values;
}
export function getOffsets(id,refresh) {
  if(recordsFor.has(id))return recordsFor.get(id);
  // A profile and a scene can ask for the same pending file in either order.
  if(!waiting.has(id)){
    waiting.set(id,new Set());
    fetch(new URL('./moons/'+id+'.bin',import.meta.url)).then(async r=>{
      if(!r.ok)throw Error(id);
      const data=new Float32Array(await r.arrayBuffer());
      satelliteOffset(data,id,limits.start);
      recordsFor.set(id,data);
    }).catch(()=>recordsFor.set(id,false)).finally(()=>{
      const subscribers=waiting.get(id);
      waiting.delete(id);
      for(const fn of subscribers)fn();
    });
  }
  if(refresh)waiting.get(id).add(refresh);
  return null;
}
