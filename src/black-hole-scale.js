import { bodies } from '../data/bodies.js';
import { radiusAU } from '../data/black-hole.js';
import { INNER, OUTER } from './black-hole-emission.js';
import { CRITICAL_B } from './black-hole-rays.js';
import { AU, semiMajor } from './space-math.js';

const levels=[5,50,1500,100000];
const fmt=x=>Number(x.toPrecision(4)).toLocaleString('zh-CN',{maximumSignificantDigits:4});
export function scaleRows(mass=40.7){
  const rg=radiusAU(mass)/2;
  return [
    {id:'sun',name:'太阳半径',a:bodies[0].diameterKm/2/AU,detail:'采用太阳的参考半径。所有读数均为从中心向一侧量取的距离。'},
    ...bodies.slice(1).map((b,i)=>({id:b.id,name:b.name+'轨道',a:semiMajor[i+1],detail:'用轨道半长轴表示典型日心距离。椭圆轨道上的瞬时距离会随日期变化。'})),
    {id:'asteroids',name:'小行星带',a:2.1,b:3.3,detail:'火星与木星轨道之间的主带。图中选用典型范围，实际分布和共振空隙更复杂。'},
    {id:'kuiper',name:'柯伊伯带',a:30,b:50,detail:'海王星轨道附近开始的主带，包含许多小型冰质天体。'},
    {id:'scattered',name:'离散盘',a:45,b:1000,detail:'与柯伊伯带外部重叠，起点为示意。部分高偏心率轨道延伸至约 1,000 AU 以外。'},
    {id:'oort-in',name:'奥尔特云内缘',a:2000,b:5000,detail:'推测的内边界范围。奥尔特云尚未被直接成像，估计因模型而异。'},
    {id:'oort-out',name:'奥尔特云外缘',a:10000,b:100000,detail:'推测的外边界可能远达约 10 万天文单位，图中带宽表达估计的不确定性。'},
    {id:'horizon',name:'事件视界',a:2*rg,black:true,detail:'无自旋模型的视界半径为 2 GM/c²。轨道和黑洞放在同一把尺上，两个系统实际相距遥远。'},
    {id:'shadow',name:'临界阴影',a:CRITICAL_B*rg,black:true,detail:'远处观察者像面上的临界碰撞参数为 3√3 GM/c²，约为视界半径的 2.60 倍。它描述光的捕获边界。'},
    {id:'disk',name:'吸积盘模型',a:INNER*rg,b:OUTER*rg,black:true,detail:'模型发光区从 6 延伸到 120 GM/c²。外端是绘制截断值，真实吸积盘的大小尚未确定。'}
  ].sort((a,b)=>Number(!!a.black)-Number(!!b.black)||a.a-b.a);
}
export function projectAU(x,max,log){
  const min=.001;
  return Math.max(0,Math.min(1,log?Math.log(x/min)/Math.log(max/min):x/max));
}
export function createScalePane(el,onVisit,initial={}){
  let log=initial.log??true,max=initial.max??100000,mass=initial.mass??40.7,selected=initial.selected??'horizon';
  el.innerHTML=`<div class="scale-controls">
    <div><h2>太阳系与 TON 618</h2><p>以各自中心为起点，比较单侧距离。1 AU 约为 1.496 亿千米。</p></div>
    <div class="segments"><button data-format="log">对数</button><button data-format="linear">线性</button></div>
    <select aria-label="尺度范围" id="scale-level"><option value="100000">全貌 · 10 万 AU</option><option value="1500">离散盘 · 1,500 AU</option><option value="50">行星区 · 50 AU</option><option value="5">内太阳系 · 5 AU</option></select>
    <select aria-label="TON 618 光谱质量估值" id="scale-mass"><option value="40.7">407 亿太阳质量</option><option value="66">660 亿太阳质量</option></select>
  </div>
  <div class="scale-layout"><div class="scale-plot panel"><div class="axis-title"><span>天体与区域</span><span id="au-axis"></span><span>距离 / AU</span></div><div id="au-rows"></div></div>
  <aside class="scale-readout panel">
    <div id="scale-inspect" aria-live="polite"></div>
    <button class="main-button" id="visit-scaled"></button>
    <p>浅蓝表示太阳系，橙色表示 TON 618。圆点对应单一参考值，色带表示区间，箭头指向视野以外。</p>
    <details><summary>数据与假设</summary><p>轨道与天体尺度取近似值。两项光谱质量估值均按无自旋模型换算。质量切换只影响本图，三维近观仍用 407 亿太阳质量。</p>
      <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html" target="_blank" rel="noreferrer">JPL 行星轨道 ↗</a>
      <a href="https://science.nasa.gov/solar-system/kuiper-belt/facts/" target="_blank" rel="noreferrer">NASA 柯伊伯带与离散盘 ↗</a>
      <a href="https://science.nasa.gov/solar-system/oort-cloud/facts/" target="_blank" rel="noreferrer">NASA 奥尔特云 ↗</a>
      <a href="https://arxiv.org/abs/1903.08830" target="_blank" rel="noreferrer">Ge 等（2019）↗</a>
      <a href="https://arxiv.org/abs/astro-ph/0406559" target="_blank" rel="noreferrer">Shemmer 等（2004）↗</a>
    </details>
  </aside></div>`;
  const q=s=>el.querySelector(s);
  function inspect(){
    const row=scaleRows(mass).find(r=>r.id===selected);
    for(const b of el.querySelectorAll('[data-object]'))b.setAttribute('aria-pressed',String(b.dataset.object===selected));
    const name=(row.black?'TON 618 · ':'')+row.name;
    const value=fmt(row.a)+(row.b?' – '+fmt(row.b):'');
    const comparison=fmt(row.a/30.07)+(row.b?' – '+fmt(row.b/30.07):'');
    q('#scale-inspect').innerHTML=`<h3>${name}</h3><strong>${value} AU</strong>
      <p>约为海王星轨道半长轴的 ${comparison} 倍。</p><p>${row.detail}</p>`;
    const target=row.black?'ton-618':bodies.some(b=>b.id===row.id)?row.id:'overview';
    q('#visit-scaled').textContent=row.black?'观测 TON 618':target==='overview'?'查看区域分布':'观测'+bodies.find(b=>b.id===row.id).name;
    q('#visit-scaled').onclick=()=>onVisit(target,row.id);
  }
  function draw(){
    q('#scale-level').value=String(max);q('#scale-mass').value=String(mass);
    for(const b of el.querySelectorAll('[data-format]'))b.setAttribute('aria-pressed',String((b.dataset.format==='log')===log));
    const pos=x=>100*projectAU(x,max,log)+'%';
    const ticks=log?[.001,.01,.1,1,10,100,1000,10000,100000].filter(x=>x<=max):Array.from({length:6},(_,i)=>max*i/5);
    if(ticks.at(-1)!==max){if(projectAU(ticks.at(-1),max,log)>.91)ticks.pop();ticks.push(max);}
    q('#au-axis').innerHTML=ticks.map((x,i)=>`<i style="left:${pos(x)}" class="${i%2?'minor':''}">${x>=10000?x/10000+'万':x}</i>`).join('');
    const grid=ticks.map(x=>`<i style="left:${pos(x)}"></i>`).join('');
    q('#au-rows').innerHTML=scaleRows(mass).map(r=>{
      const start=projectAU(r.a,max,log),end=projectAU(r.b||r.a,max,log);
      return `<button data-object="${r.id}" class="au-row${r.black?' bh':''}"><span>${r.name}</span>
      <span class="au-path">${grid}<span class="${r.a>max?'beyond':r.b?'interval':'point'}" style="left:${100*start}%;width:${100*(end-start)}%"></span></span>
      <span>${fmt(r.a)}${r.b?'–'+fmt(r.b):''}</span></button>`;
    }).join('');
    inspect();
  }
  q('#scale-level').onchange=e=>{max=Number(e.target.value);draw();};
  q('#scale-mass').onchange=e=>{mass=Number(e.target.value);draw();};
  el.onclick=e=>{
    const b=e.target.closest('button');
    if(b?.dataset.format){log=b.dataset.format==='log';draw();}
    if(b?.dataset.object){selected=b.dataset.object;inspect();}
  };
  draw();
  return ()=>({log,max,mass,selected});
}
export function parseScale(params) {
  const max=Number(params.get('range')), selected=params.get('object');
  return {log:params.get('axis')!=='linear',mass:params.get('mass')==='66'?66:40.7,
    max:levels.includes(max)?max:100000,selected:scaleRows().some(r=>r.id===selected)?selected:'horizon'};
}
