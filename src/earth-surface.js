import { createEarthColorManager, sampleEarthColor } from './earth-color.js';
import { EARTH_AIR_RADIUS, earthAtmosphereGLSL } from './earth-atmosphere.js';
// Longitude 0° points along +X, north along +Y and east along -Z.
import { createEarthReliefManager, sampleEarthElevation, sampleEarthTerrain } from './earth-relief.js';
const DEG = Math.PI / 180;
const ROWS = 3600, COAST_ROWS_PER_DEGREE = ROWS / 180;
let map, loading;
const listeners = new Set();

function decodeLand(buffer) {
  const header = new DataView(buffer);
  if (header.getUint32(0, false) !== 0x454c3031) throw new Error('Unknown Earth vector format');
  const [vertices, indices, rings, points] = [4, 8, 12, 16].map(i => header.getUint32(i, true));
  if (buffer.byteLength !== 20 + 4 * (vertices + indices + rings + points)) throw new Error('Incomplete Earth vector data');
  let offset = 20;
  const coordinates = new Int16Array(buffer, offset, vertices * 2); offset += vertices * 4;
  const triangles = new Uint32Array(buffer, offset, indices); offset += indices * 4;
  const lengths = new Uint32Array(buffer, offset, rings); offset += rings * 4;
  const coast = new Int16Array(buffer, offset, points * 2);
  // Latitude slices index intersections of the vector coast for software ray rendering.
  const rows = Array.from({length: ROWS}, () => []);
  for (let start = 0, r = 0; r < rings; r++) {
    const end = start + lengths[r] * 2;
    for (let j = start, k = end - 2; j < end; k = j, j += 2) {
      const x0 = coast[k] / 100, x1 = coast[j] / 100;
      const y0 = coast[k + 1] / 100, y1 = coast[j + 1] / 100;
      const lo = Math.max(0, Math.ceil((Math.min(y0, y1) + 90) * COAST_ROWS_PER_DEGREE - .5));
      const hi = Math.min(ROWS, Math.ceil((Math.max(y0, y1) + 90) * COAST_ROWS_PER_DEGREE - .5));
      for (let row = lo; row < hi; row++) {
        const lat = (row + .5) / COAST_ROWS_PER_DEGREE - 90;
        rows[row].push(x0 + (x1 - x0) * (lat - y0) / (y1 - y0));
      }
    }
    start = end;
  }
  return {coordinates, triangles, rows: rows.map(row => Float32Array.from(row.sort((a,b) => a-b)))};
}

export function prepareEarth(invalidate) {
  if (map) return Promise.resolve(map);
  if (invalidate) listeners.add(invalidate);
  if (!loading) {
    loading = fetch(new URL('../data/earth-land.bin', import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error('Earth geography HTTP ' + response.status);
        return response.arrayBuffer();
      })
      .then(buffer => {
        map = decodeLand(buffer);
        const ready = [...listeners];
        listeners.clear();
        ready.forEach(callback => callback());
        return map;
      }).catch(error => {
        console.warn('地球海岸线载入失败', error);
        listeners.clear();
        loading = null;
        return null;
      });
  }
  return loading;
}

function onLand(lon,lat) {
  if (!map) return false;
  const row = map.rows[Math.max(0, Math.min(ROWS-1, ((lat+90)*COAST_ROWS_PER_DEGREE)|0))];
  let lo=0, hi=row.length;
  while(lo<hi) {
    const mid=(lo+hi)>>>1;
    if(row[mid]<=lon) lo=mid+1;
    else hi=mid;
  }
  return (lo & 1) !== 0;
}

