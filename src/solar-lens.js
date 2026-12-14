import {icon} from './icons.js';
import {solarRadiusM,radialProfile} from '../data/solar-interior.js';
import {planetRadiiAU} from '../data/solar-evolution.js';
import {clamp,numeric} from './solar-clock.js';
import {createStellarDiagram} from './stellar-diagram.js';
import {createRadialView,layersOf} from './radial-view.js';
import {createMaterialView,materialFacts,isotopes} from './material-view.js';
import {auMeters,fieldInput,fieldLength,fieldUnits,fitFieldWidth} from './observation-scale.js';

const maxLog=Math.log10(50*auMeters);
const lensButtons=[['whole','sun','恒星外观'],['section','layers','结构剖面'],['orbits','orbit','轨道对照'],['bulk','scan','核心物质']];
const subLenses={bulk:'物质体积',ions:'离子',nucleus:'原子核'};
const btn=(id,symbol,name)=>`<button id="${id}" title="${name}" aria-label="${name}">${icon(symbol)}</button>`;
export const solarLens=`<div id="evo-visual-panel">
  <div class="lens-bar"><div role="group" aria-label="观察方式">
    ${lensButtons.map(([k,i,n])=>`<button data-view="${k}">${icon(i)}${n}</button>`).join('')}
  </div>${btn('evo-expand','expand','放大观测区')}</div>
  <div id="atlas-lens" tabindex="0" role="group" aria-label="太阳模型，方向键旋转外观，加减键缩放">
    <div id="star-art"></div><div id="radial-art" hidden></div><div id="material-art" hidden></div>
    <div id="frame-label" aria-hidden="true"></div>
  </div>
  <div class="zoom-tools">
    <button id="evo-spin" aria-pressed="false">${icon('orbit')}<span>自转</span></button>
    <span id="lens-hint"></span>
    <div>${btn('lens-out','minus','缩小')}<input type="range" id="lens-range" aria-label="放大倍率或物理视场" step="any">${btn('lens-in','plus','放大')}</div>
    <output id="lens-scale"></output>${btn('lens-reset','target','重置视角')}
  </div>
</div>`;
export const lensInspector=`<div id="layer-controls" hidden>
    <div class="inline-options"><button data-lens="section">全剖面</button><button data-lens="core">核心</button><button id="anchor-sun">锁定今日标尺</button></div>
    <div id="layer-list"></div><p id="layer-read"></p><dl class="lens-numbers" id="layer-numbers"></dl>
  </div>
  <div id="orbit-controls" hidden><h3 id="orbital-radius"></h3><div id="orbital-data"></div>
    <p>按今天的轨道半长轴画圆。恒星质量流失和潮汐会改变轨道，图中只比较尺寸。</p>
  </div>
  <div id="matter-controls" hidden>
    <div class="inline-options">${Object.entries(subLenses).map(([k,v])=>`<button data-lens="${k}">${v}</button>`).join('')}</div>
    <div class="matter-select">
      <select id="isotope" aria-label="查看核素"><option value="auto">主要核素</option>${Object.entries(isotopes).map(([id,m])=>`<option value="${id}">${m.name}</option>`).join('')}</select>
      <select id="matter-render" aria-label="物质画法"><option value="texture">密度纹理</option><option value="particles">粒子示意</option></select>
      <label><input type="checkbox" id="matter-electrons"> 电子背景</label>
    </div>
    <p id="micro-read"></p><dl class="lens-numbers" id="micro-numbers"></dl>
  </div>
  <form id="lens-exact" hidden><label for="field-value">视场宽</label><input id="field-value" type="number" required step="any" min="0" placeholder="输入宽度">
    <select id="field-unit" aria-label="长度单位">${fieldUnits.map(([unit])=>'<option>'+unit+'</option>').join('')}</select>
    <button type="submit">应用</button>
  </form>`;

