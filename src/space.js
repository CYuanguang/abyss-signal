import { OrthographicCamera, Vector3 } from './vendor/three.module.min.js';
import { bodyById } from '../data/bodies.js';
import { AU, TAU, ids, names, visualRadii, clamp, mapDistance, toWorld, bodyFrame, orbitPoints, drawSky } from './space-math.js';
import { createGpu } from './space-gl.js';
import { createSoftware } from './space-cpu.js';
import { frameRatio, exportRatio, blackHoleExportRatio } from './render-quality.js';
import { drawSunAtmosphere } from './sun-surface.js';
import { drawBlackHole, exportBlackHole } from './black-hole.js';
import { blackHole } from '../data/black-hole.js';
import { zoomLayer } from './zoom-layer.js';
import { sampleEarthElevation } from './earth-relief.js';

const UP=new Vector3(0,1,0), ORIGIN=new Vector3(), unitView=()=>({yaw:.38,pitch:.23,zoom:1});
const defaultOverview=()=>({yaw:-.70,pitch:.56,zoom:1});
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const viewCamera=(w,h,pixels,look,up,roll)=>{
  const c=new OrthographicCamera(-w/(2*pixels),w/(2*pixels),h/(2*pixels),-h/(2*pixels),.01,160);
  c.position.copy(look).multiplyScalar(70);
  c.up.copy(up);c.lookAt(ORIGIN);c.rotateZ(roll);c.updateMatrixWorld();
  return c;
};
function direction({yaw,pitch}) {
  return new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
}
function canvasLayer(parent) {
  const c=document.createElement('canvas');
  c.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block;';
  c.setAttribute('aria-hidden','true');parent.append(c);return c;
}
function fit(canvas,w,h,dpr) {
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return ctx;
}
function pixelsAt(v,c,rect) {
  const p=v.clone().project(c);
  return {x:rect.x+(p.x+1)*rect.w/2,y:rect.y+(1-p.y)*rect.h/2,z:p.z};
}
function drawName(ctx,item,W,H,occupied,active) {
  const {i,x,y,r}=item,label=names[i],width=ctx.measureText(label).width;
  if(x<0||x>W||y<0||y>H)return;
  const gap=Math.max(r,3)+5;
  const candidates=i===0?[[0,gap+7,0],[gap,0,1],[0,-gap-6,0]]:[[gap,0,1],[0,gap+6,0],[-gap,0,-1],[0,-gap-6,0]];
  let best;
  for(const [dx,dy,align] of candidates) {
    const l=clamp(x+dx-(align===0?width/2:align<0?width:0),2,W-width-2), cy=clamp(y+dy,10,H-10);
    const box={l:l-2,r:l+width+2,t:cy-7,b:cy+7};
    if(!best)best={l,cy,box};
    if(!occupied.some(a=>a.l<box.r&&a.r>box.l&&a.t<box.b&&a.b>box.t)) {best={l,cy,box};break;}
  }
  occupied.push(best.box);
  ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeStyle='rgba(5,10,16,.89)';ctx.strokeText(label,best.l,best.cy);
  ctx.fillStyle=i===0?'#e6c48c':active?'#e8f2fa':'#bbc5ce';ctx.fillText(label,best.l,best.cy);
  item.labelBox=best.box;
}