// A seeded scalar lattice gives the software shader repeatable 3-D noise.
const lattice = new Float32Array(32*32*32);
let seed = 43091;
for(let i=0;i<lattice.length;i++) {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  lattice[i]=seed / 4294967296;
}
const mix = (a,b,t) => a+(b-a)*t;
const sat = x => Math.max(0,Math.min(1,x));
function smooth(a,b,v) {
  const k=sat((v-a)/(b-a));
  return k*k*(3-2*k);
}
function noise(x,y,z) {
  const ix=Math.floor(x), iy=Math.floor(y), iz=Math.floor(z);
  let u=x-ix, v=y-iy, w=z-iz;
  u=u*u*(3-2*u); v=v*v*(3-2*v); w=w*w*(3-2*w);
  const a=ix&31, b=(ix+1)&31, c=(iy&31)<<5, d=((iy+1)&31)<<5;
  const e=(iz&31)<<10, f=((iz+1)&31)<<10;
  return mix(mix(mix(lattice[e|c|a],lattice[e|c|b],u),mix(lattice[e|d|a],lattice[e|d|b],u),v),
             mix(mix(lattice[f|c|a],lattice[f|c|b],u),mix(lattice[f|d|a],lattice[f|d|b],u),v),w);
}

function oval(lon,lat,cx,cy,rx,ry) {
  const x=(lon-cx)/rx, y=(lat-cy)/ry;
  return 1-smooth(.65,1.25,x*x+y*y);
}

function landColor(lon,lat,x,y,z,out,elevation) {
  const n=noise(24*x,24*y,24*z)*.64+noise(83*x,83*y,83*z)*.36;
  const arid=Math.max(oval(lon,lat,17,24,28,13),oval(lon,lat,48,25,13,10),
    oval(lon,lat,134,-25,18,12),oval(lon,lat,70,35,20,10)*.78,
    oval(lon,lat,104,42,17,9)*.77,oval(lon,lat,-110,32,12,12)*.7,
    oval(lon,lat,23,-25,10,9)*.73);
  const forest=Math.max(oval(lon,lat,-62,-5,21,14),oval(lon,lat,20,0,16,10),
    1-smooth(6,17,Math.abs(lat)));
  const high=elevation===undefined
    ? (oval(lon,lat,84,31,15,5)+oval(lon,lat,-70,-20,3,27)+oval(lon,lat,-113,44,5,14))*smooth(.42,.82,n)
    : smooth(1050,3600,elevation)*(.72+.28*n);
  // Restrained summit tint (styling), not a snow-cover observation.
  const summitThreshold=6250-.93*lat*lat;
  const ice=Math.max(smooth(69,78,Math.abs(lat)+n*4),oval(lon,lat,-40,74,14,13),smooth(0,1,(-lat-60)*.23),
    elevation===undefined?0:.47*smooth(summitThreshold,summitThreshold+1550,elevation));
  let r=mix(96,48,forest), g=mix(113,87,forest), b=mix(69,47,forest);
  r=mix(r,205,arid);g=mix(g,174,arid);b=mix(b,120,arid);
  r=mix(r,149,high);g=mix(g,139,high);b=mix(b,122,high);
  const variation=.79+n*.41;
  out[0]=mix(r*variation,217+n*30,ice);
  out[1]=mix(g*variation,227+n*23,ice);
  out[2]=mix(b*variation,232+n*22,ice);
}

let lastPhase=NaN, cosPhase=1, sinPhase=0;
function clouds(nx,ny,nz,phase,footprint) {
  if (phase!==lastPhase) {
    cosPhase=Math.cos(phase);sinPhase=Math.sin(phase);lastPhase=phase;
  }
  const x=nx*cosPhase-nz*sinPhase, z=nx*sinPhase+nz*cosPhase;
  // Synthetic, seam-free cloud structure, not a satellite weather field.
  const warp=noise(x*3+9,ny*3+5,z*3+8)-.5;
  const humid=noise(2.4*x+3,2.4*ny+11,2.4*z+5)-.5;
  const a=x*7.3+warp*3.8,b=ny*12.5+x*2.8+warp*2.4,c=z*7.3-warp*4.1;
  const coarse=.49*noise(a,b,c)+.29*noise(a*2.1+7,b*2.1+3,c*2.1+4);
  const fine=(noise(a*4.6,b*4.6,c*4.6)-.5)*(1-smooth(.12,.42,footprint*46));
  const filament=(noise(a*9.4+5,b*7.2,c*9.4+3)-.5)*(1-smooth(.12,.42,footprint*111));
  const density=coarse+.11+.16*fine+.06*filament+.12*humid;
  return .11*smooth(.40,.58,density)+.49*smooth(.49,.73,density);
}

