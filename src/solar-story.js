import nodes from '../data/stellar-nodes.json' with {type:'json'};
import {sampleEvolution,stageStops,coolingDataEnd} from '../data/stellar-track.js';
import {structureLayers} from '../data/solar-interior.js';
import {seekSolarAge,earlySolarSample} from './solar-lab-tools.js';

const number = new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:4});
const fmt=n=>number.format(n);
const refLinks=[
  ['ESA / Gaia：太阳未来的赫罗图','https://www.esa.int/media/the-sun-s-future'],
  ['ESO：类太阳恒星的一生','https://www.eso.org/public/videos/eso1337a/'],
  ['内布拉斯加大学：恒星演化模拟器','https://astro.unl.edu/smartphone/StellarEvolution/'],
  ['MIST：轨迹节点定义','https://mist.science/README_tables.pdf#page=5'],
];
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
function age(s){
  const cooling=s.coolingAgeYears!=null;
  const n=cooling?s.coolingAgeYears:s.ageYears;
  const v=n>=1e8 ? fmt(n/1e8)+' 亿年' : n>=1e4 ? fmt(n/1e4)+' 万年' : fmt(n)+' 年';
  return (cooling?'模型冷却 ':'模型星龄 ')+v;
}
function iconFor(m){
  const i=m.sample?.stageIndex;
  let shape='';
  if(m.id==='birth')shape='<g transform="rotate(-16 52 38)"><ellipse cx="52" cy="38" rx="39" ry="12" fill="#916c54" opacity=".43"/><ellipse cx="52" cy="38" rx="32" ry="8.5" fill="none" stroke="#e3a46c" opacity=".75"/><ellipse cx="52" cy="38" rx="21" ry="5" fill="none" stroke="#f4bb83" opacity=".65"/></g><circle cx="52" cy="38" r="11" fill="#ffe1b1"/>';
  else if(m.id==='loss')shape='<ellipse cx="52" cy="37" rx="38" ry="21" fill="none" stroke="#8567af" stroke-width="5" opacity=".45" transform="rotate(-26 52 37)"/><ellipse cx="52" cy="37" rx="31" ry="18" fill="none" stroke="#8ac6c9" stroke-width="2" opacity=".8" transform="rotate(22 52 37)"/><circle cx="52" cy="37" r="6" fill="#ebf6ff"/>';
  else {
    const r={today:22,rgb:32,he:23,agb:34,hot:14,cool:14}[m.id];
    shape=structureLayers[i].slice().reverse().map(([,edge,color])=>'<circle cx="52" cy="37" r="'+(edge*r)+'" fill="'+color+'" stroke="#fce3c3" stroke-opacity=".6" stroke-width=".7"/>').join('');
    shape+='<path d="M9 37H95M52 3V71" fill="none" stroke="#eaf3ff" stroke-opacity=".15" stroke-dasharray="2 4"/>';
  }
  return '<svg class="moment-icon" viewBox="0 0 104 74" aria-hidden="true">'+shape+'</svg>';
}
export function mountSolarStory(root,{onSelect,onSameScale}){
  root.innerHTML='<div class="solar-section-head"><div><span class="mini-label">THE SUN IN EIGHT MOMENTS</span><h2>从原太阳到白矮星</h2><p>点选里程碑，查看相应的切面、赫罗图和模型读数。</p></div></div>'
    +'<div class="solar-moment-grid">'+solarMoments.map((m,i)=>'<button class="solar-moment" data-moment="'+m.id+'" type="button" aria-pressed="false"><span class="moment-step">'+String(i+1).padStart(2,'0')+'</span>'+iconFor(m)
      +'<strong>'+m.name+'</strong><small>'+m.desc+'</small><span class="moment-data">'+(m.sample?age(m.sample):'MIST 前主序数表')+'</span></button>').join('')+'</div>'
    +'<p class="solar-story-note">缩略图各自放大，不按比例；里程碑之间也不等时。下面的对数尺比较的是恒星直径，不含星云。</p>'
    +'<div class="story-scale"><div class="story-scale-header"><div><h3>现在的时点有多大？</h3><output id="story-size-label"></output></div><button id="story-same-scale" type="button" class="small-button">用今日太阳的标尺看切面</button></div>'
    +'<div class="story-numberline" aria-hidden="true"><i class="story-sun-position"></i><i class="story-model-position"></i></div><div class="story-ticks" aria-hidden="true"><span>0.01×</span><span>0.1×</span><span>1×（今日）</span><span>10×</span><span>100×</span><span>1,000×</span></div></div>'
    +'<details class="story-references"><summary>参考作品和站内数据</summary><p>采用 ESO 的阶段叙事、Gaia 的年龄与赫罗图联动，以及内布拉斯加大学模拟器的可点选探索方式。红巨星支顶端采用紧邻 EEP 605 前的 EEP 604，稳定氦燃烧取 MIST 的 EEP 631，渐近巨星取热脉冲段的最大半径节点。本站切面和图示重新绘制；数值继续使用 MIST 与 Bédard 模型，不从示意图量取。</p>'
    +'<div>'+refLinks.map(([label,url])=>'<a href="'+url+'" target="_blank" rel="noreferrer">'+label+' ↗</a>').join('')+'</div></details>';
  const status=root.querySelector('#story-size-label'), marker=root.querySelector('.story-model-position');
  const scale=root.querySelector('#story-same-scale'), byId=new Map(Array.from(root.querySelectorAll('[data-moment]'),b=>[b.dataset.moment,b]));
  const birth=byId.get('birth').querySelector('.moment-data');
  let activeId=null;
  root.addEventListener('click',e=>{
    if(e.target.closest('#story-same-scale')){onSameScale();return;}
    const b=e.target.closest('[data-moment]');
    if(b)onSelect(solarMoments.find(m=>m.id===b.dataset.moment));
  });
  return {
    setEarly(data){
      const first=earlySolarSample(data,0);
      if(first)birth.textContent=age(first);
    },
    update(sample){
      const shown=sample.progress===0?1:sample.radiusSolar;
      const pos=logDiameterPosition(shown);
      marker.hidden=pos===null;
      if(pos!==null)marker.style.left=pos+'%';
      scale.disabled=pos===null;
      const line=pos===null?'没有可比较的直径数据':fmt(shown)+' 倍今日名义太阳直径';
      if(status.textContent!==line)status.textContent=line;
      let selected=null;
      if(sample.stageIndex===7&&sample.dataAvailable)selected='cool';
      else if(sample.dataAvailable) selected=solarMoments.find(m=>m.sample?.stageIndex===sample.stageIndex)?.id??null;
      if(activeId!==selected){
        byId.get(activeId)?.setAttribute('aria-pressed','false');
        byId.get(selected)?.setAttribute('aria-pressed','true');
        activeId=selected;
      }
    },
  };
}
