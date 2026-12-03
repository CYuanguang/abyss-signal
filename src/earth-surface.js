// Longitude 0° points along +X, north along +Y and east along -Z.
const DEG = Math.PI / 180;
const ROWS = 1800;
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
      const lo = Math.max(0, Math.ceil((Math.min(y0, y1) + 90) * 10 - .5));
      const hi = Math.min(ROWS, Math.ceil((Math.max(y0, y1) + 90) * 10 - .5));
      for (let row = lo; row < hi; row++) {
        const lat = (row + .5) / 10 - 90;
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
  const row = map.rows[Math.max(0, Math.min(ROWS-1, ((lat+90)*10)|0))];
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

function landColor(lon,lat,x,y,z,out) {
  const n=noise(24*x,24*y,24*z)*.64+noise(83*x,83*y,83*z)*.36;
  const arid=Math.max(oval(lon,lat,17,24,28,13),oval(lon,lat,48,25,13,10),
    oval(lon,lat,134,-25,18,12),oval(lon,lat,70,35,20,10)*.78,
    oval(lon,lat,104,42,17,9)*.77,oval(lon,lat,-110,32,12,12)*.7,
    oval(lon,lat,23,-25,10,9)*.73);
  const forest=Math.max(oval(lon,lat,-62,-5,21,14),oval(lon,lat,20,0,16,10),
    1-smooth(6,17,Math.abs(lat)));
  const high=(oval(lon,lat,84,31,15,5)+oval(lon,lat,-70,-20,3,27)
    +oval(lon,lat,-113,44,5,14))*smooth(.42,.82,n);
  const ice=Math.max(smooth(69,78,Math.abs(lat)+n*4),oval(lon,lat,-40,74,14,13),smooth(0,1,(-lat-60)*.23));
  let r=mix(96,48,forest), g=mix(113,87,forest), b=mix(69,47,forest);
  r=mix(r,205,arid);g=mix(g,174,arid);b=mix(b,120,arid);
  r=mix(r,149,high);g=mix(g,139,high);b=mix(b,122,high);
  const variation=.79+n*.41;
  out[0]=mix(r*variation,217+n*30,ice);
  out[1]=mix(g*variation,227+n*23,ice);
  out[2]=mix(b*variation,232+n*22,ice);
}

let lastPhase=NaN, cosPhase=1, sinPhase=0;
function clouds(nx,ny,nz,phase) {
  if (phase!==lastPhase) {
    cosPhase=Math.cos(phase);sinPhase=Math.sin(phase);lastPhase=phase;
  }
  const x=nx*cosPhase-nz*sinPhase, z=nx*sinPhase+nz*cosPhase;
  const warp=noise(x*3+9,ny*3+5,z*3+8)-.5;
  const a=x*7+warp*4, b=ny*10+x*1.8+warp*3, c=z*7-warp*4;
  const coarse=noise(a,b,c)*.47+noise(a*2.07+7,b*2.07+3,c*2.07+4)*.28;
  const detail=noise(a*4.25,b*4.25,c*4.25)*.16+noise(a*9,b*9,c*9)*.09;
  return smooth(.45,.70,coarse+detail+.025*Math.abs(ny));
}

export function earthPixel(nx,ny,nz,incidence,viewCos,phase,out,showAtmosphere=true,ambient=.22) {
  const lon=Math.atan2(-nz,nx)/DEG, lat=Math.asin(Math.max(-1,Math.min(1,ny)))/DEG;
  if(onLand(lon,lat)) {
    landColor(lon,lat,nx,ny,nz,out);
  } else {
    const sea=noise(nx*7+4,ny*7,nz*7);
    const ice=smooth(78,87,Math.abs(lat)+sea*3);
    out[0]=mix(9+sea*7,211,ice);out[1]=mix(48+sea*13,228,ice);out[2]=mix(80+sea*24,235,ice);
  }
  const diffuse=Math.pow(Math.max(0,incidence),.62);
  const light=ambient+(1.08-ambient)*diffuse;
  const alpha=showAtmosphere?clouds(nx,ny,nz,phase)*.86:0;
  const cloudLight=.17+.88*Math.pow(Math.max(0,incidence+.035),.59);
  const rim=showAtmosphere?Math.pow(1-sat(viewCos),3)*(.2+.8*diffuse):0;
  out[0]=mix(out[0]*light,233*cloudLight,alpha)+rim*35;
  out[1]=mix(out[1]*light,239*cloudLight,alpha)+rim*73;
  out[2]=mix(out[2]*light,247*cloudLight,alpha)+rim*118;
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
      earthPixel(x,y,east,z*.78-u*.52+v*.34,z,phase,rgb,showAtmosphere);
      pixels.data[k]=rgb[0];pixels.data[k+1]=rgb[1];pixels.data[k+2]=rgb[2];
      pixels.data[k+3]=255*sat(d*radius);
    }
  }
  ctx.putImageData(pixels,0,0);
}

