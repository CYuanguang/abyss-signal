import { fieldLength, rulerLength } from './observation-scale.js';
import { structureLayers } from '../data/solar-interior.js';

export function lengthLabel(meters) {
  if (!(meters > 0)) return '—';
  const scales = [
    [1e9, '百万 km'],
    [1e3, 'km'],
    [1, 'm'],
    [1e-2, 'cm'],
    [1e-3, 'mm'],
    [1e-6, 'μm'],
    [1e-9, 'nm'],
    [1e-12, 'pm'],
    [1e-15, 'fm'],
  ];
  const [unit, label] = scales.find(([value]) => meters >= value) ?? scales.at(-1);
  return (
    new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 3 }).format(meters / unit) +
    ' ' +
    label
  );
}


export function sectionGeometry(w,h,radiusM,widthM) {
  const pxPerM = w/widthM, radiusPx=radiusM*pxPerM;
  const full = radiusPx <= Math.min(w,h)*.48;
  const leaderRail = full && radiusPx >= 34 && (w - 2*radiusPx) >= 206 && h >= 200;
  const cx = leaderRail ? (w-166)/2 : w/2, cy = h/2;
  return {cx,cy,pxPerM,radiusPx,leaderRail,full};
}
const face='"Microsoft YaHei", system-ui, sans-serif';
const tau=Math.PI*2;
function segment(ctx,x,y,u,v) {
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
}
function arc(ctx,x,y,r) {
  ctx.beginPath();ctx.arc(x,y,r,0,tau);
}
function badge(ctx,x,y,n,selected) {
  arc(ctx,x,y,9);
  ctx.fillStyle=selected?'#fcdfab':'#17232b';
  ctx.fill();
  ctx.strokeStyle=selected?'#fff0cb':'#eecb93';
  ctx.lineWidth=1.1;ctx.stroke();
  ctx.font='600 11px '+face;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=selected?'#2b2119':'#fff1d8';ctx.fillText(n,x,y+.2);
}
function drawSection(ctx,w,h,{sample,radiusM,widthM,probe},geo) {
  const {cx,cy,pxPerM,radiusPx,leaderRail,full}=geo;
  const layers=structureLayers[sample.stageIndex];
  const selected=Number.isFinite(probe)?layers.findIndex(([,r])=>probe<=r):-1;
  const bound=Math.hypot(w,h)*1.1;
  const bg=ctx.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#121d25');bg.addColorStop(1,'#080f15');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  for(let i=layers.length-1;i>=0;i--){
    const [,edge,color]=layers[i], r=edge*radiusPx;
    if(r>=bound){
      ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
      continue;
    }
    if(r<.3)continue;
    const shade=ctx.createRadialGradient(cx-r*.28,cy-r*.34,0,cx,cy,r);
    shade.addColorStop(0,color);
    shade.addColorStop(1,color+'af');
    arc(ctx,cx,cy,r);
    ctx.fillStyle=shade;ctx.fill();
    ctx.strokeStyle=i===layers.length-1?'#ffd6a4':'#fff0ce9a';
    ctx.lineWidth=i===layers.length-1?1.45:1;ctx.stroke();
  }
  ctx.strokeStyle='#10161e32';ctx.lineWidth=1;ctx.setLineDash([4,6]);
  segment(ctx,0,cy,w,cy);segment(ctx,cx,0,cx,h);
  ctx.setLineDash([]);
  if(radiusPx<3){
    ctx.strokeStyle='#d7e5ed';
    segment(ctx,cx-6,cy,cx+6,cy);segment(ctx,cx,cy-6,cx,cy+6);
    ctx.font='11px '+face;ctx.fillStyle='#d8e3e8';ctx.textAlign='center';
    ctx.fillText('天体在此尺度下不足数像素，十字仅标示位置',cx,cy+22);
  }
  if(selected>=0){
    const inner=(layers[selected-1]?.[1]??0)*radiusPx;
    const outer=layers[selected][1]*radiusPx;
    ctx.strokeStyle='#fff4d1';ctx.lineWidth=1.65;
    for(const edge of [inner,outer]) if(edge>1&&edge<bound){arc(ctx,cx,cy,edge);ctx.stroke();}
    const p=probe*radiusPx, a=Math.PI/3;
    const x=cx+Math.cos(a)*p, y=cy+Math.sin(a)*p;
    if(x<w-5&&y<h-5){arc(ctx,x,y,4.5);ctx.fillStyle='#101d28';ctx.fill();ctx.stroke();}
  }
  if(full && radiusPx>25){
    const rowStep=Math.min(39, (h-82)/layers.length);
    const railX=w-152;
    layers.forEach(([name,outer,color],i)=>{
      const inner=layers[i-1]?.[1]??0;
      const theta=leaderRail ? (i-(layers.length-1)/2)*.33 : -Math.PI/2 + (i%2===0?-1:1)*i*.63;
      const depth=i===0 ? 0 : (inner+outer)/2;
      const x=cx+Math.cos(theta)*depth*radiusPx,y=cy+Math.sin(theta)*depth*radiusPx;
      if(leaderRail){
        const ry=cy+(i-(layers.length-1)/2)*rowStep;
        ctx.strokeStyle=i===selected?'#fff0cb':'#adc3ce9a';ctx.lineWidth=i===selected?1.55:.95;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(railX-34,ry);ctx.lineTo(railX-12,ry);ctx.stroke();
        arc(ctx,x,y,2.6);ctx.fillStyle='#ffebca';ctx.fill();
        badge(ctx,railX,ry,i+1,i===selected);
        ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='600 13px '+face;
        ctx.fillStyle='#f3ebdc';ctx.fillText(name,railX+16,ry);
      }else if(i===0 || depth*radiusPx>14){
        badge(ctx,x,y,i+1,i===selected);
      }
    });
  }
  const tag='过中心切面';
  ctx.textBaseline='middle';ctx.textAlign='left';ctx.font='600 11px '+face;
  ctx.fillStyle='#0c1720e9';ctx.fillRect(10,10,94,23);
  ctx.fillStyle='#d4e6ec';ctx.fillText(tag,18,22);
  if(full&&leaderRail){
    ctx.textAlign='right';ctx.fillStyle='#b6cbd5';ctx.font='11px '+face;
    ctx.fillText('颜色区分结构 · 层界为示意',w-16,22);
  }
  const rulerM=rulerLength(widthM,w,Math.min(100,w*.25)), len=rulerM*pxPerM;
  ctx.fillStyle='#0c1720ed';ctx.fillRect(10,h-40,Math.max(105,len+18),30);
  ctx.textAlign='left';ctx.font='11px '+face;ctx.fillStyle='#deeaf0';
  ctx.fillText(fieldLength(rulerM),18,h-31);
  ctx.strokeStyle='#e5edf0';ctx.lineWidth=1;
  segment(ctx,18,h-20,18+len,h-20);segment(ctx,18,h-24,18,h-18);segment(ctx,18+len,h-24,18+len,h-18);
}

