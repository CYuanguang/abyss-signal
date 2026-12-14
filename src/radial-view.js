import {auMeters,fieldLength,rulerLength} from './observation-scale.js';
import {structureLayers} from '../data/solar-interior.js';
import {planetRadiiAU} from '../data/solar-evolution.js';
import {clamp,numeric} from './solar-clock.js';

export function layersOf(s){
  if(!s.dataAvailable)return [];
  if(s.preMS)return [['收缩的内部',.36,'#ffe3a0'],['富氢包层',1,'#da7244']];
  return structureLayers[s.stageIndex];
}
export function sectionGeometry(w,h,radiusM,widthM){
  const radiusPx=w*radiusM/widthM, full=radiusPx<=Math.min(w,h)*.48;
  const labels=full&&w-2*radiusPx>285&&radiusPx>38;
  return {x:labels?w*.5-70:w*.5,y:h*.5,r:radiusPx,labels,full};
}
const tau=2*Math.PI,font='"Microsoft YaHei",system-ui,sans-serif';
function circle(c,x,y,r){
  c.beginPath();c.arc(x,y,r,0,tau);
}
function line(c,points,color,width=1){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function text(c,x,y,label,size=12,align='left',color='#dbe4ec'){
  c.font='500 '+size+'px '+font;c.textAlign=align;c.textBaseline='middle';
  c.lineJoin='round';c.lineWidth=3;c.strokeStyle='#071021cc';
  c.strokeText(label,x,y);c.fillStyle=color;c.fillText(label,x,y);
}
function ruler(c,w,h,widthM){
  const len=rulerLength(widthM,w,Math.min(w*.17,105)),px=len*w/widthM;
  const y=h-18;
  text(c,15,y-14,fieldLength(len),11);
  line(c,[[16,y-4],[16,y],[16+px,y],[16+px,y-4]],'#dde6ed');
}
function orbits(c,w,h,{radiusM,widthM}){
  const cx=w*.5,cy=h*.5,au=w*auMeters/widthM,r=w*radiusM/widthM;
  const bound=Math.hypot(w,h);
  const grad=c.createRadialGradient(cx,cy,0,cx,cy,Math.min(bound,Math.max(r*1.3,35)));
  for(const [k,color] of [[0,'#ffca79'],[.51,'#ef7536'],[.762,'#b73916'],[.775,'#ff681434'],[1,'#ce570000']])grad.addColorStop(k,color);
  if(r>=bound){c.fillStyle='#853713';c.fillRect(0,0,w,h);}
  else if(r>2){c.fillStyle=grad;c.fillRect(0,0,w,h);}
  if(r<bound){
    circle(c,cx,cy,Math.max(r,1.35));c.strokeStyle='#ffd694';c.lineWidth=1.3;c.stroke();
    if(r<3){c.fillStyle='#ffe4a7';c.fill();}
  }
  for(const [i,[name,a,color]] of planetRadiiAU.entries()){
    const m=a*au,theta=[-.74,2.83,.55,-2.16][i];
    if(m>bound||m<8)continue;
    const inside=r>=m;
    circle(c,cx,cy,m);c.lineWidth=name==='地球'?1.5:1;
    c.setLineDash(inside?[5,4]:[]);c.strokeStyle=inside?'#ffe4bb':color+'95';c.stroke();c.setLineDash([]);
    const x=cx+Math.cos(theta)*m,y=cy+Math.sin(theta)*m;
    if(x<4||x>w-4||y<8||y>h-8)continue;
    circle(c,x,y,name==='地球'?4.5:3.3);c.fillStyle=color;c.fill();
    const label=w>560?name+'  '+a.toFixed(2)+' AU':name;
    const left=x>w*.74;
    text(c,x+(left?-9:9),y-7,label,w>500?12:11,left?'right':'left');
  }
  if(r>10&&r<h*.44)text(c,cx,cy,'光球',11,'center');
  text(c,w-14,h-18,'光球半径  '+numeric(radiusM/auMeters,4)+' AU',11,'right','#ffd3a1');
  ruler(c,w,h,widthM);
}
function section(c,w,h,{sample,probe,widthM},geo){
  const {x,y,r,labels,full}=geo,levels=layersOf(sample);
  const selected=probe==null?-1:levels.findIndex(l=>l[1]>=probe);
  const bound=Math.hypot(w,h)*1.3;
  for(let j=levels.length-1;j>=0;j--){
    const [,edge,color]=levels[j],R=r*edge;
    if(R<.25)continue;
    const inner=(levels[j-1]?.[1]||0)*r;
    const grad=c.createRadialGradient(x,y,Math.min(bound,inner),x,y,Math.min(bound+1,R));
    grad.addColorStop(0,color);grad.addColorStop(.78,color+'c9');grad.addColorStop(1,color+'92');
    c.fillStyle=R>bound?color:grad;
    if(R>bound){c.fillRect(0,0,w,h);continue;}
    circle(c,x,y,R);c.fill();
    c.lineWidth=selected===j?2:1;c.strokeStyle=selected===j?'#fff8ce':'#fff5de88';c.stroke();
    // Schematic cells/striations distinguish a convective mantle and shells.
    const span=R-inner;
    if(span>10){
      c.save();c.clip();
      for(let k=0;k<Math.min(92,span*.85);k++){
        const rr=inner+(k+.5)*span/Math.min(92,span*.85);
        c.beginPath();
        for(let n=0;n<=176;n++){
          const a=tau*n/176;
          const t=rr+(j===levels.length-1?3:.65)*(Math.sin(17*a+k*.11)+.67*Math.sin(29*a-k*.14)+.28*Math.cos(51*a));
          c.lineTo(x+Math.cos(a)*t,y+Math.sin(a)*t);
        }
        c.strokeStyle=k%3?'#fff8de11':'#5a130e12';c.lineWidth=.8;c.stroke();
      }
      c.restore();
    }
  }
  if(r<4){
    line(c,[[x-6,y],[x+6,y]],'#fde7bc');line(c,[[x,y-6],[x,y+6]],'#fde7bc');
    text(c,x,y+23,'十字仅标示恒星位置',11,'center');
  }
  if(full&&r>30)levels.forEach(([name,edge],i)=>{
    const phi=labels?(i-(levels.length-1)*.5)*.45:(-1.4+i*1.65);
    const pos=i?((levels[i-1][1]+edge)*r/2):0;
    const u=x+Math.cos(phi)*pos,v=y+Math.sin(phi)*pos;
    const fill=i===selected?'#ffe8b8':'#e1e8ef';
    if(labels){
      const lx=w-135,ly=y+(i-(levels.length-1)/2)*Math.min(48,h*.18);
      line(c,[[u,v],[x+r+13,ly],[lx-11,ly]],fill,.85);
      text(c,lx,ly,name,13,'left',fill);
    }
    circle(c,u,v,labels?3.5:8);c.fillStyle=labels?fill:'#241e21de';c.fill();
    if(!labels)text(c,u,v,String(i+1),11,'center',fill);
  });
  if(probe!=null&&probe*r<bound){
    const px=x-probe*r*.866,py=y+probe*r*.5;
    circle(c,x,y,probe*r);c.strokeStyle='#ffffeeaf';c.setLineDash([3,5]);c.stroke();c.setLineDash([]);
    circle(c,px,py,4);c.fillStyle='#fff';c.fill();c.strokeStyle='#252320';c.stroke();
  }
  ruler(c,w,h,widthM);
  text(c,w-14,h-18,'层界示意',11,'right');
}
export function createRadialView(host,{onPick}){
  const canvas=document.createElement('canvas');host.append(canvas);
  canvas.setAttribute('role','img');
  let latest,geo,start;
  function paint(target,output=false){
    const w=host.clientWidth,h=host.clientHeight;
    if(!latest||!w||!h)return;
    const ratio=output?Math.min(3840/Math.max(w,h),Math.sqrt(8300000/(w*h))):Math.min(2,Math.max(1.25,devicePixelRatio));
    const W=Math.round(w*ratio),H=Math.round(h*ratio);
    if(target.width!==W||target.height!==H){target.width=W;target.height=H;}
    const c=target.getContext('2d');c.setTransform(W/w,0,0,H/h,0,0);
    c.fillStyle='#080e17';c.fillRect(0,0,w,h);
    const {sample,radiusM,widthM,orbit}=latest;
    for(let i=0;i<560;i++){
      c.fillStyle=i%3?'#c7d1f13a':'#a2ceff74';
      c.fillRect((i*3213.11%103)/103*w,(i*i*40.84%147)/147*h,1,1);
    }
    if(!sample.dataAvailable){
      text(c,w/2,h/2,'理论阶段没有可用的尺寸数据',13,'center');geo=null;return;
    }
    if(orbit){orbits(c,w,h,latest);geo=null;}
    else {geo=sectionGeometry(w,h,radiusM,widthM);section(c,w,h,latest,geo);}
    canvas.setAttribute('aria-label',sample.name+(orbit?'光球与内行星轨道':'过中心结构切面')+'，视场宽 '+fieldLength(widthM));
  }
  canvas.onpointerdown=e=>{start=e.isPrimary?[e.clientX,e.clientY]:null;};
  canvas.onpointerup=e=>{
    if(!geo||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
    const box=canvas.getBoundingClientRect();
    const r=Math.hypot(e.clientX-box.left-geo.x,e.clientY-box.top-geo.y)/geo.r;
    if(r<=1)onPick(clamp(r,0,1));
  };
  return {
    update(model){latest=model;paint(canvas);},
    async exportPng(){
      const out=document.createElement('canvas');paint(out,true);
      return {width:out.width,height:out.height,blob:await new Promise(resolve=>out.toBlob(resolve))};
    }
  };
}