// The only sampled GPU field is a small, seed-generated 3-D noise lattice.
// Land boundaries are triangle edges in world space at every zoom.
const earthVertex = `
out vec3 localPosition;
out vec3 viewNormal;
void main() {
  localPosition = position;
  viewNormal = normalMatrix * normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const earthCommon = `
precision highp sampler3D;
uniform sampler3D field;
uniform vec3 light;
uniform float ambient;
uniform float cloudPhase;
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
void main() {
  vec3 n=normalize(localPosition);
  vec2 angle=angles(n), ll=degrees(angle);
  vec3 color;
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
  float high=(oval(ll,vec2(84,31),vec2(15,5))+oval(ll,vec2(-70,-20),vec2(3,27))+
              oval(ll,vec2(-113,44),vec2(5,14)))*smoothstep(.42,.82,detail);
  color=mix(vec3(96,113,69),vec3(48,87,47),forest);
  color=mix(color,vec3(205,174,120),arid);
  color=mix(color,vec3(149,139,122),high)*(.79+detail*.41);
  float ice=max(smoothstep(69.,78.,abs(ll.y)+detail*4.),oval(ll,vec2(-40,74),vec2(14,13)));
  ice=max(ice,smoothstep(0.,1.,(-ll.y-60.)*.23));
  color=mix(color,vec3(217,227,232)+detail*vec3(30,23,22),ice);
#else
  float sea=noise3(n*7.+vec3(4,0,0));
  color=mix(vec3(9,48,80)+sea*vec3(7,13,24),vec3(211,228,235),smoothstep(78.,87.,abs(ll.y)+sea*3.));
#endif
  float diffuse=pow(max(0.,dot(n,light)),.62);
  color=color*(ambient+(1.08-ambient)*diffuse)/255.;
  if (grid) color=mix(color,vec3(.65,.90,.91),.65*surfaceGrid(angle));
  pixel=vec4(color,1.);
}`;

const earthClouds = earthCommon + `
void main() {
  vec3 n=normalize(localPosition);
  float c=cos(cloudPhase), s=sin(cloudPhase);
  vec3 p=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);
  float warp=noise3(p*3.+vec3(9,5,8))-.5;
  vec3 q=p*vec3(7,10,7)+vec3(warp*4.,p.x*1.8+warp*3.,-warp*4.);
  float density=.47*noise3(q)+.28*noise3(q*2.07+vec3(7,3,4))+
                .16*noise3(q*4.25)+.09*noise3(q*9.);
  float cover=.86*smoothstep(.45,.70,density+.025*abs(p.y));
  if(cover<.008) discard;
  float intensity=.17+.88*pow(max(0.,dot(n,light)+.035),.59);
  pixel=vec4(intensity*vec3(.914,.937,.969),cover);
}`;

const earthAir = earthCommon + `
void main() {
  vec3 n=normalize(localPosition);
  float mu=clamp(normalize(viewNormal).z,0.,1.);
  // The outer shell fades to transparent beyond the dense air near the surface.
  float impact=1.021*sqrt(max(0.,1.-mu*mu));
  float glow=pow(1.-mu,3.)*(1.-smoothstep(1.,1.021,impact));
  float day=smoothstep(-.18,.6,dot(n,light));
  pixel=vec4(vec3(.18,.49,.92),glow*(.10+.60*day));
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
  const uniforms={field:{value:volume},light:{value:new T.Vector3(1,0,0)},grid:{value:false},
    cloudPhase:{value:0},ambient:{value:.22}};
  const shader=(fragmentShader,options={})=>new T.ShaderMaterial({vertexShader:earthVertex,
    fragmentShader,uniforms,glslVersion:T.GLSL3,...options});
  const ocean=new T.Mesh(sphereGeometry,shader(earthGround));
  // Coast triangles span at most 3°. The small shell offset keeps their chords
  // clear of the curved ocean mesh without making coastline geometry flicker.
  const landMaterial=shader(earthGround,{defines:{LAND:1}});
  const cloudShell=new T.Mesh(sphereGeometry,shader(earthClouds,{transparent:true,depthWrite:false}));
  const airShell=new T.Mesh(sphereGeometry,shader(earthAir,{transparent:true,depthWrite:false}));
  cloudShell.scale.setScalar(1.004);
  airShell.scale.setScalar(1.021);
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
    update({light,grid=false,phase=0,ambient=.22,showAtmosphere=true}) {
      uniforms.light.value.copy(light);
      uniforms.grid.value=grid;
      uniforms.cloudPhase.value=phase;
      uniforms.ambient.value=ambient;
      cloudShell.visible=airShell.visible=showAtmosphere;
    },
    dispose() {
      live=false;
      land?.geometry.dispose();
      for(const material of [ocean.material,landMaterial,cloudShell.material,airShell.material]) material.dispose();
      volume.dispose();
    }
  };
}
