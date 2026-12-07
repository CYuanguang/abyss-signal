import { sampleSunSurface } from './sun-surface.js';

const PI=Math.PI, TAU=2*PI;
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
// Rerasterize the surface as well as the labels on high-density displays and in exports.
const liveDpr=(w,h)=>Math.min(3,Math.max(1,globalThis.devicePixelRatio||1),Math.sqrt(5_000_000/(w*h)));
const ORANGE=[253,161,69], RED=[248,100,44], BLUE=[155,212,244];
const stages={
  'main-sequence':{size:.87,tint:ORANGE,core:.235,radiative:.70,labels:[['对流区',.85],['辐射区',.51],['氢聚变核心',.12]]},
  'subgiant':{size:.94,tint:[251,143,61],core:.16,shells:[.20],labels:[['膨胀包层',.81],['氢燃烧壳',.20],['收缩的氦核',.075]]},
  'red-giant':{size:1,tint:RED,core:.095,shells:[.14],labels:[['对流包层',.82],['氢燃烧壳',.14],['致密氦核',.045]]},
  'helium-burning':{size:.88,tint:[255,171,76],core:.19,shells:[.28],labels:[['恒星包层',.81],['氢燃烧壳',.28],['氦聚变核心',.10]]},
  'agb':{size:1,tint:[249,102,56],core:.10,shells:[.16,.26],labels:[['对流包层',.84],['氢燃烧壳',.26],['氦燃烧壳',.16],['碳氧核',.05]]},
  'envelope-ejection':{size:1,tint:BLUE,nebula:true,labels:[]},
  'white-dwarf':{size:.73,tint:[176,216,255],dwarf:true,core:.885,labels:[['轻元素外层',.92],['简并碳氧内核',.47]]},
  'cool-white-dwarf':{size:.73,tint:[194,162,128],dwarf:true,core:.50,labels:[['轻元素外层',.95],['碳氧物质',.72],['结晶区域',.28]]},
  'black-dwarf':{size:.73,tint:[75,84,102],dwarf:true,dark:true,core:.85,labels:[['微弱辐射的外层',.92],['冷却的简并内核',.46]]}
};
const rand=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const random=rand(434591), grid=new Float32Array(64**3);
for(let i=0;i<grid.length;i++)grid[i]=random();
function noise(x,y,z) {
  const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
  let a=x-ix,b=y-iy,c=z-iz;
  a*=a*(3-2*a);b*=b*(3-2*b);c*=c*(3-2*c);
  const X=ix&63,Y=(iy&63)<<6,Z=(iz&63)<<12;
  const X1=(ix+1)&63,Y1=((iy+1)&63)<<6,Z1=((iz+1)&63)<<12;
  const m=(p,q,t)=>p+(q-p)*t;
  return m(m(m(grid[X|Y|Z],grid[X1|Y|Z],a),m(grid[X|Y1|Z],grid[X1|Y1|Z],a),b),
    m(m(grid[X|Y|Z1],grid[X1|Y|Z1],a),m(grid[X|Y1|Z1],grid[X1|Y1|Z1],a),b),c);
}
function frame(yaw,pitch) {
  const s=Math.sin(yaw),c=Math.cos(yaw),v=Math.sin(pitch),u=Math.cos(pitch);
  return {R:[c,0,-s],U:[-s*v,u,-c*v],F:[s*u,v,c*u]};
}
const makeCanvas=()=>document.createElement('canvas');
function rgba(v,a){return 'rgba('+v.join(',')+','+a+')';}
function glow(ctx,x,y,r,c,amount) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,rgba(c,amount));g.addColorStop(.4,rgba(c,amount*.42));g.addColorStop(1,rgba(c,0));
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}