export function createLens(root,{redraw,notify,syncProbe}){
  const q=s=>root.querySelector(s), host=q('#atlas-lens'), slider=q('#lens-range');
  let view,sample,kind,renderer,width,log,rotating=false,lastLayer;
  const star=createStellarDiagram(q('#star-art'));
  function inspect(r){
    view.probe=r;
    if(sample.x===2&&radialProfile(r))syncProbe(r);
    redraw();
  }
  const section=createRadialView(q('#radial-art'),{onPick:inspect});
  const matter=createMaterialView(q('#material-art'),{onZoom:amount=>adjust(-amount)});
  function choose(mode){
    view.mode=mode;view.zoom=1;view.reference='auto';rotating=false;
    if(mode==='whole'){view.yaw=.19;view.pitch=.23;}
    redraw();
  }
  for(const b of root.querySelectorAll('[data-view],[data-lens]'))b.onclick=()=>choose(b.dataset.view||b.dataset.lens);
  function exact(meters){
    if(!meters||meters<1e-15||meters>50*auMeters){notify('视场宽度应在 1 fm 到 50 AU 之间');return;}
    custom(Math.log10(meters));
  }
  function custom(value){
    view.log=clamp(value,-15,maxLog);view.mode='custom';view.reference='auto';redraw(true);
  }
  function zoom(value){
    view.zoom=clamp(value,.35,4);redraw(true);
  }
  function adjust(delta){
    if(kind==='whole'||kind==='orbits')zoom(view.zoom*10**delta);
    else custom(log-delta);
  }
  q('#anchor-sun').onclick=()=>{
    view.reference=view.reference==='sun'?'auto':'sun';view.mode='section';redraw();
  };
  q('#lens-exact').onsubmit=e=>{
    e.preventDefault();exact(fieldInput(q('#field-value').valueAsNumber,q('#field-unit').value));
  };
  q('#lens-reset').onclick=()=>{
    if(kind==='material')matter.setRotation(.47,.21);
    choose(kind==='material'?'bulk':kind);
  };
  q('#lens-in').onclick=()=>adjust(kind==='material'?.35:.12);
  q('#lens-out').onclick=()=>adjust(kind==='material'?-.35:-.12);
  slider.oninput=()=>kind==='whole'||kind==='orbits'?zoom(+slider.value):custom(-slider.value);
  q('#evo-spin').onclick=()=>{rotating=!rotating;redraw();};
  q('#layer-list').onclick=e=>{
    const b=e.target.closest('button');if(b)inspect(+b.dataset.position);
  };
  q('#isotope').onchange=e=>{view.species=e.target.value;choose('nucleus');};
  q('#matter-electrons').onchange=e=>{view.electrons=e.target.checked;redraw();};
  q('#matter-render').onchange=e=>{view.display=e.target.value;redraw();};

  const fingers=new Map();
  const distance=()=>{const [p,a]=fingers.values();return Math.hypot(p.clientX-a.clientX,p.clientY-a.clientY);};
  function rotate(dx,dy){
    rotating=false;view.yaw+=dx;view.pitch=clamp(view.pitch+dy,-1.5,1.5);
    redraw(true);
  }
  host.onpointerdown=e=>{
    if(kind==='material'||e.button!==0)return;
    fingers.set(e.pointerId,e);e.target.setPointerCapture(e.pointerId);
  };
  host.onpointermove=e=>{
    const prev=fingers.get(e.pointerId);
    if(!prev)return;
    const d0=fingers.size===2?distance():0;
    fingers.set(e.pointerId,e);
    if(d0>3&&distance()>3)adjust(Math.log10(distance()/d0));
    else if(fingers.size===1&&kind==='whole')rotate((e.clientX-prev.clientX)*.008,(e.clientY-prev.clientY)*.008);
  };
  host.onpointerup=host.onpointercancel=host.onlostpointercapture=e=>fingers.delete(e.pointerId);
  host.addEventListener('wheel',e=>{
    if(kind==='material'||e.ctrlKey||e.metaKey)return;
    e.preventDefault();adjust(-Math.sign(e.deltaY)*.064);
  },{passive:false});
  host.onkeydown=e=>{
    if(kind==='material'||e.ctrlKey||e.metaKey||e.altKey)return;
    if(['+','=','-'].includes(e.key))adjust(e.key==='-'?-.1:.1);
    else if(kind==='whole'&&e.key.startsWith('Arrow'))rotate(({ArrowLeft:-.12,ArrowRight:.12})[e.key]||0,({ArrowUp:-.12,ArrowDown:.12})[e.key]||0);
    else return;
    e.preventDefault();
  };
  function numbers(id,rows){
    const box=q(id);
    if(box.children.length!==rows.length)box.innerHTML=rows.map(()=>'<div><dt></dt><dd></dd></div>').join('');
    rows.forEach(([name,value],i)=>{
      const row=box.children[i];
      row.firstChild.textContent=name;row.lastChild.textContent=value;
    });
  }
  function layerPanel(s,v){
    const layers=layersOf(s);
    if(lastLayer!==layers){
      lastLayer=layers;
      q('#layer-list').innerHTML=layers.map(([label,r,color],i)=>`<button data-position="${(r+(layers[i-1]?.[1]||0))/2}"><i style="background:${color}"></i>${i+1} · ${label}</button>`).join('');
    }
    const r=v.probe,idx=layers.findIndex(([,end])=>r<=end);
    for(const [i,button] of [...q('#layer-list').children].entries())button.setAttribute('aria-pressed',r!==null&&i===idx);
    const f=s.x===2?radialProfile(r):null;
    q('#layer-read').textContent=r===null?'点选剖面或分层名称取样。各层边界为结构示意。':
      '距中心 '+numeric(100*r)+'% 半径 · '+(f?'今日 BS05 剖面参考值':s.x===2?'此处超出 BS05 径向表范围。':'仅今日太阳提供径向温度、密度和压强。');
    numbers('#layer-numbers',f?[
      ['局部温度',numeric(f.temperature)+' K'],['局部密度',numeric(f.density)+' g/cm³'],
      ['局部压强',numeric(f.pressurePa)+' Pa'],['内部质量',numeric(f.massFraction)+' M☉']
    ]:[
      ['恒星半径',numeric(s.radiusSolar)+' R☉'],['中心温度',numeric(s.coreTempK)+' K'],
      ['中心密度',numeric(s.coreDensity)+' g/cm³'],['表面重力',numeric(s.surfaceGravity)+' m/s²']
    ]);
  }
  function orbitPanel(radius){
    const au=radius/auMeters;
    q('#orbital-radius').textContent='光球半径 '+numeric(au)+' AU';
    q('#orbital-data').innerHTML=planetRadiiAU.map(([n,a,c])=>`<div><span style="color:${c}">${n}</span><span>${a} AU</span><span>${au>=a?'在光球内':'在光球外'}</span></div>`).join('');
  }
  function microPanel(s,v,options){
    const f=materialFacts(options),nuclear=f.mode==='nuclear';
    q('#isotope').value=v.species;
    q('#matter-electrons').checked=v.electrons;
    const texture=f.mode==='bulk'&&v.display==='texture';
    q('#matter-electrons').parentElement.hidden=nuclear||texture;
    q('#matter-render').value=v.display;
    q('#matter-render').hidden=f.mode!=='bulk';
    const mode=nuclear?'nucleus':f.mode;
    for(const b of root.querySelectorAll('#matter-controls [data-lens]'))b.setAttribute('aria-pressed',b.dataset.lens===mode);
    q('#micro-read').textContent=nuclear?
      `${f.speciesLabel} · ${f.protons} 个质子，${f.neutrons} 个中子。均方根电荷半径 ${f.rmsRadiusFm} fm。${f.colourKey}`:
      texture?'立方体标出核心取样范围，放大窗展示推测的物质纹理。切换到粒子示意可查看离子间距。':f.observation;
    numbers('#micro-numbers',[
      ['中心温度',numeric(s.coreTempK)+' K'],['中心密度',numeric(s.coreDensity)+' g/cm³'],
      ['平均离子间距',fieldLength(f.spacingM)],['电子数密度',numeric(f.electronDensity)+' m⁻³']
    ]);
  }
  function update(s,v,busy,playing){
    if(view!==v)matter.setRotation(v.spinX,v.spinY);
    view=v;sample=s;
    const w=host.clientWidth,h=host.clientHeight,radius=s.radiusSolar*solarRadiusM;
    const mode=s.dataAvailable?v.mode:'whole';
    switch(mode){
      case 'whole':width=null;break;
      case 'orbits':width=3.74*auMeters*Math.max(1,w/h)/v.zoom;break;
      case 'section':width=fitFieldWidth(v.reference==='sun'?solarRadiusM:radius,w,h);break;
      case 'core':width=fitFieldWidth(radius*layersOf(s)[0][1],w,h);break;
      case 'bulk':width=1;break;
      case 'ions':width=12*materialFacts({sample:s,stageIndex:s.stageIndex}).spacingM;break;
      case 'nucleus':width=10**-13.8;break;
      default:width=10**v.log;
    }
    log=width==null?null:Math.log10(width);
    kind=mode==='whole'||mode==='orbits'?mode:log<=3?'material':'section';
    const whole=kind==='whole',orbit=kind==='orbits',micro=kind==='material';
    host.dataset.kind=kind;host.tabIndex=micro?-1:0;
    q('#star-art').hidden=!whole;q('#material-art').hidden=!micro;q('#radial-art').hidden=whole||micro;
    q('#layer-controls').hidden=kind!=='section';q('#orbit-controls').hidden=!orbit;
    q('#matter-controls').hidden=!micro;q('#lens-exact').hidden=orbit||whole;
    q('#evo-spin').hidden=!whole;q('#evo-spin').setAttribute('aria-pressed',rotating);
    q('#frame-label').hidden=!whole;
    q('#frame-label').textContent=s.branch==='theory'?'理论示意':s.chapter===7?'星云示意 · 中心星已放大':'外观示意 · 自动取景';
    for(const b of root.querySelectorAll('[data-view]')){
      b.disabled=!s.dataAvailable&&b.dataset.view!=='whole';
      b.setAttribute('aria-pressed',b.dataset.view===(micro?'bulk':kind));
    }
    const locked=mode==='section'&&v.reference==='sun';
    q('#anchor-sun').setAttribute('aria-pressed',locked);
    q('#anchor-sun').textContent=locked?'解除今日标尺':'锁定今日标尺';
    for(const b of root.querySelectorAll('#layer-controls [data-lens]'))b.setAttribute('aria-pressed',!locked&&b.dataset.lens===mode);
    const magnify=whole||orbit;
    slider.min=magnify ? .35 : -maxLog;slider.max=magnify?4:15;slider.value=magnify?v.zoom:-log;
    const scale=whole?numeric(v.zoom,3)+'×':'宽 '+fieldLength(width);
    slider.setAttribute('aria-valuetext',scale);
    q('#lens-scale').textContent=scale;
    q('#lens-hint').textContent=locked?'已固定名义太阳半径比例':whole?'拖动旋转 · 滚轮缩放':orbit?'以今日轨道为参照':micro?'拖动旋转 · 滚轮跨尺度缩放':'点选取样 · 滚轮缩放';
    renderer=whole?star:micro?matter:section;
    if(whole)star.update(s,v,busy||playing,rotating);
    else{
      star.pause();
      if(micro){
        const options={sample:s,stageIndex:s.stageIndex,logMeters:log,species:v.species,electrons:v.electrons,display:v.display};
        matter.update(options);microPanel(s,v,options);
      }else{
        section.update({sample:s,radiusM:radius,widthM:width,orbit,probe:v.probe});
        if(orbit)orbitPanel(radius);else layerPanel(s,v);
      }
    }
    return {w,h,width,kind};
  }
  return {update,choose,exportPng:()=>renderer.exportPng(),saveRotation(){[view.spinX,view.spinY]=matter.getRotation();},pause(){star.pause();rotating=false;fingers.clear();}};
}
