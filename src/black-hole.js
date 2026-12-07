import { CRITICAL_B, MAX_B, B_SAMPLES, getRayTable, sampleInverseRadius } from './black-hole-rays.js';
import { INNER, OUTER, AZIMUTH_SAMPLES, RADIUS_SAMPLES, getEmission, spectralTable, rayShift, temperatureIndex, TEMP_MIN } from './black-hole-emission.js';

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

function renderDisk(frame, startX, startY, dx, dy, yaw, pitch, phase, grid, standardLight, earth, ev) {
  const rays=getRayTable(), {field:emission,base}=getEmission(), spectrum=spectralTable();
  const gain=2**ev/metric, halfPixel=.5*Math.max(dx,dy);
  let peakY=0;
  const {width, height, data} = frame.pixels;
  // At exactly zero inclination to the plane use the thin-disk limit from above.
  const sinPitch = Math.abs(pitch) < 1e-6 ? 1e-6 : Math.sin(pitch);
  const cosPitch = Math.cos(pitch), side = Math.sign(sinPitch);
  const impactScale = (B_SAMPLES - 1) / MAX_B;
  const radialScale = (RADIUS_SAMPLES - 1) / (OUTER - INNER);
  const angularScale = AZIMUTH_SAMPLES / TAU;
  data.fill(0);

  for (let row = 0, k = 0; row < height; row++) {
    const up = startY - row * dy;
    for (let col = 0; col < width; col++, k += 4) {
      const right = startX + col * dx, b = Math.sqrt(right * right + up * up);
      if (b >= MAX_B) continue;

      // Captured rays remove the stars behind them. An emitting part of the disk
      // in front of the horizon can still supply light to such a ray.
      if (b < CRITICAL_B + halfPixel) {
        data[k] = data[k+1] = data[k+2] = 0;
        data[k + 3] = Math.round(255 * clamp01(.5 + (CRITICAL_B-b) / (2*halfPixel)));
      }
      if (b < 1e-6) continue;
      const horizontal = right / b, vertical = up / b;
      let angle = Math.atan2(Math.abs(sinPitch), -side * vertical * cosPitch);
      let invR = sampleInverseRadius(rays, b * impactScale, angle);
      if (invR < inverseOuter || invR > inverseInner) {
        angle += PI;
        invR = sampleInverseRadius(rays, b * impactScale, angle);
        if (invR < inverseOuter || invR > inverseInner) continue;
      }
      const radius = 1 / invR;
      const sinAngle = Math.sin(angle), cosAngle = Math.cos(angle);
      const phi = yaw + Math.atan2(sinAngle * horizontal, cosAngle * cosPitch - sinAngle * vertical * sinPitch);
      // Material phase advances faster at smaller radii. The gas position field
      // is attached to the disk and remains independent of camera inclination.
      const az = (phi - phase * (INNER / radius)**1.5) * angularScale;
      const azFloor = Math.floor(az), az0 = azFloor & (AZIMUTH_SAMPLES-1);
      const az1 = (az0 + 1) & (AZIMUTH_SAMPLES-1), azMix = az - azFloor;
      const rIndex = (radius - INNER) * radialScale;
      const rFloor = Math.min(RADIUS_SAMPLES-2, Math.floor(rIndex)), rMix = rIndex-rFloor;
      const ring = rFloor * AZIMUTH_SAMPLES;
      const e0 = emission[ring+az0] + azMix * (emission[ring+az1] - emission[ring+az0]);
      const next = ring + AZIMUTH_SAMPLES;
      const e1 = emission[next+az0] + azMix * (emission[next+az1] - emission[next+az0]);
      const temperature=(base[rFloor]+rMix*(base[rFloor+1]-base[rFloor]))*(e0+rMix*(e1-e0));
      const received=temperature*rayShift(invR,right,cosPitch,earth,standardLight);
      const tIndex=received<TEMP_MIN?-1:temperatureIndex(received)*4;
      const rawY=tIndex<0?0:spectrum[tIndex+3];
      // Smooth illustrative crop of the much larger, unresolved outer disk.
      const cut=clamp01((OUTER-radius)/12), cover=cut*cut*(3-2*cut);
      const shadow=data[k+3]/255, alpha=cover+shadow*(1-cover);
      const mix=alpha>0?cover/alpha:0;
      peakY=Math.max(peakY,rawY*cover);
      const x=rawY*gain, luminance=x/(1+x);
      // Preserve chromaticity except where a highlight exceeds display gamut.
      let red=0,green=0,blue=0;
      if(tIndex>=0) {
        const R=spectrum[tIndex],G=spectrum[tIndex+1],B=spectrum[tIndex+2];
        const max=luminance*Math.max(R,G,B);
        const sat=max>1?(1-luminance)/(max-luminance):1;
        red=encode(luminance*(1+(R-1)*sat)*mix);
        green=encode(luminance*(1+(G-1)*sat)*mix);
        blue=encode(luminance*(1+(B-1)*sat)*mix);
      }
      if (grid && cover>.15 && (lineDistance(phi * 12 / TAU) < .016 || lineDistance((radius-INNER)/4) < .019)) {
        red=red*.55+72; green=green*.55+100; blue=blue*.55+112;
      }
      data[k]=red;
      data[k+1]=green;
      data[k+2]=blue;
      data[k+3]=Math.max(data[k+3],Math.round(255 * alpha));
    }
  }
  frame.context.putImageData(frame.pixels, 0, 0);
  return peakY;
}