// Parallel-ray orthographic intersections with a sphere and three exposed
// section planes. Layer thicknesses have deliberately been expanded for visibility.
function makeDisk(id,m,section,n) {
  const out=makeCanvas();out.width=out.height=n;
  const ctx=out.getContext('2d'),img=ctx.createImageData(n,n),pixels=img.data,{R,U,F}=section;
  const tint=m.tint, dwarf=m.dwarf, dark=m.dark, solarColor=[0,0,0];
  const redGiant=id==='red-giant'||id==='agb';
  const cellSize=redGiant?8:id==='subgiant'?14:24;
  for(let py=0,k=0;py<n;py++) {
    const v=1-(py+.5)*2/n;
    for(let px=0;px<n;px++,k+=4) {
      const u=(px+.5)*2/n-1,rr=u*u+v*v;
      if(rr>1)continue;
      const depth=Math.sqrt(1-rr), ox=u*R[0]+v*U[0],oy=u*R[1]+v*U[1],oz=u*R[2]+v*U[2];
      let x=ox+depth*F[0],y=oy+depth*F[1],z=oz+depth*F[2],a,b,c;
      if(x>0&&y>0&&z>0) {
        const tx=-ox/F[0],ty=-oy/F[1],tz=-oz/F[2];
        const hit=Math.max(tx,ty,tz);
        if(hit < -depth-.0001)continue;
        x=ox+hit*F[0];y=oy+hit*F[1];z=oz+hit*F[2];
        const r=Math.sqrt(x*x+y*y+z*z),axis=hit===tx?0:hit===ty?1:2;
        const plane=[.74,.87,1][axis];
        const fine=noise(28*x,28*y,28*z)-.5;
        if(dwarf){
          const p=dark?.38:1;
          const crystal=(id==='cool-white-dwarf'||dark)&&r<m.core;
          const grains=crystal? Math.max(0,Math.cos(67*x+25*y)*Math.cos(30*y-40*z))*.10:0;
          const light=(.77+.17*(1-r)+.07*fine+grains)*plane*p;
          a=(r>.89?235:178)*light;b=(r>.89?229:199)*light;c=(r>.89?213:215)*light;
          if(Math.abs(r-m.core)<.008 || Math.abs(r-.90)<.006){a+=27*p;b+=29*p;c+=29*p;}
        }else{
          const turbulence=(noise(x*13,y*13,z*13)-.5)*.10+fine*.08;
          if(r<m.core){
            const active=id==='main-sequence'||id==='helium-burning';
            const heat=.90+.10*Math.sqrt(Math.max(0,1-r/m.core));
            a=(active?255:204)*heat;b=(active?235:202)*heat;c=(active?144:197)*heat;
          }else{
            const rad=m.radiative&&r<m.radiative;
            const band=rad ? .028*Math.cos(r*185):0;
            let brightness=.82+.18*(1-r)+turbulence+band;
            if(!rad){
              const filaments=noise(x*18+noise(y*4,z*4,3)*4,y*18,z*18);
              brightness+=.09*Math.cos(filaments*18);
            }
            a=rad?248:232;b=rad?(134+44*(1-r)):(86+39*r);c=rad?51:(38+13*r);
            a*=brightness;b*=brightness;c*=brightness;
          }
          for(const edge of (m.shells||[])){
            const d=Math.abs(edge-r),flare=Math.exp(-d*.88/.013);
            a+=(255-a)*flare;b+=(236-b)*flare;c+=(134-c)*flare;
          }
          if(m.radiative && Math.abs(r-m.radiative)<.005){a=255;b=181;c=86;}
          a*=plane;b*=plane;c*=plane;
        }
        const seam=Math.min(Math.abs(x)+(axis===0?1:0),Math.abs(y)+(axis===1?1:0),Math.abs(z)+(axis===2?1:0));
        if(seam<.009){a*=1.10;b*=1.1;c*=1.10;}
      }else if(id==='main-sequence'){
        sampleSunSurface(x,y,z,depth,0,n*.5,solarColor);
        [a,b,c]=solarColor;
      }else{
        const grain=noise(x*61,y*61,z*61),cells=noise(x*cellSize,y*cellSize,z*cellSize),large=noise(x*5,y*5,z*5);
        // Illustration only: cool evolved stars use larger, more irregular convective cells.
        const cellEdges=redGiant? .11*(1-Math.abs(2*cells-1))**2 : 0;
        const micro=n>=400 ? .045*(noise(x*173,y*173,z*173)-.5) : 0;
        const limb=.58+.42*Math.pow(depth,.60),scale=.79+.20*grain+.22*cells+.11*large+cellEdges+micro;
        if(dwarf){
          const shade=(dark ? .14+.12*depth : .74+.24*depth)*(.98+.02*grain);
          const rim=Math.exp(-(1-Math.sqrt(rr))*.9/.016);
          a=tint[0]*shade+rim*(dark?20:25);b=tint[1]*shade+rim*(dark?25:25);c=tint[2]*shade+rim*(dark?34:22);
          if(id==='white-dwarf'){a+=52*depth**1.8;b+=29*depth**1.8;}
        }else{
          const band=clamp((large-.42)*3), s=scale*(.91+.09*band)*limb;
          a=tint[0]*s; b=(tint[1]+36*cells)*s*s;c=(tint[2]+20*cells)*s*s;
        }
      }
      pixels[k]=a;pixels[k+1]=b;pixels[k+2]=c;pixels[k+3]=Math.min(255,depth*n*2*255);
    }
  }
  ctx.putImageData(img,0,0);return out;
}

