import { icon } from './icons.js';
const routes={
  inner:['sun','mercury','venus','earth','moon','mars'],
  giants:['jupiter','europa','ganymede','saturn','enceladus','titan','uranus','neptune','triton'],
  deep:['earth','moon','saturn','neptune','ton-618']
};
const $=s=>document.querySelector(s);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
export function createNavigation({visit,bodies,spin,scene,overview}){
  const viewport=$('#viewport'),menu=$('#tour-menu'), strip=$('#tour-strip');
  const panels={catalog:$('#toggle-catalog'),profile:$('#toggle-profile')};
  let trip=null,timer,quiet;
  function showPanel(name,on){
    panels[name].setAttribute('aria-expanded',String(on));
    $('#'+name).hidden=!on;
    $('.deck').classList.toggle('hide-'+name,!on);
  }
  for(const [name,b] of Object.entries(panels))
    b.onclick=()=>showPanel(name,$('#'+name).hidden);
  function immersive(on){
    viewport.classList.toggle('immersive',on);
    document.documentElement.classList.toggle('immersion',on);
    $('#immersive').setAttribute('aria-pressed',String(on));
    $('#show-ui').hidden=!on;
    for(const el of document.querySelectorAll('body > header, .page-heading, #catalog, #profile, #explorer > section, footer'))el.inert=on;
    if(on)$('#scene > div').focus({preventScroll:true});
    else if(document.activeElement===$('#show-ui'))$('#immersive').focus({preventScroll:true});
  }
  $('#immersive').onclick=()=>{immersive(true);reveal();};
  $('#show-ui').onclick=()=>immersive(false);
  function reveal(){
    viewport.classList.remove('quiet');clearTimeout(quiet);
    if(viewport.classList.contains('immersive'))quiet=setTimeout(()=>viewport.classList.add('quiet'),2400);
  }
  viewport.addEventListener('pointermove',reveal);
  viewport.addEventListener('pointerdown',reveal);
  $('#show-ui').addEventListener('focus',reveal);
  function toggleMenu(open){
    menu.hidden=!open;
    $('#open-tour').setAttribute('aria-expanded',String(open));
  }
  $('#open-tour').onclick=()=>toggleMenu(menu.hidden);
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#mission-bar'))toggleMenu(false);});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')toggleMenu(false);
    if($('dialog[open]')||!$('#earth-map').hidden||$('#explorer').hidden)return;
    if(e.key==='Escape'&&viewport.classList.contains('immersive'))immersive(false);
    else if(e.key.toLowerCase()==='h'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.closest('input,select,textarea')) {
      e.preventDefault();immersive(!viewport.classList.contains('immersive'));reveal();
    }
  });
  function pause(paused=true){
    if(!trip)return;
    clearTimeout(timer);
    trip.paused=paused;
    $('#tour-pause').innerHTML=icon(paused?'play':'pause');
    $('#tour-pause').setAttribute('aria-label',paused?'继续巡航':'暂停巡航');
    spin(!paused&&!reduced.matches);
    if(!paused)timer=setTimeout(()=>step(1),8500);
  }
  function stop(){
    if(!trip)return;
    clearTimeout(timer);
    trip=null;strip.hidden=true;spin(false);
  }
  function step(delta){
    if(!trip)return;
    const {path}=trip;
    if(trip.index+delta>=path.length){stop();return;}
    trip.index=Math.max(0,trip.index+delta);
    const id=path[trip.index];
    visit(id);
    $('#tour-step').textContent=(trip.index+1)+' / '+path.length+'　'+bodies[id].name;
    $('#tour-prev').disabled=trip.index===0;
    $('#tour-next').setAttribute('aria-label',trip.index===path.length-1?'完成巡航':'下一站');
    pause(trip.paused);
  }
  menu.onclick=e=>{
    const name=e.target.closest('[data-tour]')?.dataset.tour;
    if(!name)return;
    stop();toggleMenu(false);
    trip={path:routes[name],index:0,paused:false};
    strip.hidden=false;step(0);
  };
  $('#tour-prev').onclick=()=>step(-1);
  $('#tour-next').onclick=()=>step(1);
  $('#tour-stop').onclick=stop;
  $('#tour-pause').onclick=()=>pause(!trip?.paused);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  $('#far-view').onclick=()=>{
    overview();
    scene().flyTo({zoom:.35,pitch:.5,yaw:-.67});
  };
  return {stop,pause,showPanel,immersive};
}
