// Illustrative solar morphology, evaluated on a sphere in body coordinates.
// Granule and prominence scales and colors are enhanced for inspection.
import { Vector3 } from './vendor/three.module.min.js';

const clamp01 = v => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// A small scalar lattice accelerates the software path. It contains no sky map.
const lattice = new Float32Array(4096);
for (let i = 0; i < lattice.length; i++) {
  let h = Math.imul(i ^ 1379, 2654435761);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  lattice[i] = ((h ^ (h >>> 13)) >>> 16) / 65535;
}

function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const i = ix * 157 + iy * 113 + iz * 241;
  const u = smooth(0, 1, x - ix), v = smooth(0, 1, y - iy), w = smooth(0, 1, z - iz);
  const front = mix(mix(lattice[i & 4095], lattice[(i + 157) & 4095], u),
                    mix(lattice[(i + 113) & 4095], lattice[(i + 270) & 4095], u), v);
  const back = mix(mix(lattice[(i + 241) & 4095], lattice[(i + 398) & 4095], u),
                   mix(lattice[(i + 354) & 4095], lattice[(i + 511) & 4095], u), v);
  return mix(front, back, w);
}

const rad = Math.PI / 180;
function normalAt(lon, lat) {
  const c = Math.cos(lat * rad);
  return [c * Math.cos(lon * rad), Math.sin(lat * rad), c * Math.sin(lon * rad)];
}

// Local lon/lat of illustrative active regions; these are deliberately fixed
// to the surface rather than inferred from the displayed ephemeris date.
const regions = [[48, 16], [152, -22], [212, 11], [301, -16], [91, -29]];
const groups = [
  [[0,0,.035],[3.9,1.7,.019],[5.6,1,.011]],
  [[0,0,.024]],
  [[0,0,.041],[-2.5,-1.5,.017],[4.4,1.1,.022],[5.7,3.2,.012]],
  [[0,0,.025],[2.6,-1.3,.017]],
  [[0,0,.045],[2.4,.1,.023],[5.1,2.5,.015]],
];
const spots = regions.flatMap(([lon,lat], i) => groups[i].map(([dx,dy,width]) =>
  [...normalAt(lon+dx,lat+dy),width]
));

export function sampleSunSurface(x, y, z, mu, seconds, radiusPx, out) {
  const large = noise(x * 6, y * 6, z * 6);
  const fineWeight = smooth(17, 130, radiusPx * Math.sqrt(Math.max(.025, mu)));
  let lane = .45, grain = .5;
  if (fineWeight > 0) {
    const t = (seconds || 0) * .045;
    const warp = noise(x * 20 + t * .12, y * 20, z * 20) * 2.8;
    const cells = noise(x * 80 + warp, y * 80 + t, z * 80 - warp);
    grain = noise(x * 166 + t, y * 166 - warp, z * 166 + warp);
    lane = smooth(.014, .20, Math.abs(cells - .5 + (grain - .5) * .23));
  }
  const pattern = (large - .5) * .22 + fineWeight * ((lane - .47) * .31 + (grain - .5) * .14);
  let spot = 0;
  for (const [a, b, c, width] of spots) {
    const d2 = 2 * (1 - x * a - y * b - z * c);
    const s2 = width * width;
    if (d2 >= s2 * 1.6) continue;
    const distance = d2 / s2 + (grain - .5) * .34;
    spot = Math.max(spot, .34 * (1 - smooth(.42, 1.5, distance)) + .49 * (1 - smooth(.09, .48, distance)));
  }
  const limb = .50 + .50 * Math.sqrt(clamp01(mu));
  out[0] = Math.min(255, (251 + 32 * pattern) * (.56 + .44 * limb) * (1 - spot));
  out[1] = Math.min(255, (186 + 131 * pattern) * limb * (1 - spot));
  out[2] = Math.min(255, (81 + 174 * pattern) * limb * limb * (1 - spot));
  return out;
}

const gpuSpots = spots.map(([x, y, z, width]) =>
  `darkSpot = max(darkSpot, solarSpot(n, vec3(${x.toFixed(9)},${y.toFixed(9)},${z.toFixed(9)}),${width.toFixed(4)}, grain));`
).join('\n');

export const sunSurfaceGLSL = `
float solarHash(int i) {
  uint h = (uint(i & 4095) ^ 1379u) * 2654435761u;
  h = (h ^ (h >> 16u)) * 2246822519u;
  return float((h ^ (h >> 13u)) >> 16u) / 65535.0;
}
float solarNoise(vec3 p) {
  ivec3 cell = ivec3(floor(p));
  int i = cell.x * 157 + cell.y * 113 + cell.z * 241;
  vec3 f = smoothstep(vec3(0.0), vec3(1.0), fract(p));
  float a = mix(mix(solarHash(i),solarHash(i+157),f.x),mix(solarHash(i+113),solarHash(i+270),f.x),f.y);
  float b = mix(mix(solarHash(i+241),solarHash(i+398),f.x),mix(solarHash(i+354),solarHash(i+511),f.x),f.y);
  return mix(a,b,f.z);
}
float solarSpot(vec3 n, vec3 center, float width, float grain) {
  float d2 = 2.0 * (1.0 - dot(n,center)) / (width*width) + (grain-.5)*.34;
  return .34*(1.0-smoothstep(.42,1.5,d2))+.49*(1.0-smoothstep(.09,.48,d2));
}
vec3 sunSurface(vec3 n, float mu, float seconds, float radiusPx) {
  float large = solarNoise(n * 6.0);
  float fineWeight = smoothstep(17.0,130.0,radiusPx*sqrt(max(.025,mu)));
  float lane=.45, grain=.5;
  if(fineWeight>0.0) {
    float t=seconds*.045;
    float warp=2.8*solarNoise(n*20.0+vec3(t*.12,0.0,0.0));
    float cells=solarNoise(n*80.0+vec3(warp,t,-warp));
    grain=solarNoise(n*166.0+vec3(t,-warp,warp));
    lane=smoothstep(.014,.20,abs(cells-.5+(grain-.5)*.23));
  }
  float pattern=(large-.5)*.22+fineWeight*((lane-.47)*.31+(grain-.5)*.14);
  float darkSpot=0.0;
  ${gpuSpots}
  float limb=.50+.50*sqrt(clamp(mu,0.0,1.0));
  return clamp((vec3(251.,186.,81.)+vec3(32.,131.,174.)*pattern)
    * vec3(.56+.44*limb,limb,limb*limb)*(1.-darkSpot)/255.,0.,1.);
}
`;

