import early from '../data/stellar-early.json' with {type:'json'};
import grid from '../data/stellar-nodes.json' with {type:'json'};
import {mistFromRow,sampleEvolution,coolingDataEnd,stageStops} from '../data/stellar-track.js';
import {chapters} from '../data/solar-evolution.js';
import {solarMoments} from './solar-story.js';
import {solarRanges,seekSolarAge,stellarCSV} from './solar-lab-tools.js';

export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const landmark=id=>solarMoments.find(m=>m.id===id).t;
const todayEEP=sampleEvolution(0).modelIndex;
const young=[[0,early.firstEEP],[1,early.zamsEEP],[2,todayEEP]];
// Map between a nonuniform chapter ruler and the original post-present
// model coordinate. Keep explicit knots at each table / phase boundary.
const later=[
  [2,0],[2.8,stageStops[1]],[3,.196],[3.28,stageStops[2]],
  [4,landmark('rgb')],[4.21,stageStops[3]],[5,landmark('he')],
  [5.35,stageStops[4]],[6,landmark('agb')],[6.34,stageStops[5]],[7,.72],
  [8,stageStops[6]],[8.67,stageStops[7]],[9,.934],[9.68,coolingDataEnd],[10,1]
];
function map(knots,v,j=0) {
  const end=knots.findIndex(point=>point[j]>=v);
  if(end<0)return knots.at(-1)[1-j];
  const b=knots[end];
  if(!end||b[j]===v)return b[1-j];
  const a=knots[end-1];
  return a[1-j]+(v-a[j])/(b[j]-a[j])*(b[1-j]-a[1-j]);
}
export const fromProgress=t=>map(later,t,1);
export const fromEEP=n=>map(young,n,1);
export const lastMeasured=fromProgress(coolingDataEnd);
export const clockRanges={mist:[early.rows[0][0],solarRanges.mist[1]],bedard:solarRanges.bedard};
export const sourceCSV=()=>stellarCSV(early);

function beforeToday(x){
  const eep=map(young,x),i=Math.floor(eep),u=eep-i;
  const row=n=>n<grid.metadata.firstEEP?early.rows[n-early.firstEEP]:grid.mist[n-grid.metadata.firstEEP];
  const a=row(i),b=row(i+1);
  const values=a.map((v,j)=>v+(b[j]-v)*u);
  return {...mistFromRow(values,eep),progress:null,stageIndex:0,fraction:0,preMS:eep<early.zamsEEP};
}
export function lifeAt(position){
  const x=Number.isFinite(position)?clamp(position,0,10):2;
  const s=x<2?beforeToday(x):sampleEvolution(map(later,x));
  const chapter=!s.dataAvailable?10:x<1?0:x<2?1:2+s.stageIndex;
  // Show the current evolutionary phase at intermediate times. Only a
  // single instant is labelled as the present.
  const name=x>1&&x<2?'年轻主序星':x>2&&chapter===2?'主序星':chapters[chapter].name;
  return {...s,x,name,chapter,stageIndex:!s.dataAvailable?8:s.stageIndex};
}

export function locateAge(branch,years){
  const range=Object.hasOwn(clockRanges,branch)&&clockRanges[branch];
  if(!range||!Number.isFinite(years)||years<range[0]||years>range[1])return null;
  if(branch==='mist'&&years===range[0])return 0;
  if(branch==='mist'&&years<solarRanges.mist[0]){
    let lo=0,hi=2;
    for(let i=0;i<50;i++){
      const mid=(lo+hi)/2;
      if(lifeAt(mid).ageYears<years)lo=mid;else hi=mid;
    }
    return (lo+hi)/2;
  }
  const t=seekSolarAge(branch,years);
  return t===null?null:fromProgress(t);
}

const formats=new Map();
export function numeric(n,digits=4){
  if(!Number.isFinite(n))return '—';
  if(n!==0&&(Math.abs(n)<.001||Math.abs(n)>=1e7))return n.toExponential(digits-1).replace('e+','e');
  if(!formats.has(digits))formats.set(digits,new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:digits}));
  return formats.get(digits).format(n);
}
export function duration(y,d=5){
  if(!Number.isFinite(y))return '未定';
  return y>=1e8?numeric(y/1e8,d)+' 亿年':y>=1e4?numeric(y/1e4,d)+' 万年':numeric(y,d)+' 年';
}
export function clockText(s,d=5){
  return !s.dataAvailable?'时间未知':s.branch==='bedard'?'冷却 '+duration(s.coolingAgeYears,d):'星龄 '+duration(s.ageYears,d);
}

export const lenses=['whole','section','orbits','core','bulk','ions','nucleus','custom'];
const isotopes=['auto','H1','He4','C12','O16'];
const axes=['auto','sun','orbit'];
const maxLog=Math.log10(50*149597870700);
const bounded=(s,lo,hi,def)=>s!==null&&s.trim()!==''&&Number.isFinite(+s)&&+s>=lo&&+s<=hi?+s:def;
export function readSolarLink(hash){
  const args=new URLSearchParams(hash.split('?')[1]);
  const id=chapters.find(c=>c.id===args.get('stage'));
  const legacy=bounded(args.get('t'),0,1,null);
  const x=bounded(args.get('at'),0,10,id?.index??(legacy===null?2:fromProgress(legacy)));
  const lens=args.get('lens');
  let mode=lenses.includes(lens)?lens:'whole';
  if(mode==='whole'&&args.get('physical')==='1')mode='section';
  const log=bounded(args.get('scale'),-15,maxLog,null);
  if(mode==='custom'&&log===null)mode='section';
  return {x,mode,log,pin:bounded(args.get('pin'),0,10,2),probe:bounded(args.get('probe'),0,1,null),
    species:isotopes.includes(args.get('nucleus'))?args.get('nucleus'):'auto',electrons:args.get('electrons')!=='0',
    display:args.get('matter')==='particles'?'particles':'texture',
    reference:axes.includes(args.get('ref'))?args.get('ref'):'auto',
    yaw:bounded(args.get('yaw'),-Math.PI,Math.PI,.19),pitch:bounded(args.get('pitch'),-1.5,1.5,.23),
    spinX:bounded(args.get('spinX'),-Math.PI,Math.PI,.47),spinY:bounded(args.get('spinY'),-1.5,1.5,.21),
    zoom:bounded(args.get('zoom'),.35,4,1)};
}
export function solarLink(v){
  const p=new URLSearchParams({at:v.x,lens:v.mode});
  if(v.mode==='custom')p.set('scale',v.log);
  if(v.probe!=null)p.set('probe',v.probe);
  if(v.pin!==2)p.set('pin',v.pin);
  if(v.species!=='auto')p.set('nucleus',v.species);
  if(!v.electrons)p.set('electrons','0');
  if(v.display==='particles')p.set('matter','particles');
  if(v.reference!=='auto')p.set('ref',v.reference);
  if(v.mode==='whole'){
    p.set('yaw',Math.atan2(Math.sin(v.yaw),Math.cos(v.yaw)));
    p.set('pitch',v.pitch);
  }
  if(v.mode==='whole'||v.mode==='orbits')p.set('zoom',v.zoom);
  if(['bulk','ions','nucleus'].includes(v.mode)||v.mode==='custom'&&v.log<=3){
    p.set('spinX',Math.atan2(Math.sin(v.spinX),Math.cos(v.spinX)));
    p.set('spinY',v.spinY);
  }
  return '#evolution?'+p;
}
