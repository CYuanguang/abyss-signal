import {bs05Rows} from '../data/bs05-profile.js';
import {interiorBounds,profileSource,radialProfile} from '../data/solar-interior.js';
import {clamp,numeric} from './solar-clock.js';

const columns=[
  ['temperature','温度','K',2,1],
  ['density','密度','g/cm³',3,1],
  ['pressurePa','压强','Pa',4,.1]
];
const [r0,r1]=interiorBounds;

export function buildProfileProbe(host,pickRadius){
  host.innerHTML=`<div class="lab-heading"><h3>今日太阳的内部</h3>
    <select aria-label="径向剖面物理量">${columns.map(([k,n,u])=>`<option value="${k}">${n} · ${u}</option>`).join('')}</select>
    <button id="probe-jump">在今日剖面查看</button></div>
    <p>沿半径拖动，读取这一层的物理量。BS05(OP) 独立模型只描述今日太阳，纵轴按对数显示。</p>
    <div class="profile-grid"><div><div class="probe-plot"><svg aria-hidden="true"></svg></div>
      <label class="probe-range">取样位置 <output></output><input type="range" min="${r0}" max="${r1}" value="0.2" step="any" aria-label="取样位置"></label></div>
      <div class="probe-values"></div></div>
    <small>对 ${bs05Rows.length.toLocaleString('zh-CN')} 个质量壳层做线性插值，范围 ${r0}–${r1} R☉。 <a href="${profileSource}" target="_blank" rel="noreferrer">BS05(OP) 模型表 ↗</a></small>`;
  const find=s=>host.querySelector(s),slider=find('input'),axis=find('select'),svg=find('svg');
  let coords,r=.2;
  function draw(){
    const w=svg.clientWidth,h=svg.clientHeight;
    if(!w||!h)return;
    const [key,,,column,factor]=columns[axis.selectedIndex];
    const values=bs05Rows.map(row=>Math.log10(row[column]*factor));
    const lo=Math.floor(Math.min(...values)),hi=Math.ceil(Math.max(...values));
    const y=u=>12+(hi-u)*(h-42)/(hi-lo);
    const x=t=>46+(t-r0)*(w-62)/(r1-r0);
    const path=bs05Rows.map((row,i)=>(i?'L':'M')+x(row[1]).toFixed(2)+' '+y(values[i]).toFixed(2)).join('');
    let lines='';
    for(let i=lo;i<=hi;i+=Math.ceil((hi-lo)/4)){
      lines+=`<path d="M46 ${y(i)}H${w-16}" stroke="#2c3948"/><text x="4" y="${y(i)+4}">1e${i}</text>`;
    }
    for(let i=1;i<=4;i++)lines+=`<text x="${x(i/5)}" y="${h-9}" text-anchor="middle">${i/5} R☉</text>`;
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    svg.innerHTML=`<g fill="#aebdcf" font-size="11">${lines}</g><path fill="none" stroke="#ffab70" stroke-width="2" d="${path}"/>
      <line y1="8" y2="${h-28}" stroke="#f9dcc0" stroke-dasharray="3 3"/><circle r="4" fill="#fff2db"/>`;
    coords={x,y,key,w};change(r);
  }
  function change(t){
    r=clamp(t,r0,r1);slider.value=r;
    const s=radialProfile(r);
    find('output').textContent=numeric(r,5)+' R☉';
    slider.setAttribute('aria-valuetext',numeric(r,5)+' 个太阳半径');
    if(coords){
      const {x,y,key}=coords;
      for(const a of ['x1','x2'])find('line').setAttribute(a,x(r));
      find('circle').setAttribute('cx',x(r));find('circle').setAttribute('cy',y(Math.log10(s[key])));
    }
    find('.probe-values').innerHTML=[
      ['温度',s.temperature,' K'],['密度',s.density,' g/cm³'],['压强',s.pressurePa,' Pa'],
      ['包围质量',s.massFraction,' M☉'],['氢-1 质量分数',100*s.hydrogen,'%'],['氦-4 质量分数',100*s.helium4,'%']
    ].map(([n,v,u])=>`<div><span>${n}</span><strong>${numeric(v)}${u}</strong></div>`).join('');
  }
  function scrub(e){
    if(!coords)return;
    const u=(e.clientX-svg.getBoundingClientRect().left-46)/(coords.w-62);
    change(r0+u*(r1-r0));
  }
  slider.oninput=()=>change(+slider.value);
  axis.onchange=draw;
  svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);scrub(e);};
  svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))scrub(e);};
  find('#probe-jump').onclick=()=>pickRadius(r);
  new ResizeObserver(draw).observe(find('.probe-plot'));
  change(r);
  return {setRadius:change};
}
