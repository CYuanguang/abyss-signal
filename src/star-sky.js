import { CRITICAL_B } from './black-hole-rays.js';

const TAU=2*Math.PI;
// Total Schwarzschild deflection from infinity to infinity. r0 is the outer
// turning radius. x=r0/r=1-t² removes the square-root endpoint singularity.
export function deflection(b,steps=160){
  if(!(b>CRITICAL_B)) return Infinity;
  if(b>1000) return 4/b+15*Math.PI/(4*b*b);
  const r0=2*b/Math.sqrt(3)*Math.cos(Math.acos(-CRITICAL_B/b)/3);
  let sum=0;
  for(let i=0;i<steps;i++){
    const t=(i+.5)/steps,x=1-t*t;
    sum+=1/Math.sqrt(1+x-2*(1+x+x*x)/r0);
  }
  return 4*sum/steps-Math.PI;
}
let bending;
const samples=4096, lo=-14, hi=Math.log(1000-CRITICAL_B);
export function bend(b) {
  if(b<=CRITICAL_B)return Infinity;
  if(b>=1000)return deflection(b);
  bending??=Float64Array.from({length:samples+1},(_,i)=>deflection(CRITICAL_B+Math.exp(lo+i/samples*(hi-lo))));
  const u=Math.max(0,(Math.log(b-CRITICAL_B)-lo)*samples/(hi-lo)),j=Math.min(samples-1,Math.floor(u));
  return bending[j]+(bending[j+1]-bending[j])*(u-j);
}

let skyPixels,loading;
const limited=typeof navigator!=='undefined'&&(navigator.connection?.saveData||(navigator.deviceMemory||8)<4);
const W=limited?2048:4096,H=W/2;
function loadSky(refresh) {
  if(!loading)loading=new Promise(resolve=>{
    const img=new Image();
    function build(){
      const c=document.createElement('canvas');
      c.width=W;c.height=H;
      const g=c.getContext('2d');
      g.fillStyle='#03060e';g.fillRect(0,0,W,H);
      if(img.naturalWidth){
        g.globalCompositeOperation='lighter';
        g.globalAlpha=.43;
        g.drawImage(img,0,0,W,H);
        g.globalAlpha=1;
      }
      // Repeatable, uniform solid-angle point field on the sky sphere. The
      // NASA map supplies the Milky Way, these stars are illustrative.
      let seed=4106;
      function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
      for(let i=0;i<(limited?5200:15400);i++){
        const x=rand()*W,y=Math.acos(2*rand()-1)*H/Math.PI;
        const t=rand()**9, c=rand()<.16?'252,207,162':rand()<.5?'168,203,255':'231,239,255';
        g.fillStyle='rgba('+c+','+(.19+.7*t)+')';
        const r=.66+t*.89;
        g.fillRect(x-r/2,y-r/2,r,r);
        if(t>.83){
          const glow=g.createRadialGradient(x,y,0,x,y,4);
          glow.addColorStop(0,'rgba('+c+',.36)');glow.addColorStop(1,'rgba('+c+',0)');
          g.fillStyle=glow;g.fillRect(x-4,y-4,8,8);
        }
      }
      skyPixels=g.getImageData(0,0,W,H).data;
      c.width=c.height=1;
      resolve();
    }
    img.onload=build;
    img.onerror=()=>{img.onerror=build;img.src=new URL('../assets/maps/stars-2020.jpg',import.meta.url).href;};
    img.src=new URL(limited?'../assets/maps/stars-2020.jpg':'../assets/maps/deep-sky.webp',import.meta.url).href;
  });
  loading.then(refresh);
}