export function createSpace(container,{onSelect=()=>{},onViewChange=()=>{},onRenderInfo=()=>{},preview=false}={}) {
  const host=document.createElement('div');
  host.style.cssText='position:absolute;inset:0;overflow:hidden;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;';
  host.tabIndex=0;host.setAttribute('role','application');host.setAttribute('aria-label','三维星图。方向键旋转，加减键缩放，Home 重置视角。');
  container.append(host);
  const sky=canvasLayer(host), paths=canvasLayer(host), glLayer=canvasLayer(host), overlay=canvasLayer(host);
  let mounted=true,frame=0,w=1,h=1,dpr=1,skyCtx,hud,transition=null,overlayFade=null;
  let textureInfo=null,thisBlackHole=null;
  let hits=[],hover=null,overview=defaultOverview(),focus=unitView(),linked=unitView(),compareZoom=1,activeCompare=null,pathsNeedUpdate=true,overviewPaths=[];
  const perBody=new Map(),pointers=new Map();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let state={mode:'overview',selected:'earth',compare:['earth','mars'],scale:'observation',compareScale:'equal',linked:true,grid:false,standardLight:false,showOrbits:true,showLabels:true,positions:{},velocities:{},timeMs:Date.UTC(2026,11,2)};
  function invalidate() {if(!frame&&mounted)frame=requestAnimationFrame(render);}
  let motionSeconds=0, previousTick=0, animationTimer=0, exporting=false;
  const gpu=preview?null:createGpu(glLayer,bodyById,invalidate);
  const cpu=gpu?null:createSoftware(bodyById,invalidate);
  host.dataset.backend=gpu?'webgl2':'software';
  const isHd=()=>state.mode==='focus' && state.quality==='hd';
  function resize() {
    const nw=Math.round(host.clientWidth),nh=Math.round(host.clientHeight);
    if(!nw||!nh) return;
    w=nw;h=nh;
    setResolution(frameRatio(w,h,devicePixelRatio || 1,isHd(),!!gpu));
    invalidate();
  }
  function setResolution(ratio) {
    dpr=ratio;
    drawSky(sky,w,h,dpr);
    skyCtx=fit(paths,w,h,dpr);hud=fit(overlay,w,h,dpr);
    gpu?.resize(w,h,dpr);
  }
  function radius(i) {return bodyById[ids[i]].diameterKm*.5;}
  function cameraLight(c) {return new Vector3(-.57,.42,.73).normalize().applyQuaternion(c.quaternion);}
  function illumination(i,c,standard) {
    const position=state.positions[ids[i]];
    if(standard||!i||!position) return cameraLight(c);
    return toWorld(position).normalize().negate();
  }
  function makeItem(i,c,rect,center,radius,pixels,isOverview) {
    const p=pixelsAt(center,c,rect);
    const detail=state.mode==='focus'?zoomLayer(ids[i],focus.zoom):null;
    return {...p,i,id:ids[i],r:radius*pixels,radius,center,frame:bodyFrame(i,state.timeMs),light:illumination(i,c,state.standardLight&&!isOverview),grid:state.grid&&!isOverview,overview:isOverview,hd:isHd(),focus:state.mode==='focus',zoom:state.mode==='focus'?focus.zoom:1,
      motionSeconds,preview,exporting,moving:!!pointers.size||!!state.spin||!!transition,
      showAtmosphere:isOverview||state.mode==='compare'||state.showAtmosphere!==false,useSurface:detail?.layer==='surface',closeDetail:!!detail?.near,rect};
  }
  function emitBody(item,c,rect) {
    if(item.r<=.06)return;
    const loaded=gpu?gpu.draw(item,c,rect,h):cpu.draw(hud,item,c,rect);
    if(state.mode==='focus') textureInfo=loaded || null;
  }
  function orbitLayer(c,rect) {
    if(pathsNeedUpdate) {
      overviewPaths=ids.map((id,i)=>i?orbitPoints(i,state.positions[id],state.velocities[id],mapDistance(i,state.scale==='true')):[]);
      pathsNeedUpdate=false;
    }
    if(!state.showOrbits)return;
    skyCtx.lineWidth=.82;
    for(let i=1;i<ids.length;i++){
      const line=overviewPaths[i]; if(!line.length)continue;
      const selected=ids[i]===state.selected;
      const shade=skyCtx.createLinearGradient(w*.18,0,w*.80,h);
      if(selected){
        shade.addColorStop(0,'rgba(137,172,182,.42)');shade.addColorStop(.7,'rgba(153,188,195,.74)');shade.addColorStop(1,'rgba(135,165,176,.50)');
      }else{
        shade.addColorStop(0,'rgba(143,156,171,.32)');shade.addColorStop(.66,'rgba(163,176,190,.52)');shade.addColorStop(1,'rgba(139,152,166,.36)');
      }
      skyCtx.strokeStyle=shade;skyCtx.beginPath();
      line.forEach((v,j)=>{const p=pixelsAt(v,c,rect);if(j===0)skyCtx.moveTo(p.x,p.y);else skyCtx.lineTo(p.x,p.y);});skyCtx.closePath();skyCtx.stroke();
    }
  }
  function drawOverview() {
    const rect={x:0,y:0,w,h}, physical=state.scale==='true';
    const camState={...overview,pitch:clamp(overview.pitch+(w/h<1.14?.12:0),-1.55,1.55)};
    const pixels=Math.min(w/27.6,h/16.4)*overview.zoom;
    const c=viewCamera(w,h,pixels,direction(camState),UP,-.23);
    orbitLayer(c,rect);
    const items=[];
    for(let i=0;i<ids.length;i++) {
      const v=state.positions[ids[i]];
      if(i&&!v)continue;
      const center=i?toWorld(v).multiplyScalar(mapDistance(i,physical)):new Vector3();
      const size=physical?radius(i)/AU*mapDistance(1,true):visualRadii[i]*clamp(Math.pow(850/w,.46),.88,1.42);
      items.push(makeItem(i,c,rect,center,size,pixels,true));
    }
    items.sort((a,b)=>b.z-a.z);
    for(const item of items){if(!item.i)drawSunAtmosphere(skyCtx,item,c,0);emitBody(item,c,rect);}
    if(state.showLabels) {
      const occupied=items.map(({x,y,r})=>({l:x-Math.max(3,r),r:x+Math.max(3,r),t:y-Math.max(3,r),b:y+Math.max(3,r)}));
      hud.font=(w<440?'10.5':'11.5')+'px "Microsoft YaHei",system-ui,sans-serif';hud.textAlign='left';hud.textBaseline='middle';
      for(const item of [...items].sort((a,b)=>a.i-b.i)) drawName(hud,item,w,h,occupied,item.id===state.selected||item.id===hover);
    }
    const active=items.find(t=>t.id===(hover || state.selected));
    if(active && (active.r>=2 || hover)) {
      hud.beginPath();hud.strokeStyle=active.id==='sun'?'rgba(251,198,107,.7)':'rgba(146,204,206,.82)';hud.lineWidth=.8;
      const r=Math.max(6.0,active.r+3.8);
      for(let n=0;n<4;n++){const a=n*Math.PI*.5+.18;hud.moveTo(active.x+r*Math.cos(a),active.y+r*Math.sin(a));hud.arc(active.x,active.y,r,a,a+.72);}
      hud.stroke();
    }
    hits=items;
  }
  function cameraNear(i,orbit,rect,pixels) {
    const local=direction(orbit);
    const basis=bodyFrame(i,state.timeMs);
    const up=UP.clone().applyQuaternion(basis);
    return viewCamera(rect.w,rect.h,pixels,local.applyQuaternion(basis),up,i===6 && state.mode==='focus' ? -.14 : 0);
  }
  function viewRects() {
    if(state.mode!=='compare')return [{x:0,y:0,w,h}];
    const n=state.compare.length;
    const cols=n>2 && w/n<144 ? 2:n;
    const rows=Math.ceil(n/cols);
    return state.compare.map((_,k)=>{
      const col=k%cols,row=Math.floor(k/cols),x=Math.round(col*w/cols),y=Math.round(row*h/rows);
      return {x,y,w:Math.round((col+1)*w/cols)-x,h:Math.round((row+1)*h/rows)-y};
    });
  }
  function privateView(id) {
    if(!perBody.has(id))perBody.set(id,{...linked});
    return perBody.get(id);
  }
  function currentView(id) {
    if(state.mode==='overview')return overview;
    if(state.mode==='focus')return focus;
    return state.linked?linked:privateView(id||activeCompare||state.compare[0]);
  }
  function drawDetails(now) {
    const compare=state.mode==='compare', selected=compare?state.compare:[state.selected],rects=viewRects();
    const bodyRadius=id=>id===blackHole.id?blackHole.diameterKm/2:radius(ids.indexOf(id));
    const shadowRatio=1.5*Math.sqrt(3);
    const maxRadius=Math.max(...selected.map(bodyRadius));
    const commonExtent=Math.max(...selected.map(id=>(id===blackHole.id?4*(state.compareScale==='physical'?shadowRatio:1):id==='saturn'?2.32:1)*(state.compareScale==='physical'?bodyRadius(id)/maxRadius:1)));
    const commonPixels=compare ? Math.min(...rects.map(v=>Math.min(v.w*.405/commonExtent,v.h*.33))) : 0;
    hits=[];
    for(let k=0;k<selected.length;k++) {
      const id=selected[k],i=ids.indexOf(id);
      const v=rects[k],orbit=currentView(id);
      const diamRatio=compare && state.compareScale==='physical'?bodyRadius(id)/maxRadius:1;
      if (id===blackHole.id) {
        const physical=compare && state.compareScale==='physical';
        let shadowRadiusPx=compare ? commonPixels*diamRatio*compareZoom*(physical?shadowRatio:1) : Math.min(v.w,v.h)*.116*orbit.zoom;
        let centerX=v.x+v.w/2,centerY=v.y+v.h/2;
        if (!compare && transition) {
          const fade=clamp((now-transition.start)/520,0,1);
          const rest=(1-fade)**3;
          centerX+=(transition.x-centerX)*rest;
          centerY+=(transition.y-centerY)*rest;
          shadowRadiusPx*=1-.84*rest;
          if(fade<1) invalidate(); else transition=null;
        }
        thisBlackHole = drawBlackHole(hud,{centerX,centerY,x:v.x,y:v.y,width:v.w,height:v.h,shadowRadiusPx,yaw:orbit.yaw,pitch:orbit.pitch,
          phase:motionSeconds*.06,grid:state.grid,standardLight:state.standardLight,earth:state.tonEarth,ev:state.tonEV,
          moving:!!(pointers.size||transition||state.spin),hd:isHd()});
        hits.push({id,rect:v,x:v.x+v.w/2,y:v.y+v.h/2,r:shadowRadiusPx});
        if(compare) compareLabel(v,blackHole.name);
        continue;
      }
      const referencePixels=compare ? commonPixels : Math.min(v.w*.43/(i===6?2.34:1),v.h*(i===6?.33:.40));
      let pixels=referencePixels*(compare ? compareZoom : orbit.zoom),center=new Vector3();
      const phase=(!compare&&transition)?clamp((now-transition.start)/520,0,1):1;
      const ease=1-Math.pow(1-phase,3);
      if(transition && phase<1) pixels*=.16+.84*ease;
      const c=cameraNear(i,orbit,v,pixels);
      if(!compare&&transition&&phase<1) {
        const dx=(transition.x-w*.5)*(1-ease)/pixels,dy=(h*.5-transition.y)*(1-ease)/pixels;
        center.set(dx,dy,0).applyQuaternion(c.quaternion);invalidate();
      }else if(!compare)transition=null;
      const item=makeItem(i,c,v,center,diamRatio,pixels,false);
      if(!i && item.showAtmosphere){
        skyCtx.save();skyCtx.beginPath();skyCtx.rect(v.x,v.y,v.w,v.h);skyCtx.clip();
        drawSunAtmosphere(skyCtx,item,c,motionSeconds);skyCtx.restore();
      }
      emitBody(item,c,v);hits.push(item);
      if(compare) compareLabel(v,names[i]);
    }
  }
  function compareLabel(v,name) {
    hud.save();
    hud.strokeStyle='rgba(133,152,166,.18)';hud.lineWidth=1;
    if(v.x){hud.beginPath();hud.moveTo(v.x+.5,v.y+12);hud.lineTo(v.x+.5,v.y+v.h-12);hud.stroke();}
    if(v.y){hud.beginPath();hud.moveTo(v.x+10,v.y+.5);hud.lineTo(v.x+v.w-10,v.y+.5);hud.stroke();}
    hud.fillStyle='#d1d9df';hud.font='12px "Microsoft YaHei",system-ui,sans-serif';hud.textAlign='center';hud.textBaseline='bottom';
    hud.fillText(name,v.x+v.w/2,v.y+v.h-10);hud.restore();
  }
  function render(now) {
    frame=0;if(!mounted||!skyCtx||!host.clientWidth||!host.clientHeight)return;
    const animate=state.mode==='focus' && ['sun','earth',blackHole.id].includes(state.selected) && state.spin && !preview && !document.hidden && !exporting;
    if (animate && previousTick && !pointers.size) {
      const dt=Math.min((now-previousTick)/1000,.25);
      focus.yaw-=dt*.13;
      motionSeconds+=dt;
    }
    previousTick=animate?now:0;
    clearTimeout(animationTimer);
    if(animate) animationTimer=setTimeout(invalidate,gpu?32:65);
    textureInfo=null;thisBlackHole=null;
    skyCtx.clearRect(0,0,w,h);hud.clearRect(0,0,w,h);gpu?.clear(w,h);
    if(state.mode==='overview')drawOverview();else drawDetails(now);
    gpu?.trim();
    if(state.mode==='focus') {
      let earthCenter=null;
      if(state.selected==='earth') {
        const v=direction(focus);
        const lon=Math.atan2(-v.z,v.x)*180/Math.PI,lat=Math.asin(clamp(v.y,-1,1))*180/Math.PI;
        const e=textureInfo?.grid?sampleEarthElevation(textureInfo.grid,lon,lat):null;
        earthCenter={lon,lat,elevation:Number.isFinite(e)?e:null,level:textureInfo?.level,targetLevel:textureInfo?.targetLevel,colorWidth:textureInfo?.colorWidth,colorPending:textureInfo?.colorPending};
      }
      onRenderInfo({zoom:focus.zoom,textureWidth:textureInfo?.width||0,textureTarget:textureInfo?.target,texturePending:!!textureInfo?.pending,detailLoaded:!!textureInfo?.detailLoaded,earthCenter,blackHoleFrame:thisBlackHole,width:overlay.width,height:overlay.height});
    }
  }
  function localPoint(e) {const r=host.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  function picked(p) {
    if(state.mode==='compare')return hits.find(t=>p.x>=t.rect.x && p.x<t.rect.x+t.rect.w && p.y>=t.rect.y && p.y<t.rect.y+t.rect.h);
    return [...hits].sort((a,b)=>length(a,p)-length(b,p)).find(t=>length(t,p)<Math.max(12,t.r+3) ||
      (t.labelBox && p.x>=t.labelBox.l && p.x<=t.labelBox.r && p.y>=t.labelBox.t && p.y<=t.labelBox.b));
  }
  function zoom(factor) {
    const v=currentView();
    if(state.mode==='compare')compareZoom=clamp(compareZoom*factor,.42,12);
    else v.zoom=clamp(v.zoom*factor,state.mode==='overview' ? .34 : .42,state.mode==='overview'?24:12);
    invalidate();onViewChange({zoom:state.mode==='compare'?compareZoom:v.zoom});
  }
  function rotate(dx,dy) {
    const v=currentView();v.yaw-=dx*.0075;v.pitch=clamp(v.pitch+dy*.006,-1.565,1.565);invalidate();
  }
  function reset() {
    if(state.mode==='overview')overview=defaultOverview();
    else if(state.mode==='focus')focus=startFocus(state.selected);
    else {linked=unitView();compareZoom=1;perBody.clear();}
    invalidate();onViewChange({zoom:currentView().zoom});
  }
  function pole(which) {const v=currentView();v.pitch=which==='north'?1.57079:-1.57079;invalidate();}
  const abort=new AbortController();
  const listen=(name,fn,opts={})=>host.addEventListener(name,fn,{...opts,signal:abort.signal});
  let gesture=null;
  listen('pointerdown',e=>{
    if((e.pointerType==='mouse'&&e.button!==0)||pointers.size>=2)return;
    const p=localPoint(e);host.focus({preventScroll:true});host.setPointerCapture(e.pointerId);pointers.set(e.pointerId,p);
    if(state.mode==='compare')activeCompare=picked(p)?.id || activeCompare;
    if(pointers.size===1)gesture={origin:p,moved:false};else if(gesture)gesture.moved=true;
    host.style.cursor='grabbing';
  });
  listen('pointermove',e=>{
    const p=localPoint(e),prev=pointers.get(e.pointerId);
    if(!prev) {if(state.mode==='overview'){
      const key=picked(p)?.id||null;
      if(key!==hover){hover=key;invalidate();}host.style.cursor=key?'pointer':'grab';
    }return;}
    if(gesture && length(p,gesture.origin)>4)gesture.moved=true;
    if(pointers.size===2){
      const [,other]=[...pointers].find(([id])=>id!==e.pointerId);
      const old=length(prev,other);if(old>3)zoom(length(p,other)/old);
    }else if(gesture?.moved) rotate(p.x-prev.x,p.y-prev.y);
    pointers.set(e.pointerId,p);
  });
  function release(e) {
    if(!pointers.has(e.pointerId))return;
    const p=localPoint(e);
    if(e.type==='pointerup' && pointers.size===1 && gesture && !gesture.moved && length(p,gesture.origin)<=4 && state.mode==='overview') {
      const hit=picked(p);if(hit)onSelect(hit.id);
    }
    pointers.delete(e.pointerId);invalidate();if(!pointers.size){gesture=null;host.style.cursor='grab';}
  }
  listen('pointerup',release);listen('pointercancel',release);listen('lostpointercapture',release);
  listen('pointerleave',()=>{hover=null;invalidate();});
  listen('wheel',e=>{e.preventDefault();if(state.mode==='compare')activeCompare=picked(localPoint(e))?.id || activeCompare;zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-280,280)*.0016));},{passive:false});
  listen('keydown',e=>{
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))e.preventDefault();else return;
    if(e.key==='Home')reset();else if(e.key==='+'||e.key==='=')zoom(1.2);else if(e.key==='-')zoom(1/1.2);
    else rotate(({ArrowLeft:-12,ArrowRight:12})[e.key]||0,({ArrowUp:12,ArrowDown:-12})[e.key]||0);
  });
  document.addEventListener('visibilitychange',()=>{previousTick=0;invalidate();},{signal:abort.signal});
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  function startFocus(id) {
    const i=ids.indexOf(id),v=unitView(),p=state.positions[id];
    if(!p||!i||state.standardLight)return v;
    const l=toWorld(p).normalize().negate().applyQuaternion(bodyFrame(i,state.timeMs).invert());
    v.yaw=Math.atan2(l.x,l.z)+.51;
    v.pitch=clamp(Math.asin(l.y)+.17,-.86,.86);
    if(id==='saturn')v.pitch=(l.y>=0?1:-1)*Math.max(.37,Math.abs(v.pitch));
    return v;
  }
  function update(next={}) {
    const before=state,changedMode=next.mode&&next.mode!==before.mode;
    const target=next.selected || before.selected;
    const oldHit=hits.find(t=>t.id===target);
    state={...before,...next};
    if((before.mode==='focus' && before.quality==='hd')!==isHd()) resize();
    if(next.positions||next.velocities||next.scale!==undefined)pathsNeedUpdate=true;
    if(changedMode||next.selected&&next.selected!==before.selected) {
      hover=null;activeCompare=null;motionSeconds=0;previousTick=0;
      if(state.mode==='focus'){
        focus=startFocus(target);
        transition=reduced.matches||preview?null:{x:oldHit?.x??w/2,y:oldHit?.y??h/2,start:performance.now()};
      }else transition=null;
    }
    if(next.linked!==undefined && next.linked!==before.linked) {
      if(next.linked)linked={...privateView(activeCompare || state.compare[0])};
      else for(const id of state.compare)perBody.set(id,{...linked});
    }
    if(changedMode && before.mode==='overview' && state.mode==='focus' && !reduced.matches && skyCtx) {
      overlayFade?.remove();
      const old=canvasLayer(host);old.width=paths.width;old.height=paths.height;
      const ctx=old.getContext('2d');ctx.drawImage(paths,0,0);ctx.drawImage(overlay,0,0);
      overlayFade=old;const anim=old.animate([{opacity:1},{opacity:0}],{duration:330,easing:'ease-out'});
      anim.onfinish=()=>{old.remove();if(overlayFade===old)overlayFade=null;};
    }
    invalidate();
  }
  const getCamera=()=>({...currentView()});
  function setCamera(camera) {
    if(state.mode!=='focus')return;
    focus={...camera};
    transition=null;
    invalidate();
  }
  async function snapshot(onProgress) {
    if(!skyCtx || !host.clientWidth || !host.clientHeight) return null;
    if(state.mode==='focus' && state.selected===blackHole.id) {
      const width=w,height=h;
      const portable=matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8)<4;
      const scale=blackHoleExportRatio(width,height,portable);
      const params={...focus,width,height,scale,phase:motionSeconds*.06,grid:state.grid,standardLight:state.standardLight,earth:state.tonEarth,ev:state.tonEV};
      const picture=document.createElement('canvas');
      try {
        drawSky(picture,width,height,scale);
        await exportBlackHole(picture.getContext('2d'),params,onProgress);
        const blob=await new Promise(resolve=>picture.toBlob(resolve,'image/png'));
        return {blob,width:picture.width,height:picture.height};
      } finally {
        picture.width=picture.height=1;
      }
    }
    const previous=dpr, target=exportRatio(w,h,!!gpu);
    const changed=Math.abs(target-previous)>.01;
    cancelAnimationFrame(frame);
    exporting=true;
    const picture=document.createElement('canvas');
    try {
      if(changed) setResolution(target);
      render(performance.now());
      picture.width=overlay.width;picture.height=overlay.height;
      const ctx=picture.getContext('2d');
      for(const layer of (gpu?[sky,paths,glLayer,overlay]:[sky,paths,overlay]))
        ctx.drawImage(layer,0,0,picture.width,picture.height);
    } finally {
      exporting=false;
      if(changed) setResolution(previous);
      invalidate();
    }
    const blob=await new Promise(resolve=>picture.toBlob(resolve,'image/png'));
    return {blob,width:picture.width,height:picture.height};
  }
  function destroy() {
    mounted=false;clearTimeout(animationTimer);abort.abort();observer.disconnect();cancelAnimationFrame(frame);
    gpu?.dispose();cpu?.dispose();host.remove();
  }
  return {update,zoom,reset,pole,getCamera,setCamera,snapshot,destroy};
}
