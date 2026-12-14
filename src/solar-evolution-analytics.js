import {sampleEvolution,stageStops,coolingDataEnd} from '../data/stellar-track.js';
import early from '../data/stellar-early.json' with {type:'json'};
import {fromEEP,fromProgress,lifeAt,clockRanges,clockText,numeric,clamp} from './solar-clock.js';
import {solarMetrics} from './solar-lab-tools.js';

export const metrics=[...solarMetrics,['已结晶质量','crystallizedFraction','%']];
export const quantity=(s,key)=>Number.isFinite(s[key])?s[key]*(key==='crystallizedFraction'?100:1):null;
export const formatQuantity=(s,[,key,unit])=>quantity(s,key)===null?'—':numeric(quantity(s,key))+' '+unit;
const ratio=(v,min,max)=>(v-min)/(max-min);
const log=Math.log10;
const pow=n=>'10'+String(n).replace(/[-0123456789]/g,d=>'⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(d)]);
const fix=n=>n.toFixed(2);

// Preserve native rows and the two distinct values at the model switch.
export function solarAnalyticsSeries(){
  const result={mist:[],bedard:[]};
  const edges=[...stageStops.slice(0,-1),coolingDataEnd];
  for(let i=1;i<edges.length;i++){
    const lo=edges[i-1],hi=edges[i],a=sampleEvolution(lo);
    const b=sampleEvolution(hi===stageStops[6]?hi-1e-12:hi);
    const rows=result[a.branch];
    if(!rows.length)rows.push(a);
    for(let node=Math.floor(a.modelIndex)+1;node<b.modelIndex;node++){
      const t=lo+(b.progress-lo)*ratio(node,a.modelIndex,b.modelIndex);
      rows.push(sampleEvolution(t));
    }
    rows.push(b);
  }
  return result;
}
let cached;
export function completeSeries(){
  if(cached)return cached;
  const {mist,bedard}=solarAnalyticsSeries();
  const pre=early.rows.map((_,i)=>lifeAt(fromEEP(i+early.firstEEP)));
  const current=s=>({...s,x:fromProgress(s.progress)});
  cached=[[...pre,...mist.map(current)],bedard.map(current)];
  return cached;
}
export function plotDomain(key){
  const linear=['massSolar','crystallizedFraction'].includes(key);
  const values=completeSeries().flat().map(s=>quantity(s,key)).filter(v=>v!==null);
  if(linear)return {lo:0,hi:key==='massSolar'?1.04:100,linear};
  return {lo:Math.floor(log(Math.min(...values))),hi:Math.ceil(log(Math.max(...values))),linear};
}
const ns='http://www.w3.org/2000/svg';
const line=(x,y,u,v,cls='graticule')=>`<path class="${cls}" d="M${x} ${y}L${u} ${v}"/>`;
const text=(x,y,s,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`;
const clockPosition=s=>s.branch==='mist'?.49*ratio(s.ageYears,...clockRanges.mist):.56+.44*ratio(log(s.coolingAgeYears),...clockRanges.bedard.map(log));

export function createPlot(host,{onSeek,hr=false,small=false,metric='radiusSolar'}){
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('role','slider');svg.setAttribute('tabindex','0');
  svg.setAttribute('aria-valuemin','0');svg.setAttribute('aria-valuemax','10');
  host.replaceChildren(svg);
  let key=hr?'luminositySolar':metric,clock=false,w,h,points,coords,last,guide,marker;
  function draw(){
    if(!host.clientWidth)return;
    w=host.clientWidth;h=host.clientHeight;
    const l=small?6:48,r=w-(small?6:23),t=small?8:14,b=h-(small?8:28);
    const X=v=>l+(r-l)*v,Y=v=>b-(b-t)*v;
    const {lo,hi,linear}=plotDomain(key),label=metrics.find(m=>m[1]===key);
    svg.setAttribute('aria-label',hr?'赫罗图，左右键调整演化时点':label[0]+'变化，左右键调整演化时点');
    svg.setAttribute('viewBox','0 0 '+w+' '+h);
    const temp=v=>X(ratio(log(v),log(130000),log(1300)));
    const y=v=>Y(ratio(linear?v:log(v),lo,hi));
    coords=s=>{
      const v=quantity(s,key);
      if(v===null||!s.dataAvailable)return null;
      return [hr?temp(s.tempK):X(clock?clockPosition(s):s.x/10),y(v),s.x];
    };
    let g='';
    if(!small){
      for(let i=0;i<=4;i++){
        const u=linear?hi*i/4:Math.round(lo+(hi-lo)*i/4),py=Y(ratio(u,lo,hi));
        g+=line(l,py,r,py)+text(l-8,py+3,linear?numeric(u,3):pow(u),'end');
      }
      if(hr){
        for(const v of (w<420?[100000,20000,5000,1500]:[100000,30000,10000,4000,1500])){
          const x=temp(v);g+=line(x,t,x,b)+text(x,b+18,v/1000+'k');
        }
        // Constant-radius loci from L/Lsun = (R/Rsun)^2 (T/5772 K)^4.
        for(const R of [.01,.1,1,10,100]){
          const low=Math.max(1300,5772*(10**lo/(R*R))**.25);
          const high=Math.min(130000,5772*(10**hi/(R*R))**.25);
          if(low<high)g+=line(temp(low),y(R*R*(low/5772)**4),temp(high),y(R*R*(high/5772)**4),'iso');
        }
      }else if(clock){
        for(const [k,s] of [[0,'0'],[.49,'114.65'],[.56,'0.021'],[1,'155.23']]){
          g+=line(X(k),t,X(k),b)+text(X(k),b+18,s,k===.49||k===1?'end':'start');
        }
        g+=text(X(.22),b+18,'星龄')+text(X(.79),b+18,'冷却');
      }else{
        const ticks=w>460?[[0,'诞生'],[2,'今日'],[4,'红巨星'],[6,'渐近巨星'],[8,'白矮星'],[10,'理论']]:[[0,'诞生'],[2,'今日'],[4,'红巨星'],[7,'抛射'],[9,'冷却']];
        for(const [k,label] of ticks)g+=line(X(k/10),t,X(k/10),b)+text(X(k/10),b+18,label);
      }
    }else for(const k of [.2,.5,.8])g+=line(l,Y(k),r,Y(k));
    points=[];
    for(const [i,series] of completeSeries().entries()){
      const ps=series.map(coords).filter(Boolean);
      points.push(...ps);
      if(ps.length)g+='<path class="track-'+i+'" d="'+ps.map(([x,y],j)=>(j?'L':'M')+fix(x)+' '+fix(y)).join('')+'"/>';
    }
    svg.innerHTML=g+'<line class="locator" y1="'+t+'" y2="'+b+'"/><g class="current"><circle r="8" opacity=".17"/><circle r="3.8" stroke="#fff2db" stroke-width="1.2"/></g>';
    guide=svg.querySelector('.locator');marker=svg.querySelector('.current');
    if(last)update(last);
  }
  function update(s){
    last=s;
    if(!coords||!host.clientWidth)return;
    const p=coords(s);
    guide.style.display=!p||hr?'none':'';
    marker.style.display=p?'':'none';
    if(p){
      guide.setAttribute('x1',p[0]);guide.setAttribute('x2',p[0]);
      marker.setAttribute('transform','translate('+p[0]+' '+p[1]+')');
    }
    svg.setAttribute('aria-valuenow',s.x);
    svg.setAttribute('aria-valuetext',s.name+' '+clockText(s)+' '+formatQuantity(s,metrics.find(m=>m[1]===key)));
  }
  function pick(e){
    const box=svg.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
    if(!points.length)return;
    // A quantity can be absent from the entire MIST interval (e.g. pressure).
    // A click in the empty region should not move to the other clock.
    if(!hr&&(x<points[0][0]-6||x>points.at(-1)[0]+6))return;
    let nearest,dist=Infinity;
    for(const [px,py,u] of points){
      const d=(px-x)**2+(hr ? 1 : clock ? .003 : 0)*(py-y)**2;
      if(d<dist){nearest=u;dist=d;}
    }
    if(nearest!=null)onSeek(nearest);
  }
  svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);pick(e);};
  svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))pick(e);};
  svg.onkeydown=e=>{
    const d=({ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1})[e.key];
    if(e.key==='Home'||e.key==='End'){e.preventDefault();onSeek(e.key==='Home'?0:10);return;}
    if(!d)return;e.preventDefault();onSeek(clamp(last.x+d*(e.shiftKey ? .2 : .015),0,10));
  };
  new ResizeObserver(draw).observe(host);
  draw();
  return {update,choose(next,age=false){key=next;clock=age;draw();}};
}