export function drawBlackHole(ctx, {x=0,y=0,width,height,yaw=0,pitch=.23,shadowRadiusPx,
  centerX=x+width/2,centerY=y+height/2,phase=0,grid=false,standardLight=false,earth=false,ev=0,hd=false,moving=false}) {
  if (!(width > 0 && height > 0 && shadowRadiusPx > .08)) return;
  const pxPerRg = shadowRadiusPx / CRITICAL_B, extent = pxPerRg * MAX_B;
  const left = Math.max(x, Math.floor(centerX-extent)), top = Math.max(y, Math.floor(centerY-extent));
  const right = Math.min(x+width, Math.ceil(centerX+extent)), bottom = Math.min(y+height, Math.ceil(centerY+extent));
  const w = right-left, h = bottom-top;
  if (w <= 0 || h <= 0) return;
  const dpr = ctx.getTransform().a;
  const budget = moving ? 260000 : hd ? 1650000 : 500000;
  const density = Math.min(dpr, Math.sqrt(budget/(w*h)));
  const columns = Math.max(1, Math.round(w*density)), rows = Math.max(1, Math.round(h*density));
  const frame = frameFor(ctx, columns, rows);
  const dx = w/columns/pxPerRg, dy = h/rows/pxPerRg;
  const startX = (left-centerX)/pxPerRg + dx*.5, startY = (centerY-top)/pxPerRg - dy*.5;
  const key = [startX,startY,dx,dy,yaw,pitch,phase,grid,standardLight,earth,ev].join(',');
  if (frame.key !== key) {
    frame.peakY=renderDisk(frame,startX,startY,dx,dy,yaw,pitch,phase,grid,standardLight,earth,ev);
    frame.key = key;
  }
  ctx.drawImage(frame.canvas,left,top,w,h);
  return {columns,rows,moving,peakY:frame.peakY};
}

// Render one ray per output pixel in strips, yielding between them instead of
// resizing or blocking the live view. The exported camera is fixed at click time.
export async function exportBlackHole(ctx,{width,height,scale,yaw,pitch,zoom,phase,grid,standardLight,earth=false,ev=0},onProgress=()=>{}) {
  const canvas=ctx.canvas;
  const pxPerRg=.116*Math.min(width,height)*zoom*scale/CRITICAL_B;
  const centerX=width*scale/2, centerY=height*scale/2;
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
        yaw,pitch,phase,grid,standardLight,earth,ev);
      ctx.drawImage(tile,0,0,columns,count,left,top+offset,columns,count);
      onProgress((offset+count)/rows);
      if(offset+count<rows) await new Promise(resolve=>setTimeout(resolve,0));
    }
  } finally {
    ctx.restore();
    tile.width=tile.height=1;
  }
}