function nebula(n) {
  const tile=makeCanvas();tile.width=tile.height=n;
  const ctx=tile.getContext('2d'),img=ctx.createImageData(n,n),data=img.data;
  for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k+=4){
    const dx=(x/n-.5)*2.35,dy=(y/n-.50)*2.35;
    const u=.946*dx-.325*dy,v=.325*dx+.946*dy;
    const r=Math.hypot(u,v*1.36),angle=Math.atan2(v*1.36,u);
    const q=noise(4*u,4*v,1),curl=noise(9*u+q,9*v-q,2),fine=noise(39*u+2*q,39*v+2*curl,1);
    const warp=.055*Math.sin(3*angle)+.020*Math.sin(9*angle)+.20*(q-.5)+.075*(curl-.5);
    const rim=Math.exp(-(((r-.73-warp)/.122)**2));
    const inner=Math.exp(-(((r-.48-warp*.58)/.20)**2));
    const halo=Math.exp(-(((r-.90-warp)/.15)**2));
    const ridges=(1-Math.abs(2*fine-1))**2;
    const strand=.35+.24*Math.cos(77*r+14*q+8*curl+3*angle)**2+.56*ridges;
    const alpha=clamp((rim*.96+inner*.55+halo*.21)*strand*(.48+.88*q));
    data[k]=24+rim*193+halo*26;data[k+1]=104+inner*106+rim*62;data[k+2]=142+inner*71-rim*44;data[k+3]=alpha*255;
  }
  ctx.putImageData(img,0,0);return tile;
}

