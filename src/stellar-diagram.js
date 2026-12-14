import {createPlasma} from './stellar-plasma.js';
import {clamp} from './solar-clock.js';
import {sampleSunSurface} from './sun-surface.js';

const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const tau=2*Math.PI;
export function appearance(s,{yaw=.19,pitch=.23,zoom=1}={},clock=0){
  const {x}=s,heat=s.tempK??0;
  // Tie surface motion to the playhead so scrubbing back restores the same frame.
  clock+=(x-2)*8.5;
  const proto=1-smooth(.05,.94,x);
  const gas=smooth(6.34,6.96,x)*(1-smooth(7.34,7.99,x));
  const dwarf=smooth(6.47,6.95,x);
  const dark=s.dataAvailable?0:1;
  const giant=1-smooth(2600,5590,heat);
  const tint=[1.04,mix(.31,.708,1-giant),mix(.075,.246,1-giant)];
  let radius=.382+.019*Math.log10(s.radiusSolar||.013);
  radius=mix(radius,.188,proto);
  radius=mix(radius,.211,dwarf);
  radius=mix(radius,.044,gas);
  if(dark)radius=.197;
  return {yaw,pitch,zoom,clock,radius:radius*zoom,tint,proto,gas,giant,dwarf,dark,heat};
}

function randomSequence(){
  let seed=437;
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
function glow(ctx,x,y,r,rgb,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  for(const [offset,value] of [[0,1],[.34,.4],[1,0]])g.addColorStop(offset,'rgba('+rgb+','+value*alpha+')');
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
// The fallback raycasts the sphere in local coordinates. It is also used for
// the small chapter previews, without allocating additional WebGL contexts.
export function paintStar(canvas,p,mini=false,moving=false){
  const {width:w,height:h}=canvas,ctx=canvas.getContext('2d'),cx=w/2,cy=h/2;
  const {radius,gas,dark,tint,proto,dwarf,yaw,pitch,clock,heat}=p;
  const size=Math.min(w,h),r=radius*size,rand=randomSequence();
  ctx.clearRect(0,0,w,h);
  if(!mini){
    ctx.fillStyle='#060b14';ctx.fillRect(0,0,w,h);
    for(let i=0;i<Math.min(2300,w*h/420);i++){
      ctx.fillStyle='rgba(201,221,250,'+(.11+rand()**5*.61)+')';
      ctx.fillRect(rand()*w,rand()*h,1.3,1.3);
    }
  }
  const hue=dark?'87,118,136':dwarf>.5?(heat>5000?'145,205,255':'220,150,80'):'255,111,26';
  glow(ctx,cx,cy,r*(mini?1.33:1.96),hue,dark?.24:.76);
  if(gas||proto){
    ctx.save();ctx.translate(cx,cy);ctx.rotate(gas?-.55:-.28);ctx.globalCompositeOperation='lighter';
    for(let i=0,n=mini?380:3800;i<n;i++){
      const a=rand()*tau,scale=gas?.43:.51;
      const m=size*scale*p.zoom*(gas?.7+.19*Math.sin(a*2)+.14*rand():.39+.71*rand());
      const y=Math.sin(a)*m*(gas?.69:.18+pitch*.19);
      const color=gas?(rand()>.45?'78,157,225':'232,92,77'):'209,132,86';
      glow(ctx,Math.cos(a)*m,y,size*(.014+rand()*.044),color,(gas||proto)*(mini?.26:.043));
    }
    ctx.restore();
  }
  if(!dark&&!dwarf&&!mini){
    ctx.save();ctx.translate(cx,cy);
    for(let j=0;j<147;j++){
      ctx.rotate(tau/147);
      ctx.save();ctx.scale(1,.06+rand()*.13);
      glow(ctx,r*.96,0,r*(.14+rand()*.51),hue,rand()*.24);
      ctx.restore();
    }
    ctx.restore();
  }
  const length=Math.max(2,Math.min(moving?200:820,Math.ceil(2*r)));
  const tile=document.createElement('canvas');tile.width=tile.height=length;
  const g=tile.getContext('2d'),image=g.createImageData(length,length),rgb=[0,0,0];
  const cs=Math.cos(yaw),sn=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  for(let j=0,k=0;j<length;j++)for(let i=0;i<length;i++,k+=4){
    const a=2*(i+.5)/length-1,b=1-2*(j+.5)/length;
    const z=Math.sqrt(1-a*a-b*b);
    if(!Number.isFinite(z))continue;
    const c=cp*z-sp*b;
    sampleSunSurface(a*cs+c*sn,b*cp+sp*z,c*cs-a*sn,z,clock,r,rgb);
    const white=heat>5900?[181,218,255]:[201,135,87];
    for(let v=0;v<3;v++){
      const value=rgb[v]*tint[v]/[1,.7,.245][v];
      image.data[k+v]=dark?4+(1-z)**3*[21,26,38][v]:mix(value,white[v]*(.63+.42*z),dwarf);
    }
    image.data[k+3]=255;
  }
  g.putImageData(image,0,0);
  ctx.drawImage(tile,cx-r,cy-r,2*r,2*r);
  tile.width=tile.height=1;
}

export function createStellarDiagram(host){
  let canvas,drawGPU,current,frame=0,timer=0,seconds=0,last=0;
  let visible=false,active=false,spinning=false,busy=false;
  function setup(webgl){
    canvas?.remove();
    canvas=document.createElement('canvas');host.append(canvas);
    canvas.setAttribute('role','img');
    drawGPU=null;
    if(webgl){
      try{drawGPU=createPlasma(canvas);}catch(error){console.warn('太阳演化使用软件绘制',error);return setup(false);}
      if(drawGPU)canvas.addEventListener('webglcontextlost',()=>{setup(false);invalidate();},{once:true});
    }
    host.dataset.backend=drawGPU?'webgl2':'software';
  }
  setup(true);
  function paint(width,height,output=false){
    if(!current||!width||!height)return;
    const moving=!output&&(busy||spinning);
    const budget=drawGPU?(moving?805000:2100000):(moving?350000:880000);
    const dpr=output?Math.min(3840/Math.max(width,height),Math.sqrt(8300000/(width*height))):
      Math.min(Math.max(1.25,devicePixelRatio),2.4,Math.sqrt(budget/(width*height)));
    const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const {sample,view}=current;
    const p=appearance(sample,view,seconds);
    if(drawGPU)drawGPU(p);else paintStar(canvas,p,false,moving);
    canvas.setAttribute('aria-label',sample.name+'外观示意，可旋转和缩放');
  }
  function tick(now){
    frame=0;clearTimeout(timer);
    if(!active||!visible||host.hidden||document.hidden){last=0;return;}
    if(spinning&&current){
      const dt=last?Math.min(.16,(now-last)/1000):0;
      current.view.yaw+=dt*.089;seconds+=dt;
      last=now;
      timer=setTimeout(invalidate,drawGPU?32:100);
    }else last=0;
    paint(host.clientWidth,host.clientHeight);
  }
  function invalidate(){if(!frame&&active)frame=requestAnimationFrame(tick);}
  new ResizeObserver(invalidate).observe(host);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;invalidate();}).observe(host);
  document.addEventListener('visibilitychange',invalidate);
  return {
    update(sample,view,moving,rotate){
      current={sample,view};busy=moving;spinning=rotate;active=true;invalidate();
    },
    pause(){
      clearTimeout(timer);cancelAnimationFrame(frame);frame=last=0;active=false;
    },
    async exportPng(){
      const w=host.clientWidth,h=host.clientHeight;
      if(!current||!w||!h)throw Error('星图不可见');
      paint(w,h,true);
      const width=canvas.width,height=canvas.height;
      const blob=await new Promise(resolve=>{canvas.toBlob(resolve);invalidate();});
      return {width,height,blob};
    }
  };
}
