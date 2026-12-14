import { CRITICAL_B, MAX_B, B_SAMPLES, getRayTable, sampleInverseRadius } from './black-hole-rays.js';
import { INNER, OUTER, AZIMUTH_SAMPLES, RADIUS_SAMPLES, getEmission, spectralTable, rayShift, emissionCosine, limbDarkening, temperatureIndex, TEMP_MIN, QUASAR_Z } from './black-hole-emission.js';

const PI = Math.PI, TAU = 2 * PI;
const inverseInner = 1 / INNER, inverseOuter = 1 / OUTER;
const frames = new WeakMap();
const clamp01 = value => Math.max(0, Math.min(1, value));
const lineDistance = value => Math.abs(value - Math.round(value));

// Encode the exposed linear sRGB signal once; interpolation is finer than 8-bit output.
const srgb=new Uint8Array(8193);
for(let i=0;i<srgb.length;i++) {
  const c=i/8192;
  srgb[i]=Math.round(255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055));
}
const encode=c=>srgb[Math.round(clamp01(c)*8192)];
const metric=1e11;

function frameFor(context, width, height) {
  let frame = frames.get(context);
  if (!frame) {
    const canvas = document.createElement('canvas');
    frame = {canvas, context:canvas.getContext('2d'), pixels:null, key:null};
    frames.set(context, frame);
  }
  if (!frame.pixels || frame.canvas.width !== width || frame.canvas.height !== height) {
    frame.canvas.width = width;
    frame.canvas.height = height;
    frame.pixels = frame.context.createImageData(width, height);
    frame.key = null;
  }
  return frame;
}

