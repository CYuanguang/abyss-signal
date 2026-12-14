import { Vector3 } from './vendor/three.module.min.js';
import { mapDistance, TAU } from './space-math.js';

export const regions=[
  {label:'小行星带',count:1380,inner:2.1,outer:3.3,ring:[6.21,6.69],thickness:.013,tint:'219,196,165'},
  {label:'柯伊伯带',count:1340,inner:30,outer:50,ring:[13.95,15.4],thickness:.036,tint:'153,197,224'},
  {label:'离散盘',count:1520,inner:45,outer:1000,ring:[15,23],thickness:.22,tint:'171,177,217'},
  {label:'奥尔特云',count:2800,inner:2000,outer:100000,ring:[25,35],thickness:1,tint:'155,193,209'}
];
// The point sets represent broad reservoirs, not measured small-body positions.
function populate(region) {
  let seed=region.count*17;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const output=new Float32Array(region.count*5);
  for(let i=0;i<output.length;i+=5){
    const a=rand()*TAU;
    const y=region.thickness===1?rand()*2-1:(rand()+rand()+rand()-1.5)*region.thickness;
    const r=Math.sqrt(1-y*y);
    output.set([Math.cos(a)*r,y,Math.sin(a)*r,rand(),.36+.84*rand()],i);
  }
  return output;
}
const clouds=regions.map(populate);
export function drawRegions(ctx,camera,w,h,pixels,physical,zoom,labels) {
  const m=camera.matrixWorldInverse.elements;
  ctx.save();
  const distant=zoom<.72&&!physical;
  ctx.font='12px "Microsoft YaHei",sans-serif';
  for(const [i,r] of regions.entries()){
    if((i>1&&!distant)||(physical&&zoom>3))continue;
    const a=clouds[i],alpha=(i<2?1:Math.min(1,(.72-zoom)*5));
    let minScore=Infinity,targetX,targetY;
    const anchor=w/2+(i-1.5)*Math.min(152,w*.235);
    ctx.fillStyle='rgb('+r.tint+')';
    for(let j=0;j<a.length;j+=5){
      const radius=physical?(r.inner+(r.outer-r.inner)*a[j+3])*mapDistance(1,true):r.ring[0]+(r.ring[1]-r.ring[0])*a[j+3];
      const k=radius*pixels;
      const x=w/2+k*(a[j]*m[0]+a[j+1]*m[4]+a[j+2]*m[8]);
      const y=h/2-k*(a[j]*m[1]+a[j+1]*m[5]+a[j+2]*m[9]);
      if(x<1||x>=w||y<0||y>=h)continue;
      const score=Math.abs(x-anchor)*2+y;
      if(y>88&&score<minScore){minScore=score;targetX=x;targetY=y;}
      const size=a[j+4]*(i===0?1.24:1.05);
      ctx.globalAlpha=alpha*(i===0?.54:i===1?.33:.44);
      ctx.fillRect(x,y,size,size);
    }
    if(labels&&distant&&targetX!==undefined){
      const y=66;
      ctx.globalAlpha=alpha*.64;
      ctx.beginPath();ctx.moveTo(anchor,y+5);ctx.lineTo(targetX,targetY);
      ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.65;ctx.stroke();
      ctx.globalAlpha=alpha;ctx.textAlign='center';ctx.fillText(r.label,anchor,y);
    }
  }
  ctx.restore();
}

export function orbitTrace(data,at,step,axis){
  // Trace an approximately complete revolution, including the ends of
  // the time interval. Use actual radius and inclination, then compress a.
  const n=data.length/6,idx=Math.min(n-2,Math.round(at/step));
  const speed=Math.hypot(...data.subarray(idx*6+3,idx*6+6));
  const count=Math.min(n-1,Math.ceil(TAU*axis/speed*1000/step*1.15));
  const start=Math.max(0,Math.min(n-1-count,idx-Math.floor(count/2)));
  const out=[],a=new Vector3(),b=new Vector3();
  const divisions=Math.max(1,Math.ceil(135/count));
  let angle=0;
  for(let i=start;i<=start+count;i++){
    const j=i*6;
    for(let k=0;k<divisions&&i<n-1;k++){
      const u=k/divisions,v=1-u,dt=step/1000;
      const at=d=>v*v*((1+2*u)*data[j+d]+u*dt*data[j+d+3])+u*u*((1+2*v)*data[j+d+6]-v*dt*data[j+d+9]);
      a.set(at(0),at(2),-at(1)).divideScalar(axis);
      if(out.length)angle+=a.angleTo(b);
      if(angle>TAU)return out;
      out.push(a.clone());
      b.copy(a);
    }
  }
  return out;
}