// Each arch is a bundle of 3-D strands between two photospheric footpoints.
// The emitting disk subsequently occludes the far portions of the atmosphere.
const loops = [...regions, [5, 24], [127, 39], [252, -38], [270, 12],
  [331, 25], [25, -41], [185, 31]].map(([lon, lat], i) => ({
  axis: new Vector3(...normalAt(lon,lat)),
  tangent: new Vector3(...normalAt(lon+90, 0)),
  tilt: .36 * Math.sin(i*1.8), height: .052 + .079 * (.5 + .5*Math.sin(i*7.4)),
  span: .047 + .043 * (.5 + .5*Math.cos(i*3.4)), phase: i * 2.15
}));
const streamers = Array.from({length:22}, (_,i) => ({
  root: new Vector3(...normalAt(i*137.5, 8+36*Math.sin(i*2.12))),
  height: 1.15 + .36*(.5+.5*Math.cos(i*3.2)), width:.035+.018*(.5+.5*Math.sin(i))
}));

export function drawSunAtmosphere(ctx, item, camera, seconds=0) {
  const {x,y,r} = item;
  if (!(r > .28)) return;
  const extent = item.overview ? 4.8 : 1.62;
  ctx.save();
  ctx.translate(x,y);
  const haze = ctx.createRadialGradient(0,0,r*.96,0,0,r*extent);
  haze.addColorStop(0,'rgba(255,186,93,.79)');
  haze.addColorStop(.032,'rgba(255,135,56,.39)');
  haze.addColorStop(.17,'rgba(255,156,72,.13)');
  haze.addColorStop(.52,'rgba(249,171,101,.036)');
  haze.addColorStop(1,'rgba(240,185,139,0)');
  ctx.fillStyle=haze;
  ctx.fillRect(-r*extent,-r*extent,2*r*extent,2*r*extent);
  if (r < 12) { ctx.restore(); return; }

  const orient=camera.quaternion.clone().invert().multiply(item.frame);
  const view=new Vector3(), point=new Vector3(), tangent=new Vector3();
  ctx.lineJoin='round';
  for (const {root,height,width} of streamers) {
    view.copy(root).applyQuaternion(orient);
    if (Math.abs(view.z) > .65) continue;
    const dx=view.x,dy=-view.y;
    ctx.save();
    ctx.translate(dx*r*.89,dy*r*.89);
    ctx.rotate(Math.atan2(dy,dx));
    ctx.scale((height-.89)*r,width*r*1.8);
    const beam=ctx.createRadialGradient(0,0,0,0,0,1);
    beam.addColorStop(0,'rgba(255,173,95,.22)');
    beam.addColorStop(.44,'rgba(255,194,126,.095)');
    beam.addColorStop(1,'rgba(255,212,165,0)');
    ctx.fillStyle=beam;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  const chromosphere=ctx.createRadialGradient(0,0,r*.994,0,0,r*1.019);
  chromosphere.addColorStop(0,'rgba(255,213,153,.8)');
  chromosphere.addColorStop(.34,'rgba(255,101,48,.65)');
  chromosphere.addColorStop(1,'rgba(255,103,49,0)');
  ctx.fillStyle=chromosphere;ctx.beginPath();ctx.arc(0,0,r*1.019,0,Math.PI*2);ctx.fill();
  for (const loop of loops) {
    view.copy(loop.axis).applyQuaternion(orient);
    if (Math.abs(view.z) > .62) continue;
    tangent.crossVectors(loop.axis,loop.tangent).multiplyScalar(loop.tilt).add(loop.tangent).normalize();
    for (let strand=0;strand<3;strand++) {
      ctx.strokeStyle=strand===0?'rgba(255,181,102,.85)':'rgba(255,100,58,.55)';
      ctx.lineWidth=Math.max(.5,Math.min(2.3,r*(strand===0?.0041:.0024)));
      ctx.beginPath();
      for(let j=0;j<=20;j++) {
        const a=j/20*Math.PI, arch=Math.sin(a);
        const flicker=1+.044*Math.sin(seconds*.24+loop.phase+a);
        const spread=Math.cos(a)*loop.span*(1+.115*strand);
        point.copy(loop.axis).addScaledVector(tangent,spread).normalize()
          .multiplyScalar(.997+arch*loop.height*flicker*(1-.12*strand)).applyQuaternion(orient);
        if (j===0) ctx.moveTo(r*point.x,-r*point.y);
        else ctx.lineTo(r*point.x,-r*point.y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}
