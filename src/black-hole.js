import { CRITICAL_B, MAX_B, B_SAMPLES, getRayTable, sampleInverseRadius } from './black-hole-rays.js';
import { INNER, OUTER, AZIMUTH_SAMPLES, RADIUS_SAMPLES, getEmission } from './black-hole-emission.js';

const PI = Math.PI, TAU = 2 * PI;
const inverseInner = 1 / INNER, inverseOuter = 1 / OUTER;
const frames = new WeakMap();
const clamp01 = value => Math.max(0, Math.min(1, value));
const lineDistance = value => Math.abs(value - Math.round(value));

// Illustrative false color applied to the observed relative intensity.
const palette = new Uint8ClampedArray(2048 * 3);
for (let i = 0; i < 2048; i++) {
  const intensity = i / 512;
  palette[i*3]   = 255 * (1 - Math.exp(-3.3 * intensity));
  palette[i*3+1] = 248 * (1 - Math.exp(-1.48 * intensity));
  palette[i*3+2] = 223 * (1 - Math.exp(-.66 * intensity));
}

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

function renderDisk(frame, startX, startY, dx, dy, yaw, pitch, phase, grid, standardLight) {
  const rays = getRayTable(), emission = getEmission();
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
      if (b < CRITICAL_B) {
        data[k] = 3; data[k + 1] = 4; data[k + 2] = 6; data[k + 3] = 255;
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
      let intensity = (e0 + rMix * (e1-e0)) / 140;
      // Bolometric shift g^4 for circular Schwarzschild orbits, observer at
      // infinity. The reference-light control removes this directional weighting.
      if (!standardLight) {
        const g = Math.sqrt(1 - 3 * invR) / (1 + right * cosPitch * invR * Math.sqrt(invR));
        const g2 = g * g;
        intensity *= g2 * g2;
      }
      const outerFade = clamp01((OUTER-radius) / 1.5);
      const index = Math.min(2047, Math.round(intensity * 512)) * 3;
      let red=palette[index], green=palette[index+1], blue=palette[index+2];
      if (grid && (lineDistance(phi * 12 / TAU) < .016 || lineDistance((radius-INNER)/4) < .019)) {
        red=red*.4+92; green=green*.4+132; blue=blue*.4+153;
      }
      data[k]=red;
      data[k+1]=green;
      data[k+2]=blue;
      data[k+3]=Math.max(data[k+3],Math.round(255 * outerFade));
    }
  }
  frame.context.putImageData(frame.pixels, 0, 0);
}

export function drawBlackHole(ctx, {x=0,y=0,width,height,yaw=0,pitch=.23,shadowRadiusPx,
  centerX=x+width/2,centerY=y+height/2,phase=0,grid=false,standardLight=false}) {
  if (!(width > 0 && height > 0 && shadowRadiusPx > .08)) return;
  const pxPerRg = shadowRadiusPx / CRITICAL_B, extent = pxPerRg * MAX_B;
  const left = Math.max(x, Math.floor(centerX-extent)), top = Math.max(y, Math.floor(centerY-extent));
  const right = Math.min(x+width, Math.ceil(centerX+extent)), bottom = Math.min(y+height, Math.ceil(centerY+extent));
  const w = right-left, h = bottom-top;
  if (w <= 0 || h <= 0) return;
  const dpr = ctx.getTransform().a;
  const density = Math.min(dpr, Math.sqrt((dpr>2?760000:340000)/(w*h)));
  const columns = Math.max(1, Math.round(w*density)), rows = Math.max(1, Math.round(h*density));
  const frame = frameFor(ctx, columns, rows);
  const dx = w/columns/pxPerRg, dy = h/rows/pxPerRg;
  const startX = (left-centerX)/pxPerRg + dx*.5, startY = (centerY-top)/pxPerRg - dy*.5;
  const key = [startX,startY,dx,dy,yaw,pitch,phase,grid,standardLight].join(',');
  if (frame.key !== key) {
    renderDisk(frame,startX,startY,dx,dy,yaw,pitch,phase,grid,standardLight);
    frame.key = key;
  }
  ctx.drawImage(frame.canvas,left,top,w,h);
}