function renderDisk(frame, startX, startY, dx, dy, yaw, pitch, phase, grid, standardLight, earth, ev, refine) {
  const rays=getRayTable(), {field:emission,base}=getEmission(), spectrum=spectralTable();
  const gain=2**ev/metric;
  const cosmologicalShift=earth?1/(1+QUASAR_Z):1;
  const halfPixel=.5*Math.max(dx,dy);
  let peakY=0;
  let red, green, blue, opacity;
  const {width, height, data} = frame.pixels;
  // Use the limit from above when the sightline is exactly in the disk plane.
  const sinPitch = Math.abs(pitch) < 1e-6 ? 1e-6 : Math.sin(pitch);
  const cosPitch = Math.cos(pitch), side = Math.sign(sinPitch);
  const impactScale = (B_SAMPLES - 1) / MAX_B;
  const radialScale = RADIUS_SAMPLES - 1;
  const angularScale = AZIMUTH_SAMPLES / TAU;

  function accumulate(right,up,shadowWidth) {
    const impactSquared=right*right+up*up, b=Math.sqrt(impactSquared);
    if(b>=MAX_B)return;
    const shadow=shadowWidth?clamp01(.5+(CRITICAL_B-b)/(2*shadowWidth)):Number(b<CRITICAL_B);
    if(b<1e-6) {opacity+=shadow;return;}

    const horizontal=right/b,vertical=up/b;
    const firstAngle=Math.atan2(Math.abs(sinPitch),-side*vertical*cosPitch);
    const coordinate=b*impactScale;
    const crossings=refine&&b<6?3:2;
    let remaining=1;
    for(let crossing=0;crossing<crossings;crossing++) {
      const angle=firstAngle+crossing*PI;
      const invR=sampleInverseRadius(rays,coordinate,angle);
      if(!(invR>0&&invR<.5))break;
      if(invR<inverseOuter||invR>inverseInner)continue;
      const radius=1/invR;
      // A fully covered disk blocks the rest of the ray. Only the outer
      // display fade can reveal an emitting intersection behind it.
      const cut=clamp01((OUTER-radius)/24);
      const fraction=cut*cut*(3-2*cut);
      if(!fraction)continue;
      emit(invR,radius,angle,horizontal,vertical,right,impactSquared,remaining*fraction);
      remaining*=1-fraction;
      if(!remaining)break;
    }
    opacity+=1-remaining*(1-shadow);
  }

  function emit(invR,radius,angle,horizontal,vertical,right,impactSquared,cover) {
    const sinAngle=Math.sin(angle),cosAngle=Math.cos(angle);
    const phi=yaw+Math.atan2(sinAngle*horizontal,cosAngle*cosPitch-sinAngle*vertical*sinPitch);
    // Keep the temperature pattern attached to the orbiting gas.
    const az=(phi-phase*(INNER/radius)**1.5)*angularScale;
    const azFloor=Math.floor(az),az0=azFloor&(AZIMUTH_SAMPLES-1);
    const az1=(az0+1)&(AZIMUTH_SAMPLES-1),azMix=az-azFloor;
    const rIndex=Math.sqrt((radius-INNER)/(OUTER-INNER))*radialScale;
    const rFloor=Math.min(RADIUS_SAMPLES-2,Math.floor(rIndex)),rMix=rIndex-rFloor;
    const ring=rFloor*AZIMUTH_SAMPLES,next=ring+AZIMUTH_SAMPLES;
    const e0=emission[ring+az0]+azMix*(emission[ring+az1]-emission[ring+az0]);
    const e1=emission[next+az0]+azMix*(emission[next+az1]-emission[next+az0]);
    const temperature=(base[rFloor]+rMix*(base[rFloor+1]-base[rFloor]))*(e0+rMix*(e1-e0));

    const local=rayShift(invR,right,cosPitch);
    const mu=emissionCosine(invR,impactSquared,-right*cosPitch,local);
    const received=temperature*(standardLight?1:local)*cosmologicalShift;
    const tIndex=received<TEMP_MIN?-1:temperatureIndex(received)*4;
    const rawY=tIndex<0?0:spectrum[tIndex+3]*limbDarkening(mu);

    peakY=Math.max(peakY,rawY*cover);
    if(tIndex<0)return;
    const x=rawY*gain,luminance=x/(1+x);
    const R=spectrum[tIndex],G=spectrum[tIndex+1],B=spectrum[tIndex+2];
    const max=luminance*Math.max(R,G,B);
    const sat=max>1?(1-luminance)/(max-luminance):1;
    let r=luminance*(1+(R-1)*sat),g=luminance*(1+(G-1)*sat),bl=luminance*(1+(B-1)*sat);
    if(grid && cover>.15 && (lineDistance(phi*12/TAU)<.016 || lineDistance((radius-INNER)/4)<.019)) {
      r=r*.55+.16;g=g*.55+.24;bl=bl*.55+.29;
    }
    red+=r*cover;green+=g*cover;blue+=bl*cover;
  }

  data.fill(0);
  for(let row=0,k=0;row<height;row++) {
    const up=startY-row*dy;
    for(let col=0;col<width;col++,k+=4) {
      const right=startX+col*dx;
      const b=Math.sqrt(right*right+up*up);
      if(b>=MAX_B)continue;
      red=green=blue=opacity=0;
      let samples=1;
      // Resolve the narrow, high-order structures near the critical impact
      // parameter without paying that cost across the entire outer disk.
      if(refine && Math.abs(b-CRITICAL_B)<.19+2*halfPixel) {
        samples=9;
        for(let y=-1;y<=1;y++) for(let x=-1;x<=1;x++) {
          accumulate(right+x*dx/3,up+y*dy/3,0);
        }
      } else {
        accumulate(right,up,halfPixel);
      }
      if(opacity<=0)continue;
      data[k]=encode(red/opacity);
      data[k+1]=encode(green/opacity);
      data[k+2]=encode(blue/opacity);
      data[k+3]=Math.round(255*opacity/samples);
    }
  }
  frame.context.putImageData(frame.pixels,0,0);
  return peakY;
}