// Only the presentation of these depths is artistic. Half-cell averaging
// softens visible ETOPO pixel edges around shelving water without changing the
// original height readout or giving the open ocean a fabricated photo layer.
function oceanColor(nX,nY,nZ,lat,lon,depth,relief,footprint,out) {
  const large=noise(nX*5.5+4,nY*5.5,nZ*5.5);
  const detail=(noise(nX*33-3,nY*27+4,nZ*33+5)-.5)*(1-smooth(.12,.46,footprint*33));
  if (relief&&depth>-2150) {
    const stepX=180/relief.width,stepY=90/relief.height;
    const neighbours=sampleEarthElevation(relief,lon-stepX,lat)+sampleEarthElevation(relief,lon+stepX,lat)
      +sampleEarthElevation(relief,lon,lat-stepY)+sampleEarthElevation(relief,lon,lat+stepY);
    depth=mix(depth,.25*neighbours,.42*smooth(-2150,-1150,depth));
  }
  const deep=relief?smooth(-6400,-1900,depth):.55;
  const shelf=relief?smooth(-1750,160,depth):0;
  const shallow=relief?smooth(-470,70,depth):0;
  const variable=(large-.5)*9+detail*4;
  const ice=smooth(78,87,Math.abs(lat)+large*3);
  out[0]=mix(9+4*deep+5*shelf+7*shallow+variable*.23,211,ice);
  out[1]=mix(42+12*deep+24*shelf+25*shallow+variable*.77,228,ice);
  out[2]=mix(76+15*deep+18*shelf+14*shallow+variable,235,ice);
}

import {cityGlow} from './earth-night.js';
const reliefSample=[0,0,0], observed=[0,0,0,0];
export function earthPixel(nx,ny,nz,incidence,viewCos,phase,out,showAtmosphere=true,ambient=.22,relief,lightVector,colorPixels,samplingScale=.004,night,observerSun=1) {
  const lon=Math.atan2(-nz,nx)/DEG, lat=Math.asin(Math.max(-1,Math.min(1,ny)))/DEG;
  const radial=Math.sqrt(nx*nx+nz*nz);
  const elevation=relief?sampleEarthTerrain(relief,lon,lat,radial,reliefSample)[0]:undefined;
  const footprint=samplingScale/Math.max(.16,viewCos);
  let rockLight=incidence;
  const land=onLand(lon,lat);
  if(land) {
    landColor(lon,lat,nx,ny,nz,out,elevation);
    if(colorPixels) {
      sampleEarthColor(colorPixels,lon,lat,observed);
      const amount=.94*observed[3]/255;
      for(let k=0;k<3;k++)out[k]=mix(out[k],observed[k]*.94+5,amount);
    }
    if(relief&&lightVector&&radial>.03&&incidence>0) {
      // East and north tangent projections in the exact globe orientation.
      const eastLight=(nz*lightVector.x-nx*lightVector.z)/radial;
      const northLight=radial*lightVector.y-ny*(nx*lightVector.x+nz*lightVector.z)/radial;
      const factor=mix(2.55,2.02,colorPixels?.width?observed[3]/255:0)*smooth(.03,.11,radial);
      const sx=factor*reliefSample[1],sy=factor*reliefSample[2];
      const local=(incidence-sx*eastLight-sy*northLight)/Math.sqrt(1+sx*sx+sy*sy);
      rockLight=mix(incidence,local,smooth(0,.16,incidence));
    }
  } else {
    oceanColor(nx,ny,nz,lat,lon,elevation,relief,footprint,out);
    if(incidence>0) {
      const reflection=sat(2*viewCos*incidence-observerSun);
      const glint=48*reflection**34+82*reflection**154;
      out[0]+=glint;out[1]+=glint;out[2]+=glint*.94;
    }
  }
  const diffuse=Math.pow(Math.max(0,rockLight+.014),.66)*smooth(-.04,.035,rockLight);
  const light=ambient+(1.12-ambient)*diffuse;
  const glow=cityGlow(night,lon,lat,incidence);
  if(glow>0){out[0]+=glow*255/light;out[1]+=glow*178/light;out[2]+=glow*93/light;}
  const alpha=showAtmosphere?clouds(nx,ny,nz,phase,footprint):0;
  const twilight=showAtmosphere?smooth(-.035,.08,incidence)*(1-smooth(.09,.38,incidence)):0;
  const cloudDay=smooth(-.07,.085,incidence);
  const cloudLight=.13+.89*Math.pow(Math.max(0,incidence+.025),.63)*cloudDay;
  const texture=1+.24*(noise(nx*67+13,ny*63,nz*67+5)-.5)*(1-smooth(.14,.54,footprint*67));
  const opacity=alpha*(.61+.39*cloudDay);
  out[0]=mix(out[0]*light*(1+.07*twilight),240*cloudLight*texture*(1+.1*twilight),opacity);
  out[1]=mix(out[1]*light*(1-.08*twilight),243*cloudLight*texture*(1-.08*twilight),opacity);
  out[2]=mix(out[2]*light*(1-.20*twilight),250*cloudLight*texture*(1-.24*twilight),opacity);
  return out;
}