// Perspective view on a distant sphere. For TON 618 the impact scale is
// shared with the thin disk. The background is composited behind every
// opaque disk crossing, and captured rays never sample the sky.
export function createSky(canvas,invalidate){
  let prev='',surface,radialKey='',projected;
  const buffer=document.createElement('canvas'), g=buffer.getContext('2d');
  const ctx=canvas.getContext('2d',{alpha:false});
  loadSky(()=>{prev='';invalidate();});
  function paint(w,h,ratio,cam={},shadow=0,moving=false,output=false){
    const {yaw=0,pitch=0,zoom=1}=cam;
    const key=[w,h,ratio,yaw,pitch,zoom,shadow,moving,output].join('/');
    if(key===prev)return;
    prev=key;
    const budget=output?4500000:moving?170000:1350000;
    const density=Math.min(ratio,Math.sqrt(budget/(w*h)));
    const nx=Math.max(1,Math.round(w*density)),ny=Math.max(1,Math.round(h*density));
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    if(!skyPixels){ctx.fillStyle='#070d17';ctx.fillRect(0,0,canvas.width,canvas.height);return;}
    if(buffer.width!==nx||buffer.height!==ny){
      buffer.width=nx;buffer.height=ny;surface=g.createImageData(nx,ny);
    }
    const data=surface.data, pano=skyPixels;
    const az=yaw+2.37,el=pitch-.56,ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el);
    const focal=Math.max(w,h)*.64*Math.pow(zoom,shadow?.65:.24), scale=CRITICAL_B/shadow;
    // Spherically symmetric bending depends on distance to the centre only.
    // Tabulate the direction every quarter CSS pixel and reuse through a drag.
    const keyR=[shadow,focal,w,h].join('/');
    if(shadow && radialKey!==keyR){
      radialKey=keyR;
      projected=new Float32Array(2*(Math.ceil(2*Math.hypot(w,h))+2));
      for(let j=Math.floor(4*shadow)+1;j<projected.length/2;j++){
        const r=j*.25,theta=Math.atan2(r,focal)-bend(r*scale);
        projected[2*j]=Math.sin(theta)/r;
        projected[2*j+1]=Math.cos(theta);
      }
    }
    for(let j=0,k=0;j<ny;j++){
      const y=(.5-(j+.5)/ny)*h;
      for(let i=0;i<nx;i++,k+=4){
        const x=((i+.5)/nx-.5)*w;
        let rx=x,ry=y,rz=focal;
        data[k+3]=255;
        if(shadow){
          const r=Math.sqrt(x*x+y*y);
          if(r<=shadow){data[k]=data[k+1]=data[k+2]=0;continue;}
          if(r-shadow<2){
            const theta=Math.atan2(r,focal)-bend(r*scale),q=Math.sin(theta)/r;
            rx=x*q;ry=y*q;rz=Math.cos(theta);
          }else{
            const l=Math.floor(r*4),k=2*l,t=r*4-l;
            const q=projected[k]+t*(projected[k+2]-projected[k]);
            rx=x*q;ry=y*q;rz=projected[k+1]+t*(projected[k+3]-projected[k+1]);
          }
        }
        const y1=ry*ce+rz*se,z1=rz*ce-ry*se;
        const dx=rx*ca+z1*sa,dz=z1*ca-rx*sa;
        const u=(1.5+Math.atan2(dx,dz)/TAU)*W,v=(.5-Math.atan2(y1,Math.sqrt(dx*dx+dz*dz))/Math.PI)*H;
        const ix=Math.floor(u),iy=Math.min(H-1,Math.floor(v));
        const p=4*(iy*W+(ix%W)),q=(ix+1)%W?4:4*(1-W),s=iy<H-1?4*W:0;
        const a=u-ix,b=v-iy;
        for(let ch=0;ch<3;ch++){
          const l=p+ch;
          data[k+ch]=(pano[l]*(1-a)+pano[l+q]*a)*(1-b)+(pano[l+s]*(1-a)+pano[l+s+q]*a)*b;
        }
      }
    }
    g.putImageData(surface,0,0);
    ctx.drawImage(buffer,0,0,canvas.width,canvas.height);
  }
  return {paint,ready:loading};
}