function arrow(ctx,x1,y1,x2,y2,c) {
  const a=Math.atan2(y2-y1,x2-x1),s=5.2;
  ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=1.65;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(x2,y2);ctx.lineTo(x2-s*Math.cos(a-.43),y2-s*Math.sin(a-.43));ctx.lineTo(x2-s*Math.cos(a+.43),y2-s*Math.sin(a+.43));ctx.closePath();ctx.fill();
}
const gravity='#87c4d8',support='#ffc283';
function leader(ctx,sx,sy,x,y,text,font) {
  ctx.strokeStyle='rgba(191,199,204,.59)';ctx.lineWidth=.82;
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(x-9,y);ctx.lineTo(x-2,y);ctx.stroke();
  ctx.beginPath();ctx.arc(sx,sy,1.9,0,TAU);ctx.fillStyle='#f6e1c7';ctx.fill();
  ctx.strokeStyle='rgba(10,15,20,.8)';ctx.lineWidth=.68;ctx.stroke();
  ctx.fillStyle='#d1d7db';ctx.font=font;ctx.fillText(text,x+2,y);
}
function stars(ctx,w,h) {
  ctx.fillStyle='#080d12';ctx.fillRect(0,0,w,h);
  const rnd=rand(36711);
  for(let i=0,end=w*h/690;i<end;i++){
    const x=rnd()*w,y=rnd()*h,a=rnd(),r=.25+.58*a*a;
    ctx.fillStyle='rgba(187,206,219,'+(.14+.38*a)+')';
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
}

export function createStellarDiagram(container) {
  const canvas=makeCanvas(),ctx=canvas.getContext('2d');
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab;user-select:none;';
  canvas.tabIndex=0;canvas.setAttribute('role','img');
  canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Home');
  container.append(canvas);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),abort=new AbortController();
  let current='main-sequence',stage={},width=0,height=0,pixelRatio=1,disposed=false;
  let yaw=.41,pitch=.30,drag=null,moved=false,raf=0,fade=null,still=null,prevImage=null;
  let sample=null, surfaceTile=null, surfaceKey='', nebulaTile=null, nebulaSize=0;
  const compass='模型示意 · 非观测照片';
  function request(){if(!raf&&!disposed)raf=requestAnimationFrame(render);}
  function resize(){
    const box=container.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const w=Math.max(1,Math.round(box.width)),h=Math.max(1,Math.round(box.height)),p=liveDpr(w,h);
    if(w===width && h===height && p===pixelRatio)return;
    width=w;height=h;pixelRatio=p;canvas.width=Math.round(width*p);canvas.height=Math.round(height*p);
    still=null;prevImage=null;fade=null;request();
  }
  function draw({w=width,h=height,ratio=pixelRatio,exporting=false,attribution=compass}={}) {
    const id=current,m=stages[id],mini=w<450;
    const stageCanvas=makeCanvas();
    stageCanvas.width=Math.round(w*ratio);stageCanvas.height=Math.round(h*ratio);
    const g=stageCanvas.getContext('2d');
    g.scale(stageCanvas.width/w,stageCanvas.height/h);
    g.imageSmoothingQuality='high';
    stars(g,w,h);
    const r0=Math.min(w*(mini?.273:.253),h*.375);
    const modelRadius=sample?.radiusSolar;
    const size=modelRadius>0?clamp(.83+.083*Math.log10(modelRadius),.62,1.04):m.size;
    const r=r0*size;
    const cx=(mini?.370:.398)*w,cy=h*.505;
    const basis=frame(yaw,pitch);
    const font=(mini?'10.5':'12')+'px "Microsoft YaHei", system-ui, sans-serif';
    g.textBaseline='middle';g.font=font;
    g.fillStyle='#8e9aa4';g.fillText(m.nebula?'气体与遗骸示意':'拖动旋转剖面',14,18);
    g.textAlign='right';g.fillStyle='#83909a';g.fillText(m.dwarf?'遗骸放大示意':'尺寸不按比例',w-14,18);g.textAlign='left';
    if(m.nebula){
      const span=r*2.52;
      const n=clamp(Math.ceil(r0*2.62*ratio/32)*32,192,exporting?2304:960);
      let art;
      if(exporting) art=nebula(n);
      else {
        if(nebulaSize!==n){nebulaTile=nebula(n);nebulaSize=n;}
        art=nebulaTile;
      }
      g.drawImage(art,cx-span/2,cy-span/2,span,span);
      glow(g,cx,cy,r*.24,[114,193,251],.84);
      g.fillStyle='#dff8ff';g.beginPath();g.arc(cx,cy,Math.max(2.3,r*.032),0,TAU);g.fill();
    }else{
      if(!m.dark) {
        const corona=g.createRadialGradient(cx,cy,r*.87,cx,cy,r*(m.dwarf?1.38:1.46));
        corona.addColorStop(0,rgba(m.tint,.42));corona.addColorStop(.24,rgba(m.tint,m.dwarf?.17:.25));corona.addColorStop(.61,rgba(m.tint,.065));corona.addColorStop(1,rgba(m.tint,0));
        g.fillStyle=corona;g.fillRect(cx-1.5*r,cy-1.5*r,3*r,3*r);
      }
      const n=clamp(Math.ceil(2*r0*ratio/32)*32,128,exporting?2560:drag?320:1536);
      let art;
      if(exporting)art=makeDisk(id,m,basis,n);
      else {
        const key=[id,n,yaw,pitch].join('/');
        if(key!==surfaceKey){surfaceTile=makeDisk(id,m,basis,n);surfaceKey=key;}
        art=surfaceTile;
      }
      g.drawImage(art,cx-r,cy-r,2*r,2*r);
    }
    const xLegend=w*(mini?.704:.717);
    const labels=m.nebula?[['电离气体包层',.77],['裸露的热核心',.02]]:m.labels;
    const spread=Math.min(mini?31:39,h*.102),middle=cy-h*.03;
    labels.forEach(([name,f],k)=>{
      // The annotated section is z = 0, facing the camera. Leaders terminate on the named layer.
      const theta=(53-7*k)*PI/180,x=f*Math.cos(theta),y=f*Math.sin(theta);
      const sx=m.nebula?cx+(k===0?r*.64:0):cx+r*(basis.R[0]*x+basis.R[1]*y);
      const sy=m.nebula?cy-(k===0?r*.37:0):cy-r*(basis.U[0]*x+basis.U[1]*y);
      leader(g,sx,sy,xLegend,middle+(k-(labels.length-1)/2)*spread,name,font);
    });
    const a=2.70,ax=Math.cos(a),ay=Math.sin(a),base=m.nebula ? .70 : .82;
    const lx=cx+r*base*ax,ly=cy+r*base*ay,ar=Math.min(r*.32,37);
    g.save();g.shadowColor='rgba(7,12,15,.95)';g.shadowBlur=2;g.shadowOffsetY=.7;
    for(const [sense,color] of [[-1,gravity],[1,support]]) {
      arrow(g,lx+sense*ax*3,ly+sense*ay*3,lx+sense*ax*ar,ly+sense*ay*ar,color);
    }
    g.restore();
    const left='向内引力', right=m.nebula?'气体外流速度':m.dwarf?'简并压强梯度力':'向外压强梯度力';
    const legendW=g.measureText(left).width+g.measureText(right).width+65,start=(w-legendW)/2,y=h-17;
    arrow(g,start+14,y,start,y,gravity);g.fillStyle='#b8c5cd';g.fillText(left,start+20,y);
    const next=start+42+g.measureText(left).width;
    arrow(g,next,y,next+14,y,support);g.fillStyle='#c6c0b6';g.fillText(right,next+19,y);
    if(exporting) {
      g.textAlign='left';
      g.fillStyle='#d8e3eb';g.font='600 18px "Microsoft YaHei", system-ui, sans-serif';
      g.fillText(stage.name||'太阳演化',14,42,w-28);
      g.fillStyle='#99aebc';g.font='11px "Microsoft YaHei", system-ui, sans-serif';
      g.textAlign='right';g.fillText(String(attribution||compass),w-15,h-39,w-30);
    }
    return stageCanvas;
  }
  async function exportPng({width:requestedWidth=3840,height:requestedHeight=2160,attribution=compass}={}) {
    if(disposed)throw new Error('Stellar diagram was disposed');
    if(!Number.isFinite(requestedWidth)||!Number.isFinite(requestedHeight)||
       requestedWidth<320||requestedHeight<240||requestedWidth>8192||requestedHeight>8192||
       requestedWidth*requestedHeight>18_000_000)throw new RangeError('Unsupported export dimensions');
    const outW=Math.round(requestedWidth),outH=Math.round(requestedHeight);
    // Use a separate render target with the exact requested dimensions.
    const ratio=outW/Math.min(1200,outW),w=outW/ratio,h=outH/ratio;
    const result=draw({w,h,ratio,exporting:true,attribution});
    const blob=await new Promise((resolve,reject)=>result.toBlob(value=>
      value ? resolve(value) : reject(new Error('PNG encoder failed')),'image/png'));
    return {blob,width:result.width,height:result.height};
  }
  function render(now){
    raf=0;if(disposed||!width||!height)return;
    if(!still)still=draw();
    ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(still,0,0);
    if(prevImage&&fade!==null) {
      const t=clamp((now-fade)/290);
      if(t<1) {ctx.globalAlpha=(1-t)**2;ctx.drawImage(prevImage,0,0);ctx.globalAlpha=1;request();}
      else {prevImage=null;fade=null;}
    }
  }
  function update(next,index,reading=null) {
    if(disposed)return;
    const id=next?.id in stages?next.id:Object.keys(stages)[index]||'main-sequence';
    stage=next||{};
    if(sample?.radiusSolar!==reading?.radiusSolar)still=null;
    sample=reading;
    const m=stages[id];
    canvas.setAttribute('aria-label',(stage.name||'恒星阶段')+'。'+(m.nebula?'包层向外喷出，中心留下热遗骸。':m.labels.map(([name])=>name).reverse().join('、')+'。左右上下方向键可调整剖面角度。')+' 图示尺寸不按比例。');
    if(current!==id){
      prevImage=reduced.matches?null:still;fade=prevImage?performance.now():null;
      current=id;still=null;drag=null;canvas.style.cursor=m.nebula?'default':'grab';
    }
    resize();request();
  }
  function orbit(dx,dy){yaw=clamp(yaw+dx*.006,.17,.99);pitch=clamp(pitch+dy*.005,.12,.73);still=null;request();}
  const on=(event,fn)=>canvas.addEventListener(event,fn,{signal:abort.signal});
  on('pointerdown',e=>{
    if(stages[current].nebula||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};moved=false;canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
  });
  on('pointermove',e=>{if(drag&&drag.id===e.pointerId){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;moved||=Math.abs(dx)+Math.abs(dy)>0;drag.x=e.clientX;drag.y=e.clientY;if(moved)orbit(dx,dy);}});
  const end=()=>{if(drag){drag=null;canvas.style.cursor='grab';if(moved){still=null;request();}}};on('pointerup',end);on('pointercancel',end);
  on('keydown',e=>{
    if(stages[current].nebula)return;
    if(!['Home','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home'){yaw=.41;pitch=.30;still=null;request();}
    else orbit(({ArrowLeft:-8,ArrowRight:8})[e.key]||0,({ArrowUp:7,ArrowDown:-7})[e.key]||0);
  });
  const observer=new ResizeObserver(resize);observer.observe(container);resize();update({id:current},0);
  return {update,exportPng,destroy(){disposed=true;observer.disconnect();abort.abort();cancelAnimationFrame(raf);canvas.remove();still=prevImage=surfaceTile=nebulaTile=null;}};
}