export function drawEarthThumbnail(canvas,{yaw=.26,pitch=.15,phase=0,showAtmosphere=true}={}) {
  if (!map) prepareEarth(() => drawEarthThumbnail(canvas,{yaw,pitch,phase,showAtmosphere}));
  const ctx=canvas.getContext('2d');
  if(!ctx || !canvas.width || !canvas.height) return;
  const w=canvas.width,h=canvas.height, pixels=ctx.createImageData(w,h), rgb=[0,0,0];
  const radius=Math.min(w,h)*.47, sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  for(let i=0,k=0;i<h;i++) {
    const v=(h*.5-i-.5)/radius;
    for(let j=0;j<w;j++,k+=4) {
      const u=(j+.5-w*.5)/radius, d=1-u*u-v*v;
      if(d<0) continue;
      const z=Math.sqrt(d), x=-sy*u-sp*cy*v+cp*cy*z, y=cp*v+sp*z, east=-cy*u+sp*sy*v-cp*sy*z;
      earthPixel(x,y,east,z*.78-u*.52+v*.34,z,phase,rgb,showAtmosphere,.22,undefined,undefined,undefined,1/radius);
      pixels.data[k]=rgb[0];pixels.data[k+1]=rgb[1];pixels.data[k+2]=rgb[2];
      pixels.data[k+3]=255*sat(d*radius);
    }
  }
  ctx.putImageData(pixels,0,0);
}

// Coastlines remain vector edges; the optional elevation grid drives hillshade.
const earthVertex = `
out vec3 localPosition;
out vec3 viewNormal;
flat out vec3 localEye;
void main() {
  localPosition = position;
  viewNormal = normalMatrix * normalize(position);
  localEye=normalize(transpose(mat3(modelViewMatrix))*vec3(0.,0.,1.));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const earthCommon = `
