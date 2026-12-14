import {icon} from './icons.js';
import {chapters} from '../data/solar-evolution.js';
import {clamp,clockRanges,clockText,duration,lifeAt,locateAge,numeric,readSolarLink,solarLink} from './solar-clock.js';
import {downloadSolar} from './solar-lab-tools.js';
import {appearance,paintStar} from './stellar-diagram.js';
import {createLens,solarLens,lensInspector} from './solar-lens.js';
import {createDesk} from './solar-desk.js';
import {createPlot,metrics,formatQuantity} from './solar-evolution-analytics.js';

const action=(id,i,label)=>`<button id="${id}" title="${label}" aria-label="${label}">${icon(i)}<span>${label}</span></button>`;
const heading=`<div class="evo-actions">
  ${action('evo-today','sun','回到今日')}${action('evo-age-toggle','clock','按年龄定位')}
  ${action('evo-share','share','复制链接')}${action('evo-png','file','保存星图')}
</div>`;
const dialog=`<dialog id="evo-clock" aria-labelledby="clock-title"><form>
  <div><h3 id="clock-title">按年龄定位</h3><button type="button" title="关闭" aria-label="关闭">${icon('x')}</button></div>
  <label for="evo-clock-branch">时间起点</label>
  <select id="evo-clock-branch"><option value="mist">恒星年龄 · MIST</option><option value="bedard">白矮星冷却年龄 · Bédard</option></select>
  <label for="evo-clock-value">目标年龄</label>
  <div><input id="evo-clock-value" type="number" required min="0" step="any" autofocus>
    <select id="clock-unit" aria-label="年龄单位"><option value="100000000">亿年</option><option value="10000">万年</option><option value="1">年</option></select></div>
  <p id="age-hint"></p><p id="age-error" role="alert"></p>
  <button type="submit">前往该时点</button>
</form></dialog>`;
const board=`<div id="evo-board">
  ${solarLens}
  <aside id="evo-info" aria-labelledby="evo-name">
    <div class="step"><span id="evo-index"></span><span id="evo-origin"></span></div>
    <div class="life-title"><h2 id="evo-name"></h2><span id="evo-power"></span></div>
    <div class="age-group"><div id="evo-age"></div><small id="age-relative"></small></div>
    <p id="evo-summary"></p>
    <dl id="evo-vitals">${metrics.slice(0,4).map(([n,k])=>`<div><dt>${k==='tempK'?'有效温度':n}</dt><dd></dd></div>`).join('')}</dl>
    <div id="stellar-trend"><div><span>半径变化</span><small>对数刻度 · 可拖动</small></div>
      <div id="evo-mini" class="eplot"></div><div><small>原太阳</small><small>冷白矮星</small></div>
    </div>
    ${lensInspector}
    <p id="evo-limit" hidden>冷却数表在约 1,469 K 处结束。这里没有可靠的年龄和尺寸，画面只表示一种可能。</p>
  </aside>
  <div id="evo-transport">
    <div class="transport-row">
      ${action('evo-prev','skipBack','上一时点')}${action('evo-play','play','播放')}${action('evo-next','skipNext','下一时点')}
      <select id="evo-speed" aria-label="播放速度"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>
      <button id="evo-begin">从头播放</button>
      <output id="evo-reading" aria-live="off"></output>
      <span class="ruler-note">各阶段时长不同</span>
    </div>
    <div class="timeline-track"><input type="range" min="0" max="10" step="any" value="2" id="evo-range" aria-label="太阳演化时间轴"><div aria-hidden="true">${'<i></i>'.repeat(chapters.length)}</div></div>
    <div id="evo-marks" role="group" aria-label="选择演化时点">
      ${chapters.map(c=>`<button data-stage="${c.index}" data-moment="${c.id}"><canvas aria-hidden="true" width="124" height="82"></canvas><span>${c.name}</span></button>`).join('')}
    </div>
  </div>
</div>
<div id="solar-desk"></div>${dialog}`;