export function drawBlackHole(ctx, {x=0,y=0,width,height,yaw=0,pitch=.23,shadowRadiusPx,
  centerX=x+width/2,centerY=y+height/2,phase=0,grid=false,standardLight=false,earth=false,ev=0,hd=false,moving=false,disk=true}) {
  if (!(width > 0 && height > 0 && shadowRadiusPx > .08)) return;
  if(!disk){
    ctx.save();ctx.fillStyle='black';ctx.beginPath();ctx.arc(centerX,centerY,shadowRadiusPx,0,TAU);ctx.fill();ctx.restore();
    return {columns:Math.round(width),rows:Math.round(height),moving,peakY:0};
  }
  const pxPerRg = shadowRadiusPx / CRITICAL_B, extent = pxPerRg * MAX_B;
  const left = Math.max(x, Math.floor(centerX-extent)), top = Math.max(y, Math.floor(centerY-extent));
  const right = Math.min(x+width, Math.ceil(centerX+extent)), bottom = Math.min(y+height, Math.ceil(centerY+extent));
  const w = right-left, h = bottom-top;
  if (w <= 0 || h <= 0) return;
  const dpr = ctx.getTransform().a;
  const budget = moving ? 96000 : hd ? 1650000 : 500000;
  const density = Math.min(dpr, Math.sqrt(budget/(w*h)));
  const columns = Math.max(1, Math.round(w*density)), rows = Math.max(1, Math.round(h*density));
  const frame = frameFor(ctx, columns, rows);
  const dx = w/columns/pxPerRg, dy = h/rows/pxPerRg;
  const startX = (left-centerX)/pxPerRg + dx*.5, startY = (centerY-top)/pxPerRg - dy*.5;
  const key = [startX,startY,dx,dy,yaw,pitch,phase,grid,standardLight,earth,ev,moving].join(',');
  if (frame.key !== key) {
    frame.peakY=renderDisk(frame,startX,startY,dx,dy,yaw,pitch,phase,grid,standardLight,earth,ev,!moving);
    frame.key = key;
  }
  ctx.drawImage(frame.canvas,left,top,w,h);
  return {columns,rows,moving,peakY:frame.peakY};
}

// Render the native output grid in strips, yielding between them instead of
// resizing or blocking the live view. The exported camera is fixed at click time.
export async function exportBlackHole(ctx,{width,height,scale,yaw,pitch,zoom,phase,grid,standardLight,earth=false,ev=0,disk=true},onProgress=()=>{}) {
  const canvas=ctx.canvas;
  const pxPerRg=.116*Math.min(width,height)*zoom*scale/CRITICAL_B;
  const centerX=width*scale/2, centerY=height*scale/2;
  if(!disk){
    ctx.fillStyle='black';ctx.beginPath();ctx.arc(centerX,centerY,pxPerRg*CRITICAL_B,0,TAU);ctx.fill();
    onProgress(1);return;
  }
  const extent=pxPerRg*MAX_B;
  const left=Math.max(0,Math.floor(centerX-extent)), right=Math.min(canvas.width,Math.ceil(centerX+extent));
  const top=Math.max(0,Math.floor(centerY-extent)), bottom=Math.min(canvas.height,Math.ceil(centerY+extent));
  const columns=right-left, rows=bottom-top;
  if(columns<=0||rows<=0) return;
  // Bound temporary allocations and work between event-loop turns.
  const block=Math.max(1,Math.min(96,Math.floor(125000/columns)));
  const stride=1/pxPerRg, tile=document.createElement('canvas');
  tile.width=columns; tile.height=block;
  const tileCtx=tile.getContext('2d'), full=tileCtx.createImageData(columns,block);
  const tail=rows%block?tileCtx.createImageData(columns,rows%block):full;
  const startX=(left+.5-centerX)*stride;
  ctx.save();
  ctx.resetTransform();
  try {
    for(let offset=0;offset<rows;offset+=block) {
      const count=Math.min(block,rows-offset);
      const pixels=count===block?full:tail;
      renderDisk({pixels,context:tileCtx},startX,(centerY-top-offset-.5)*stride,stride,stride,
        yaw,pitch,phase,grid,standardLight,earth,ev,true);
      ctx.drawImage(tile,0,0,columns,count,left,top+offset,columns,count);
      onProgress((offset+count)/rows);
      if(offset+count<rows) await new Promise(resolve=>setTimeout(resolve,0));
    }
  } finally {
    ctx.restore();
    tile.width=tile.height=1;
  }
}