precision highp sampler3D;
uniform sampler3D field;
uniform vec3 light;
uniform float ambient;
uniform float cloudPhase;
uniform bool airVisible;
uniform bool grid;
in vec3 localPosition;
in vec3 viewNormal;
out vec4 pixel;
const float PI=3.14159265359;
float noise3(vec3 p) {
  vec3 t=fract(p);
  t=t*t*(3.-2.*t);
  return texture(field,(floor(p)+t+.5)/32.).r;
}
vec2 angles(vec3 n) {
  return vec2(atan(-n.z,n.x),asin(clamp(n.y,-1.,1.)));
}
float surfaceGrid(vec2 angle) {
  vec2 cells=angle*(6./PI);
  vec2 line=abs(fract(cells+.5)-.5)/max(fwidth(cells),vec2(.0001));
  return 1.-smoothstep(.2,1.0,min(line.x,line.y));
}
float oval(vec2 ll, vec2 center, vec2 size) {
  vec2 offset=(ll-center)/size;
  return 1.-smoothstep(.65,1.25,dot(offset,offset));
}
`;

const earthGround = earthCommon + `
flat in vec3 localEye;
uniform sampler2D cityMap;
uniform bool hasCities;
uniform highp sampler2D elevationField;
uniform sampler2D earthColorField;
uniform bool hasEarthColor;
uniform bool hasRelief;
uniform vec2 elevationTexel;
// Input texels hold the high and low bytes of biased metres; linear RG
// filtering preserves the same bilinear interpolation in decoded metres.
float elevationAt(vec2 uv) {
  return dot(texture(elevationField,uv).rg,vec2(65280.,255.))-16384.;
}
void main() {
  vec3 n=normalize(localPosition);
  vec2 angle=angles(n), ll=degrees(angle);
  vec3 color;
  vec2 uv=vec2(angle.x/(2.*PI)+.5,.5-angle.y/PI);
  float elevation=hasRelief?elevationAt(uv):0.;
  float incidence=dot(n,light);
#ifdef LAND
  float detail=noise3(24.*n)*.64+noise3(83.*n)*.36;
  float arid=max(oval(ll,vec2(17,24),vec2(28,13)),oval(ll,vec2(48,25),vec2(13,10)));
  arid=max(arid,oval(ll,vec2(134,-25),vec2(18,12)));
  arid=max(arid,.78*oval(ll,vec2(70,35),vec2(20,10)));
  arid=max(arid,.77*oval(ll,vec2(104,42),vec2(17,9)));
  arid=max(arid,.70*oval(ll,vec2(-110,32),vec2(12,12)));
  arid=max(arid,.73*oval(ll,vec2(23,-25),vec2(10,9)));
  float forest=max(oval(ll,vec2(-62,-5),vec2(21,14)),oval(ll,vec2(20,0),vec2(16,10)));
  forest=max(forest,1.-smoothstep(6.,17.,abs(ll.y)));
  vec4 observed=hasEarthColor?texture(earthColorField,uv):vec4(0.);
  float high=(oval(ll,vec2(84,31),vec2(15,5))+oval(ll,vec2(-70,-20),vec2(3,27))+
              oval(ll,vec2(-113,44),vec2(5,14)))*smoothstep(.42,.82,detail);
  if(hasRelief) high=smoothstep(1050.,3600.,elevation)*(.72+.28*detail);
  color=mix(vec3(96,113,69),vec3(48,87,47),forest);
  color=mix(color,vec3(205,174,120),arid);
  color=mix(color,vec3(149,139,122),high)*(.79+detail*.41);
  float ice=max(smoothstep(69.,78.,abs(ll.y)+detail*4.),oval(ll,vec2(-40,74),vec2(14,13)));
  ice=max(ice,smoothstep(0.,1.,(-ll.y-60.)*.23));
  if(hasRelief) {
    float limit=6250.-.93*ll.y*ll.y;
    ice=max(ice,.47*smoothstep(limit,limit+1550.,elevation));
    float radial=length(n.xz);
    if(radial>.03 && incidence>0.) {
      vec2 e=vec2(elevationTexel.x,0.), s=vec2(0.,elevationTexel.y);
      float east=(elevationAt(uv+e)-elevationAt(uv-e))/(80060457.8*e.x*radial);
      float north=(elevationAt(uv-s)-elevationAt(uv+s))/(40030228.8*s.y);
      vec3 tangentE=vec3(n.z/radial,0.,-n.x/radial);
      vec3 tangentN=vec3(-n.y*n.x/radial,radial,-n.y*n.z/radial);
      vec3 surfaceNormal=normalize(n-(east*tangentE+north*tangentN)*mix(2.55,2.02,observed.a)*smoothstep(.03,.11,radial));
      incidence=mix(incidence,dot(surfaceNormal,light),smoothstep(0.,.16,incidence));
    }
  }
  color=mix(color,vec3(217,227,232)+detail*vec3(30,23,22),ice);
  color=mix(color,observed.rgb*(255.*.99)+3.,.97*observed.a);
#else
  float footprint=max(length(dFdx(n)),length(dFdy(n)));
  float broad=noise3(n*5.5+vec3(4,0,0));
  float detail=(noise3(n*vec3(33,27,33)+vec3(-3,4,5))-.5)
                  *(1.-smoothstep(.12,.46,footprint*33.));
  if(hasRelief && elevation>-2150.) {
    vec2 e=vec2(elevationTexel.x*.5,0.),s=vec2(0.,elevationTexel.y*.5);
    float average=.25*(elevationAt(uv+e)+elevationAt(uv-e)+elevationAt(uv+s)+elevationAt(uv-s));
    elevation=mix(elevation,average,.42*smoothstep(-2150.,-1150.,elevation));
  }
  float deep=hasRelief?smoothstep(-6400.,-1900.,elevation):.55;
  float shelf=hasRelief?smoothstep(-1750.,160.,elevation):0.;
  float shallow=hasRelief?smoothstep(-470.,70.,elevation):0.;
  float variable=(broad-.5)*9.+detail*4.;
  vec3 water=vec3(6,33,70)+vec3(5,15,26)*deep+vec3(4,29,24)*shelf
           +vec3(7,36,19)*shallow+variable*vec3(.23,.77,1.);
  float reflection=clamp(dot(reflect(-light,n),localEye),0.,1.);
  float glint=(48.*pow(reflection,34.)+82.*pow(reflection,154.))*(1.+detail*.36);
  water+=glint*vec3(1.,1.,.94)*smoothstep(0.,.18,incidence);
  color=mix(water,vec3(211,228,235),smoothstep(78.,87.,abs(ll.y)+broad*3.));
#endif
  float diffuse=pow(max(0.,incidence+.014),.66)*smoothstep(-.04,.035,incidence);
  float sunMu=dot(n,light);
  float twilight=airVisible?smoothstep(-.035,.08,sunMu)*(1.-smoothstep(.09,.38,sunMu)):0.;
  color=color*(ambient+(1.12-ambient)*diffuse)*(vec3(1.)+vec3(.13,-.04,-.17)*twilight)/255.;
  if(hasCities){
    float city=texture(cityMap,vec2(uv.x,1.-uv.y)).r;
    float glow=1.15*pow(max(0.,(city*255.-3.)/252.),.72)*(1.-smoothstep(-.165,.045,sunMu));
    color+=vec3(1.,.70,.365)*glow;
  }
  float limb=pow(1.-clamp(dot(n,localEye),0.,1.),3.);
  if(airVisible)color+=vec3(.075,.19,.35)*limb*smoothstep(-.2,.6,sunMu);
  if (grid) color=mix(color,vec3(.65,.90,.91),.65*surfaceGrid(angle));
  pixel=vec4(color,1.);
}`;

const earthClouds = earthCommon + `
void main() {
  vec3 n=normalize(localPosition);
  float c=cos(cloudPhase), s=sin(cloudPhase);
  vec3 p=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float warp=noise3(p*3.+vec3(9,5,8))-.5;
  float humid=noise3(p*2.4+vec3(3,11,5))-.5;
  vec3 q=p*vec3(7.3,14.5,7.3)+vec3(warp*3.8,p.x*2.8+warp*2.4,-warp*4.1);
  q+=vec3(1.4,.6,-1.7)*(noise3(p*9.+vec3(7.,0.,21.))-.5);
  float coarse=.49*noise3(q)+.29*noise3(q*2.1+vec3(7,3,4));
  float fine=(noise3(q*4.6)-.5)*(1.-smoothstep(.12,.42,footprint*46.));
  float filament=(noise3(q*vec3(9.4,7.2,9.4)+vec3(5,0,3))-.5)*
                 (1.-smoothstep(.12,.42,footprint*111.));
  float density=coarse+.105+.22*fine+.12*filament+.12*humid;
  float cover=.095*smoothstep(.42,.59,density)+.64*smoothstep(.49,.71,density);
  if(cover<.0015) discard;
  float sunMu=dot(n,light), day=smoothstep(-.07,.085,sunMu);
  float twilight=smoothstep(-.035,.08,sunMu)*(1.-smoothstep(.09,.38,sunMu));
  float grain=1.+.24*(noise3(p*vec3(67,63,67)+vec3(13,0,5))-.5)*(1.-smoothstep(.14,.54,footprint*67.));
  float intensity=(.13+.89*pow(max(0.,sunMu+.025),.63)*day)*grain;
  pixel=vec4(intensity*vec3(.941,.953,.98)*(vec3(1.)+vec3(.1,-.08,-.24)*twilight),cover*(.61+.39*day));
}`;

const earthAir = earthCommon + earthAtmosphereGLSL + `
flat in vec3 localEye;
void main() {
  vec3 n=normalize(localPosition);
  float eyeN=clamp(dot(n,localEye),0.,1.);
  float impact2=AIR_RADIUS*AIR_RADIUS*(1.-eyeN*eyeN);
  float observerSun=dot(light,localEye);
  float tangentSun=AIR_RADIUS*(dot(n,light)-eyeN*observerSun);
  float footprint=clamp(fwidth(impact2)*.63,.00018,.012);
  pixel=airScatter(impact2,tangentSun,observerSun,footprint);
  if(pixel.a<.0005)discard;
}`;

function landGeometry(T, data) {
  const count=data.coordinates.length/2;
  const vertices=new Float32Array(count*3);
  for(let i=0;i<count;i++) {
    const lon=data.coordinates[i*2]*DEG/100;
    const lat=data.coordinates[i*2+1]*DEG/100;
    const cos=Math.cos(lat);
    vertices[i*3]=cos*Math.cos(lon);
    vertices[i*3+1]=Math.sin(lat);
    vertices[i*3+2]=-cos*Math.sin(lon);
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(new T.BufferAttribute(data.triangles,1));
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  geometry.computeBoundingSphere();
  return geometry;
}

export function createEarthSurface(T,sphereGeometry,invalidate) {
  const group=new T.Group();
  const volume=new T.Data3DTexture(Uint8Array.from(lattice, n=>Math.round(n*255)),32,32,32);
  volume.format=T.RedFormat;
  volume.type=T.UnsignedByteType;
  volume.minFilter=volume.magFilter=T.LinearFilter;
  volume.wrapS=volume.wrapT=volume.wrapR=T.RepeatWrapping;
  volume.needsUpdate=true;
  const blankRelief=new T.DataTexture(new Uint8Array([64,0]),1,1,T.RGFormat,T.UnsignedByteType);
  blankRelief.needsUpdate=true;
  const manager=createEarthReliefManager(invalidate), colorManager=createEarthColorManager(invalidate);
  const blankColor=new T.DataTexture(new Uint8Array([0,0,0,0]),1,1);
  blankColor.needsUpdate=true;
  const uniforms={field:{value:volume},light:{value:new T.Vector3(1,0,0)},grid:{value:false},
    cityMap:{value:blankColor},hasCities:{value:false},
    cloudPhase:{value:0},ambient:{value:.22},hasRelief:{value:false},airVisible:{value:true},
    earthColorField:{value:blankColor},hasEarthColor:{value:false},
    elevationField:{value:blankRelief},elevationTexel:{value:new T.Vector2(1,1)}};
  let activeGrid, reliefTexture, activeImage, colorTexture;
  const shader=(fragmentShader,options={})=>new T.ShaderMaterial({vertexShader:earthVertex,
    fragmentShader,uniforms,glslVersion:T.GLSL3,...options});
  const ocean=new T.Mesh(sphereGeometry,shader(earthGround));
  // Coast triangles span at most 3°. The small shell offset keeps their chords
  // clear of the curved ocean mesh without making coastline geometry flicker.
  const landMaterial=shader(earthGround,{defines:{LAND:1}});
  const cloudShell=new T.Mesh(sphereGeometry,shader(earthClouds,{transparent:true,depthWrite:false}));
  const airShell=new T.Mesh(sphereGeometry,shader(earthAir,{transparent:true,depthWrite:false}));
  cloudShell.scale.setScalar(1.0019);
  airShell.scale.setScalar(EARTH_AIR_RADIUS);
  cloudShell.renderOrder=2;
  airShell.renderOrder=3;
  group.add(ocean,cloudShell,airShell);
  let land, live=true;
  prepareEarth().then(data=>{
    if(!live || !data) return;
    land=new T.Mesh(landGeometry(T,data),landMaterial);
    land.scale.setScalar(1.0011);
    group.add(land);
    invalidate();
  });
  return {
    group,
    update({light,grid=false,phase=0,ambient=.22,showAtmosphere=true,reliefLevel=null,colorLevel=null,night}) {
      uniforms.hasCities.value=!!night;
      uniforms.cityMap.value=night||blankColor;
      const info=manager.update(reliefLevel);
      const gridData=info.grid, color=colorManager.update(colorLevel);
      const image=color.colorImage;
      if(image&&image!==activeImage) {
        colorTexture?.dispose();
        colorTexture=new T.Texture(image);
        colorTexture.flipY=false;
        colorTexture.wrapS=T.RepeatWrapping;
        colorTexture.minFilter=T.LinearMipmapLinearFilter;
        colorTexture.magFilter=T.LinearFilter;
        colorTexture.anisotropy=4;
        colorTexture.needsUpdate=true;
        uniforms.earthColorField.value=colorTexture;
        activeImage=image;
      }
      uniforms.hasEarthColor.value=!!image;
      if (gridData&&gridData!==activeGrid) {
        reliefTexture?.dispose();
        reliefTexture=new T.DataTexture(gridData.packed,gridData.width,gridData.height,T.RGFormat,T.UnsignedByteType);
        // Pixel-center coordinates, repeat at ±180°, and no latitude wrapping.
        reliefTexture.wrapS=T.RepeatWrapping;
        reliefTexture.minFilter=reliefTexture.magFilter=T.LinearFilter;
        reliefTexture.needsUpdate=true;
        activeGrid=gridData;
        uniforms.elevationField.value=reliefTexture;
        uniforms.elevationTexel.value.set(1/gridData.width,1/gridData.height);
      }
      uniforms.hasRelief.value=!!gridData;
      uniforms.light.value.copy(light);
      uniforms.grid.value=grid;
      uniforms.cloudPhase.value=phase;
      uniforms.ambient.value=ambient;
      uniforms.airVisible.value=showAtmosphere;
      cloudShell.visible=airShell.visible=showAtmosphere;
      return {...info,colorWidth:color.colorWidth,colorPending:color.colorPending};
    },
    dispose() {
      live=false;
      land?.geometry.dispose();
      for(const material of [ocean.material,landMaterial,cloudShell.material,airShell.material]) material.dispose();
      volume.dispose();blankRelief.dispose();reliefTexture?.dispose();manager.dispose();
      blankColor.dispose();colorTexture?.dispose();colorManager.dispose();
    }
  };
}
