import {sampleEvolution, stageStops, coolingDataEnd, trackSources} from '../data/stellar-track.js';

const STAGES=['当前太阳','亚巨星','红巨星','核心氦燃烧','渐近巨星支','后渐近巨星支','热白矮星','冷白矮星','理论黑矮星'];
const METRICS=[
 {key:'luminositySolar',name:'辐射光度',unit:'L☉',log:true},
 {key:'tempK',name:'表面有效温度',unit:'K',log:true},
 {key:'radiusSolar',name:'半径',unit:'R☉',log:true},
 {key:'massSolar',name:'质量',unit:'M☉',log:false},
 {key:'coreTempK',name:'中心温度',unit:'K',log:true},
 {key:'coreDensity',name:'中心密度',unit:'g/cm³',log:true},
 {key:'surfaceGravity',name:'表面重力',unit:'m/s²',log:true},
 {key:'corePressurePa',name:'中心压强',unit:'Pa',log:true},
 {key:'crystallizedFraction',name:'结晶质量分数',unit:'%',log:false,k:100},
];
const SOLAR_TEFF=5772;
const W=520,H=257,L=63,R=499,T=17,B=219,X=R-L,Y=B-T;
const scale=(v,min,max)=> (v-min)/(max-min);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const n3=new Intl.NumberFormat('zh-CN',{maximumSignificantDigits:5});
const log=Math.log10;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const pretty=(v)=>!finite(v)?'无数值':v!==0&&(Math.abs(v)>=1e5||Math.abs(v)<.001)
  ? v.toExponential(3).replace('e+','e'):n3.format(v);