export function createRadialView(host,{onPick}) {
  const canvas=document.createElement('canvas');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','过恒星中心的等比例切面。下方可用键盘选择各层。');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none';
  host.append(canvas);
  let current=null, projection=null, tap=null;
  function paint(target=canvas,forced=0) {
    const w=host.clientWidth,h=host.clientHeight;
    if(!current||host.hidden||!w||!h)return;
    const dpr=forced||Math.min(devicePixelRatio||1,3,Math.sqrt(5000000/(w*h)));
    const dw=Math.round(w*dpr),dh=Math.round(h*dpr);
    if(target.width!==dw||target.height!==dh){target.width=dw;target.height=dh;}
    const ctx=target.getContext('2d');
    ctx.setTransform(dw/w,0,0,dh/h,0,0);
    const geo=sectionGeometry(w,h,current.radiusM,current.widthM);
    if(target===canvas)projection=geo;
    drawSection(ctx,w,h,current,geo);
  }
  canvas.addEventListener('pointerdown',e=>{if(e.isPrimary)tap={x:e.clientX,y:e.clientY};});
  canvas.addEventListener('pointercancel',()=>{tap=null;});
  canvas.addEventListener('pointerup',e=>{
    if(!e.isPrimary)return;
    const start=tap;tap=null;
    if(!projection||!start||Math.hypot(e.clientX-start.x,e.clientY-start.y)>6)return;
    const box=canvas.getBoundingClientRect(), {cx,cy,radiusPx}=projection;
    const r=Math.hypot(e.clientX-box.left-cx,e.clientY-box.top-cy)/radiusPx;
    if(r<=1)onPick(r);
  });
  const observer=new ResizeObserver(()=>paint());
  observer.observe(host);
  return {
    update(options){current=options;paint();},
    async exportPng(){
      const w=host.clientWidth,h=host.clientHeight;
      if(!w||!h||!current)throw new Error('No visible radial view');
      const target=document.createElement('canvas');
      paint(target,Math.min(3840/Math.max(w,h),Math.sqrt(8300000/(w*h))));
      const blob=await new Promise(resolve=>target.toBlob(resolve,'image/png'));
      return {blob,width:target.width,height:target.height};
    },
    destroy(){observer.disconnect();canvas.remove();},
  };
}