function mount(root){
  root.innerHTML=board;
  document.querySelector('.page-heading').insertAdjacentHTML('beforeend',heading);
  const q=s=>document.querySelector(s),panel=q('#evo-board'),range=q('#evo-range'),marks=q('#evo-marks');
  const buttons=[...marks.children],cells=[...root.querySelectorAll('#evo-vitals dd')];
  const play=q('#evo-play'),clock=q('#evo-clock'),branch=q('#evo-clock-branch'),unit=q('#clock-unit'),age=q('#evo-clock-value');
  let v,visible=false,playing=false,frame=0,last=0,lastChapter=-1,settle,toast,lastLink;
  function notify(text){
    const el=q('#notice');
    el.textContent=text;el.hidden=false;clearTimeout(toast);
    toast=setTimeout(()=>el.hidden=true,3000);
  }
  const lens=createLens(panel,{redraw:render,notify,syncProbe:r=>desk.probe.setRadius(r)});
  const mini=createPlot(q('#evo-mini'),{small:true,onSeek:seek});
  const desk=createDesk(q('#solar-desk'),{
    seek,notify,pin:x=>{v.pin=x;render();},
    selectNucleus:id=>{pause();v.species=id;lens.choose('nucleus');panel.scrollIntoView({block:'start'});},
    pickRadius:r=>{pause();v.x=2;v.probe=r;lens.choose('section');panel.scrollIntoView({block:'start'});}
  });
  for(const [i,b] of buttons.entries()){
    const sample=lifeAt(i);
    paintStar(b.querySelector('canvas'),appearance(sample),true);
    b.title=sample.name+' · '+clockText(sample,7);
    b.onclick=()=>seek(i);
  }
  function highlight(chapter){
    if(lastChapter===chapter)return;
    lastChapter=chapter;
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',chapter===j));
    const button=buttons[chapter];
    if(marks.scrollWidth>marks.clientWidth){
      marks.scrollLeft=button.offsetLeft+(button.offsetWidth-marks.clientWidth)/2;
    }
  }
  function render(busy=false){
    if(!visible)return;
    clearTimeout(settle);
    if(busy&&!playing)settle=setTimeout(()=>render(),145);
    const s=lifeAt(v.x),c=chapters[s.chapter],time=clockText(s,7);
    const field=lens.update(s,v,busy,playing);
    panel.dataset.source=s.branch;
    panel.dataset.lens=field.kind;
    q('#evo-index').textContent='阶段 '+String(c.index+1).padStart(2,'0')+' / 11';
    q('#evo-origin').textContent=({mist:'MIST v1.2',bedard:'Bédard 2020',theory:'模型范围外'})[s.branch];
    q('#evo-name').textContent=s.name;
    q('#evo-power').textContent=c.power;
    q('#evo-age').textContent=time;
    const offset=s.ageYears===null?null:s.ageYears-4570000000;
    q('#age-relative').textContent=!s.dataAvailable?'':offset===null?'单独计时':
      Math.abs(offset)<1?'模型参考值':duration(Math.abs(offset),3)+(offset>0?'后':'前');
    q('#evo-summary').textContent=c.summary;
    q('#evo-summary').hidden=field.kind!=='whole';
    q('#evo-vitals').hidden=!s.dataAvailable||field.kind!=='whole';
    q('#evo-limit').hidden=s.dataAvailable;
    for(const [j,cell] of cells.entries())cell.textContent=formatQuantity(s,metrics[j]);
    q('#stellar-trend').hidden=field.kind!=='whole'||!s.dataAvailable;
    if(!q('#stellar-trend').hidden)mini.update(s);
    const position=s.name+' · '+time;
    q('#evo-reading').textContent=position;
    range.value=s.x;
    range.style.setProperty('--elapsed',s.x*10+'%');
    range.setAttribute('aria-valuetext',position);
    q('#evo-prev').disabled=s.x===0;q('#evo-next').disabled=s.x===10;
    highlight(s.chapter);desk.update(s,v,field);
  }
  function playbackButton(){
    const label=playing?'暂停':'播放';
    play.innerHTML=icon(playing?'pause':'play')+'<span>'+label+'</span>';
    play.title=label;play.setAttribute('aria-label',label);
  }
  function pause(){
    cancelAnimationFrame(frame);frame=last=0;
    if(playing){playing=false;playbackButton();}
  }
  function seek(x,busy=false){
    pause();v.x=clamp(x,0,10);render(busy);
  }
  function advance(now){
    if(!playing||!visible)return;
    if(!last)last=now;
    const dt=now-last;
    if(dt>=40){
      const rate=Number(q('#evo-speed').value);
      // Always paint each landmark, including the exact age of today's Sun.
      // Keep the dwell inside the 8.5 s chapter, independent of frame rate.
      const next=Math.floor(v.x)+1;
      v.x=Math.min(next,v.x+Math.min(dt,500)*rate/7500);
      last=now+(v.x===next?1000/rate:0);
      if(v.x===10)pause();
      render();
    }
    if(playing)frame=requestAnimationFrame(advance);
  }
  function start(){
    if(v.x===10)v.x=0;
    playing=true;playbackButton();render();
    if(!frame)frame=requestAnimationFrame(advance);
  }
  play.onclick=()=>{if(playing){pause();render();}else start();};
  q('#evo-begin').onclick=()=>{pause();v.x=0;start();};
  q('#evo-today').onclick=()=>seek(2);
  q('#evo-prev').onclick=()=>seek(Math.ceil(v.x)-1);
  q('#evo-next').onclick=()=>seek(Math.floor(v.x)+1);
  range.oninput=()=>seek(+range.value,true);
  range.onchange=()=>render();
  range.onkeydown=e=>{
    const key=e.key,dir=({ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1})[key];
    if(dir)seek(v.x+dir*(e.shiftKey ? .2 : .01),true);
    else if(key==='Home'||key==='End')seek(key==='Home'?0:10);
    else if(key===' '){play.click();}
    else return;
    e.preventDefault();
  };
  function ageHint(){
    const limits=clockRanges[branch.value];
    q('#age-hint').textContent='可用范围约为 '+limits.map(y=>numeric(y/+unit.value,8)).join(' 至 ')+unit.selectedOptions[0].textContent+'。'+(branch.value==='mist'?'星龄从前主序模型的起点计。':'冷却年龄独立计时。');
    q('#age-error').textContent='';
  }
  q('#evo-age-toggle').onclick=()=>{
    pause();render();
    const s=lifeAt(v.x),years=s.ageYears??s.coolingAgeYears??4570000000;
    branch.value=s.branch==='bedard'?'bedard':'mist';
    unit.value=years>=1e8?'100000000':years>=1e4?'10000':'1';
    age.value=Number((years/+unit.value).toPrecision(15));
    ageHint();clock.showModal();age.select();
  };
  clock.querySelector('button').onclick=()=>clock.close();
  branch.onchange=unit.onchange=ageHint;
  clock.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const years=age.valueAsNumber*Number(unit.value);
    // Preserve inclusive model endpoints after decimal / unit round trips.
    const endpoint=clockRanges[branch.value].find(y=>Math.abs(y-years)<1e-4);
    const x=locateAge(branch.value,endpoint??years);
    if(x===null){q('#age-error').textContent='超出当前模型范围，请调整年龄或单位。';return;}
    clock.close();seek(x);
  };
  q('#evo-share').onclick=async()=>{
    lens.saveRotation();
    const url=new URL(location.href);url.hash=solarLink(v);
    try{await navigator.clipboard.writeText(url.href);notify('已复制当前演化时点和视图的链接');}
    catch{window.prompt('复制当前视图链接',url.href);}
  };
  q('#evo-png').onclick=async e=>{
    pause();render();
    const b=e.currentTarget,s=lifeAt(v.x);b.disabled=true;
    try{
      const {width,height,blob}=await lens.exportPng();
      if(!blob)throw Error('没有生成图像');
      downloadSolar(blob,'太阳演化-'+s.name+'.png');notify('已生成星图 '+width+' × '+height+' px');
    }catch{notify('星图生成失败，请在画面可见时重试。');}
    finally{b.disabled=false;}
  };
  const expand=q('#evo-expand');
  function expanded(on){
    document.body.classList.toggle('evo-immersive',on);
    for(const other of document.querySelectorAll('.page-heading,.topbar,#solar-desk,footer'))other.inert=on;
    panel.classList.toggle('enlarged',on);expand.setAttribute('aria-pressed',on);
    expand.title=on?'退出放大（Esc）':'放大观测区';expand.setAttribute('aria-label',expand.title);
  }
  expand.onclick=()=>expanded(!panel.classList.contains('enlarged'));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&visible&&panel.classList.contains('enlarged'))expanded(false);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&visible){pause();render();}});
  new ResizeObserver(()=>{lastChapter=-1;render();}).observe(q('#atlas-lens'));
  return {
    show(){
      if(visible&&location.hash===lastLink)return;
      visible=true;pause();lens.pause();
      if(!v||lastLink!==location.hash){
        lastLink=location.hash;v=readSolarLink(lastLink);
        if(v.probe!==null)desk.probe.setRadius(v.probe);
      }
      lastChapter=-1;render();
    },
    stop(){
      visible=false;pause();clearTimeout(settle);lens.pause();expanded(false);clock.close();
    }
  };
}

let mounted;
export function showEvolution(container){
  mounted??=mount(container);mounted.show();
}
export function stopEvolution(){mounted?.stop();}