const pow10=(exponent)=>'10'+String(exponent).replace(/[-0123456789]/g,c=>'⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
const fix=v=>v.toFixed(2);

// Reconstruct scrubber coordinates for every native node from the piecewise
// linear model-index map. Keep left/right endpoints separate at the model join.
export function solarAnalyticsSeries() {
  const edges=[...stageStops.filter(u=>u<coolingDataEnd),coolingDataEnd];
  const result={mist:[],bedard:[]};
  for(let i=0;i<edges.length-1;i++){
    const lo=edges[i], hi=edges[i+1], a=sampleEvolution(lo);
    const b0=sampleEvolution(hi), end=b0.branch===a.branch?hi:hi-1e-12;
    const b=sampleEvolution(end), out=result[a.branch];
    if(!out||!finite(a.modelIndex)||!finite(b.modelIndex)) continue;
    if(out.at(-1)?.progress!==lo)out.push(a);
    for(let j=Math.floor(a.modelIndex)+1;j<b.modelIndex;j++){
      const u=lo+(end-lo)*scale(j,a.modelIndex,b.modelIndex);
      out.push(sampleEvolution(u));
    }
    out.push(b);
  }
  return result;
}
const branches=solarAnalyticsSeries();
const all=[...branches.mist,...branches.bedard];
const keyPoints=[0,.15,.25,.4,.52,.66,.77,.89,coolingDataEnd].map(sampleEvolution);
const xHR=temp=>L+X*scale(log(temp),log(131000),log(1280));
const yHR=lum=>B-Y*scale(log(lum),-6.55,4.05);

function line(ax,ay,bx,by,cls='sa-gridline'){
  return '<line class="'+cls+'" x1="'+fix(ax)+'" y1="'+fix(ay)+'" x2="'+fix(bx)+'" y2="'+fix(by)+'"/>';
}
const label=(x,y,text,a='middle')=>'<text x="'+fix(x)+'" y="'+fix(y)+'" text-anchor="'+a+'">'+text+'</text>';
const plotBox=()=>'<rect class="sa-box" x="'+L+'" y="'+T+'" width="'+X+'" height="'+Y+'" rx="4"/>';
const point=(x,y,p)=>[x,y,p.progress];
function path(points,branch) {
  if(!points.some(Boolean))return '';
  let pen='M';
  return '<path class="sa-track sa-'+branch+'" d="'+points.map(p=>{
    if(!p){pen='M';return '';}
    const d=pen+fix(p[0])+' '+fix(p[1]);pen='L';return d;
  }).join(' ')+'"/>';
}
const plotPath=()=>'<g class="sa-paths"></g><line class="sa-move sa-guide" y1="'+T+'" y2="'+B+'"/><circle class="sa-move sa-halo" r="7"/><circle class="sa-move sa-current" r="3.5"/>';

function hrStatic(){
  let out=plotBox();
  for(const a of [1500,3000,10000,30000,100000]){
    const x=xHR(a);
    out+=line(x,T,x,B)+label(x,B+15,a>=1000?a/1000+'k':a);
  }
  for(const a of [-6,-3,0,3]){
    const y=yHR(10**a);
    out+=line(L,y,R,y)+label(L-7,y+4,pow10(a),'end');
  }
  for(const rs of [.01,.1,1,10,100]){
    const t1=Math.max(1330,SOLAR_TEFF*(10**-6.53/(rs*rs))**.25);
    const t2=Math.min(129000,SOLAR_TEFF*(10**4.02/(rs*rs))**.25);
    if(t2<=t1) continue;
    const ordinate=t=>yHR(rs*rs*(t/SOLAR_TEFF)**4);
    out+=line(xHR(t1),ordinate(t1),xHR(t2),ordinate(t2),'sa-iso');
  }
  out+=plotPath();
  out+=keyPoints.map(p=>'<circle cx="'+fix(xHR(p.tempK))+'" cy="'+fix(yHR(p.luminositySolar))+'" r="2.3" class="sa-node"><title>'+STAGES[p.stageIndex]+'</title></circle>').join('');
  return out+label((L+R)/2,H-4,'表面有效温度 Tₑff / K（从左至右降低）');
}
const hr={};
for(const [b,series] of Object.entries(branches))hr[b]=series.map(p=>point(xHR(p.tempK),yHR(p.luminositySolar),p));

const mistA=branches.mist[0].ageYears,mistB=branches.mist.at(-1).ageYears;
const wdA=log(branches.bedard[0].coolingAgeYears),wdB=log(branches.bedard.at(-1).coolingAgeYears);
const clockX=(p)=>p.branch==='mist'?L+X*.49*scale(p.ageYears,mistA,mistB)
     :p.branch==='bedard'?L+X*(.56+.44*scale(log(p.coolingAgeYears),wdA,wdB)):NaN;
const progressX=u=>L+u*X;
const val=(p,m)=>finite(p[m.key])?p[m.key]*(m.k??1):NaN;
function metricDomain(m){
  const nums=all.map(p=>val(p,m)).filter(n=>finite(n)&&(!m.log||n>0));
  if(m.key==='crystallizedFraction')return {lo:0,hi:100,ticks:[0,25,50,75,100]};
  if(m.key==='massSolar')return {lo:.49,hi:1.025,ticks:[.5,.65,.8,.95]};
  const floor=Math.floor(log(Math.min(...nums))), ceiling=Math.ceil(log(Math.max(...nums)));
  const spacing=Math.max(1,Math.ceil((ceiling-floor)/5));
  return {lo:floor-.1,hi:ceiling+.1,ticks:Array.from({length:1+Math.floor((ceiling-floor)/spacing)},(_,i)=>floor+i*spacing)};
}

let mountId=0;
export function mountSolarAnalytics(container,{onSeek=()=>{}}={}) {
  const ctrl=new AbortController(), eventOptions={signal:ctrl.signal};
  const head='solar-analytics-'+ ++mountId;
  container.innerHTML=`<style>${artStyle}</style><section class="sa-section panel" aria-labelledby="${head}">
  <div class="sa-header"><div><span class="mini-label">EVOLUTION TRACKS / NUMERICAL MODEL</span><h2 id="${head}">太阳演化轨迹</h2></div><span class="sa-tag" data-regime></span></div>
  <div class="sa-legend"><span class="sa-legend-mist">MIST 1.2 类太阳恒星</span><span class="sa-legend-bedard">Bédard 0.55 M☉ 冷却</span><span class="sa-legend-theory">数表外，不绘数值</span></div>
  <div class="sa-layout">
   <figure>
    <div class="sa-figure-hd"><div><h3>赫罗图</h3><p>纵轴：总辐射光度 L / L☉（对数）</p></div><span>H–R</span></div>
    <svg class="sa-hr" viewBox="0 0 ${W} ${H}" role="img" aria-label="赫罗图。温度向右降低，光度为对数轴，恒星轨迹与白矮星冷却线分开。">${hrStatic()}</svg>
    <figcaption>斜虚线为 0.01、0.1、1、10、100 R☉ 等半径线。点选轨迹，或用下方进度条。</figcaption>
   </figure>
   <figure>
    <div class="sa-figure-hd"><div><h3>物理量随演化变化</h3><p data-metric-axis></p></div><select aria-label="选择图表物理量" data-choice>${METRICS.map((m,i)=>'<option value="'+i+'">'+m.name+'</option>').join('')}</select></div>
    <svg class="sa-time" viewBox="0 0 ${W} ${H}" role="img" aria-label="按模型阶段绘制的物理量曲线"></svg>
    <figcaption><button type="button" data-clock aria-pressed="false">双时钟</button><span data-time-note>横轴为阶段索引，不是等间隔时间。</span></figcaption>
   </figure>
  </div>
  <div class="sa-read"><label>轨迹定位<input type="range" min="0" max="1" step="0.001" value="0" data-seek></label><div><strong data-stage></strong><span data-value></span></div></div>
  <p class="sa-sources"><a href="${trackSources.mistPaper.url}" target="_blank" rel="noopener noreferrer">MIST 数据方法</a><span>·</span><a href="${trackSources.bedard.url}" target="_blank" rel="noopener noreferrer">白矮星冷却数表</a><span>· 两套模型在相同有效温度附近切换，不是同一条连续模拟。</span></p>
  </section>`;
  const $=s=>container.querySelector(s);
  const hsvg=$('.sa-hr'),tsvg=$('.sa-time'),seekInput=$('[data-seek]'),choice=$('[data-choice]'),clockButton=$('[data-clock]');
  const stage=$('[data-stage]'),current=$('[data-value]'),regime=$('[data-regime]'),timeNote=$('[data-time-note]');
  let model=sampleEvolution(0),u=0, metric=METRICS[0], byTime=false, mf, timeline;
  const write=(el,txt)=>{if(el.textContent!==txt)el.textContent=txt;};
  hsvg.querySelector('.sa-paths').innerHTML=path(hr.mist,'mist')+path(hr.bedard,'bedard');

  function timeLayout(){
    const d=metricDomain(metric);
    mf=v=>B-Y*scale(metric.log?log(v):v,d.lo,d.hi);
    const x=p=>byTime?clockX(p):progressX(p.progress);
    timeline={};
    for(const [b,s] of Object.entries(branches))timeline[b]=s.map(p=>{
      const v=val(p,metric);
      return finite(v)&&(!metric.log||v>0)?point(x(p),mf(v),p):null;
    });
    let out=plotBox();
    for(const t of d.ticks){
      const v=metric.log?10**t:t, y=mf(v);
      out+=line(L,y,R,y)+label(L-7,y+4,metric.log?pow10(t):pretty(t),'end');
    }
    if(byTime){
      out+='<rect class="sa-outside" x="'+fix(L+X*.49)+'" y="'+T+'" width="'+fix(X*.07)+'" height="'+Y+'"/>';
      for(const a of [50,80,110]){
        const x=clockX({branch:'mist',ageYears:a*1e8});
        out+=line(x,T,x,B)+label(x,B+15,a);
      }
      for(const a of [.1,1,10,100]){
        const x=clockX({branch:'bedard',coolingAgeYears:a*1e8});
        out+=line(x,T,x,B)+label(x,B+15,a);
      }
      out+=label(L+X*.245,H-4,'模型星龄 / 亿年');
      out+=label(L+X*.78,H-4,'冷却年龄 / 亿年（对数）');
    }else{
      out+='<rect class="sa-outside" x="'+fix(progressX(coolingDataEnd))+'" y="'+T+'" width="'+fix(X*(1-coolingDataEnd))+'" height="'+Y+'"/>';
      for(const [i,p] of stageStops.entries()){
        const x=progressX(p);
        out+=line(x,T,x,B)+label(x,B+15,i===stageStops.length-1?'理论':String(i+1));
      }
      out+=label((L+R)/2,H-4,'演化阶段（非等时刻度）');
    }
    tsvg.innerHTML=out+plotPath();
    tsvg.querySelector('.sa-paths').innerHTML=path(timeline.mist,'mist')+path(timeline.bedard,'bedard');
    write($('[data-metric-axis]'),'纵轴：'+metric.name+' / '+metric.unit+(metric.log?'（对数）':''));
    write(timeNote,byTime?'左为星龄，右为白矮星冷却年龄；零点不同。':'横轴为阶段索引，不是等间隔时间。');
    tsvg.setAttribute('aria-label',metric.name+'随演化变化。'+timeNote.textContent);
  }

  function marker(svg,x,y){
    const visible=finite(x)&&finite(y), lineEl=svg.querySelector('.sa-guide');
    for(const c of svg.querySelectorAll('.sa-move'))c.style.display=visible?'':'none';
    if(!visible)return;
    for(const c of svg.querySelectorAll('circle.sa-move')){
      c.setAttribute('cx',fix(x));c.setAttribute('cy',fix(y));
    }
    lineEl.setAttribute('x1',fix(x));lineEl.setAttribute('x2',fix(x));
  }

  function update(progress,sample=sampleEvolution(progress)){
    u=clamp(Number.isFinite(progress)?progress:sample.progress||0,0,1);
    model=sample;
    const ok=sample.dataAvailable;
    const name=STAGES[sample.stageIndex]||'太阳演化';
    const v=val(sample,metric), labelValue=finite(v)?metric.name+' '+pretty(v)+' '+metric.unit:metric.name+'无数表值';
    marker(hsvg,ok?xHR(sample.tempK):NaN,ok?yHR(sample.luminositySolar):NaN);
    marker(tsvg,byTime?clockX(sample):progressX(u),finite(v)&&(!metric.log||v>0)?mf(v):NaN);
    seekInput.value=String(u);
    seekInput.setAttribute('aria-valuetext',name+'，'+sample.ageLabel+'，'+labelValue);
    write(stage,name+' · '+sample.ageLabel);
    write(current,ok?'有效温度 '+pretty(sample.tempK)+' K　·　L '+pretty(sample.luminositySolar)+' L☉　·　'+labelValue:
      '数表以外，未绘制温度、光度或年代。');
    write(regime,sample.branch==='mist'?'MIST 数值模型':sample.branch==='bedard'?'冷却数表':'仅定性推演');
    regime.dataset.branch=sample.branch;
  }
  const seek=next=>{const n=clamp(next,0,1);update(n);onSeek(n);};
  const fromClick=(svg,e)=>{
    const rect=svg.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    return [(e.clientX-rect.left)*W/rect.width,(e.clientY-rect.top)*H/rect.height];
  };
  function chooseNear(e,svg,tracks){
    const pos=fromClick(svg,e);
    if(!pos||pos[0]<L-4||pos[0]>R+4||pos[1]<T-4||pos[1]>B+7)return;
    if(svg===tsvg&&!byTime){seek(scale(pos[0],L,R));return;}
    let best=40**2,next=null;
    for(const points of Object.values(tracks)){
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];if(!a||!b)continue;
        const dx=b[0]-a[0],dy=b[1]-a[1];
        const t=clamp(((pos[0]-a[0])*dx+(pos[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
        const err=(pos[0]-a[0]-t*dx)**2+(pos[1]-a[1]-t*dy)**2;
        if(err<best){best=err;next=a[2]+t*(b[2]-a[2]);}
      }
    }
    if(next!==null)seek(next);
  }
  seekInput.addEventListener('input',()=>seek(seekInput.valueAsNumber),eventOptions);
  hsvg.addEventListener('click',e=>chooseNear(e,hsvg,hr),eventOptions);
  tsvg.addEventListener('click',e=>chooseNear(e,tsvg,timeline),eventOptions);
  choice.addEventListener('change',()=>{metric=METRICS[Number(choice.value)]||METRICS[0];timeLayout();update(u,model);},eventOptions);
  clockButton.addEventListener('click',()=>{
    byTime=!byTime;clockButton.setAttribute('aria-pressed',String(byTime));timeLayout();update(u,model);
  },eventOptions);
  timeLayout();update(0,model);
  return {update,dispose(){ctrl.abort();container.replaceChildren();}};
}

const artStyle=`
.sa-section{margin-top:14px;padding:clamp(12px,2vw,21px);min-width:0;color:#ebedf0}
.sa-section *{box-sizing:border-box}
.sa-header,.sa-figure-hd,.sa-read{display:flex;gap:12px;align-items:baseline;justify-content:space-between;flex-wrap:wrap}
.sa-header h2{margin:3px 0 0;font-size:20px}
.sa-tag,.sa-figure-hd>span{font:11px var(--mono,monospace);white-space:nowrap}
.sa-tag{color:#ffca98;border:1px solid #765744;padding:5px 8px;border-radius:4px}
.sa-tag[data-branch="bedard"]{color:#a1e4f2;border-color:#547783}
.sa-tag[data-branch="theory"]{color:#abb7be;border-color:#586068}
.sa-legend{display:flex;gap:8px 16px;flex-wrap:wrap;margin:12px 0;color:#bbc5ce;font-size:12px}
.sa-legend span::before{content:"";display:inline-block;width:15px;margin-right:6px;vertical-align:3px;border-top:2px solid}
.sa-legend-mist::before{color:#f5ad76}
.sa-legend-bedard::before{color:#84d6e5}
.sa-legend .sa-legend-theory::before{color:#7f8c98;border-top-style:dashed}
.sa-layout{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px}
.sa-section figure{min-width:0;margin:0;padding:12px 9px 9px;border:1px solid #34404a;border-radius:6px;background:#10171d}
.sa-figure-hd{padding:0 5px 4px;align-items:center}
.sa-figure-hd h3{font-size:14px;margin:0 0 3px}
.sa-figure-hd p,.sa-section figcaption{font-size:11px;color:#b8c6d0;margin:0}
.sa-figure-hd>span{color:#e6b88d}
.sa-section select,.sa-section button{font:inherit;font-size:12px;color:#ebedf0;background:#212a32;border:1px solid #566673;min-height:32px;border-radius:4px;padding:4px 7px}
.sa-section button{cursor:pointer}
.sa-section button[aria-pressed="true"]{border-color:#e6b88d;color:#ffd1ac}
.sa-section :is(select,button,input,a):focus-visible{outline:2px solid #ffd598;outline-offset:3px}
.sa-section svg{display:block;width:100%;height:auto;cursor:crosshair;touch-action:manipulation}
.sa-section svg text{font:12px var(--mono,monospace);fill:#b7c6d2}
.sa-box{fill:#0b1117;stroke:#2b3c46}
.sa-gridline{stroke:#21313b;stroke-width:1}
.sa-iso{stroke:#61717a;stroke-width:.8;stroke-dasharray:3 4;opacity:.5}
.sa-track{fill:none;stroke-width:2.15;stroke-linejoin:round;stroke-linecap:round}
.sa-mist{stroke:#f5ad76}
.sa-bedard{stroke:#84d6e5}
.sa-guide{stroke:#d7d9db;stroke-width:1;opacity:.3;stroke-dasharray:2 5}
.sa-hr .sa-guide{display:none!important}
.sa-halo{fill:#0d141b;stroke:#f8e1bc;stroke-width:1.45}
.sa-current{fill:#fff1d6}
.sa-node{fill:#fff1dc;opacity:.61;pointer-events:none}
.sa-outside{fill:#a8b6be;opacity:.12}
.sa-section figcaption{min-height:22px;padding:3px 5px;display:flex;gap:6px 9px;align-items:center;flex-wrap:wrap}
.sa-read{margin-top:10px;align-items:center}
.sa-read label{flex:1 0 min(100%,320px);font-size:12px;color:#c1cbd3;display:flex;gap:8px;align-items:center}
.sa-read input{flex:1;min-width:0;accent-color:#f5ad76;min-height:26px}
.sa-read div{flex:1 1 min(100%,325px);font-size:12px;text-align:right}
.sa-read strong{display:block;font-size:13px;color:#efccad}
.sa-read span{display:block;margin-top:4px;color:#c4cdd4}
.sa-sources{font-size:12px;color:#b6c3cd;margin:8px 0 0;display:flex;gap:4px 8px;flex-wrap:wrap}
.sa-sources a{color:#ffd1ac;text-decoration:underline;text-underline-offset:2px}
@media(max-width:625px){.sa-section{margin-top:8px}.sa-read div{text-align:left}.sa-section svg text{font-size:13px}.sa-section figure{padding:10px 4px 7px}}
`;
