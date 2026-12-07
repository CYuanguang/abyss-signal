import { geography,isLand } from './earth-geography.js';
import { sampleEarthElevation } from './earth-relief.js';
import { earthVertex,earthGround,earthClouds,earthAir,biomeColors } from './earth-shaders.js';

const DEG=Math.PI/180;
let cpuData, cpuRadius=64;
export function prepareEarth(invalidate, options={}) {
  cpuData=geography(invalidate,options);
  cpuRadius=Math.max(1,options.radiusPx||64);
  return cpuData;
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

// Interpolate the representative biome colors, preserving the original class grid.
function ecology(grid,lon,lat,out) {
  if(!grid) {const c=biomeColors[0];out[0]=c[0];out[1]=c[1];out[2]=c[2];return;}
  const {width,height,data}=grid;
  const x=(lon+180)/360*width-.5,y=Math.max(0,Math.min(height-1,(90-lat)/180*height-.5));
  const ix=Math.floor(x),iy=Math.floor(y),left=(ix+width)%width,right=(left+1)%width;
  const row=iy*width,next=Math.min(iy+1,height-1)*width;
  const a=biomeColors[data[row+left]]||biomeColors[0],b=biomeColors[data[row+right]]||biomeColors[0];
  const c=biomeColors[data[next+left]]||biomeColors[0],d=biomeColors[data[next+right]]||biomeColors[0];
  const fx=smooth(0,1,x-ix),fy=smooth(0,1,y-iy);
  for(let i=0;i<3;i++)out[i]=mix(mix(a[i],b[i],fx),mix(c[i],d[i],fx),fy);
}

let lastPhase=NaN,cosPhase=1,sinPhase=0;
function cloudCover(nx,ny,nz,phase) {
  if(phase!==lastPhase) {cosPhase=Math.cos(phase);sinPhase=Math.sin(phase);lastPhase=phase;}
  const x=nx*cosPhase-nz*sinPhase,z=nx*sinPhase+nz*cosPhase;
  const a=x*9+5*(noise(x*3+9,ny*3+5,z*3+8)-.5);
  const b=ny*13+1.4*x+4*(noise(x*4+17,ny*4+17,z*4+17)-.5);
  const c=z*9+4*(noise(x*3+37,ny*3+37,z*3+37)-.5);
  const mass=noise(a,b,c)*.47+noise(2.05*a+7,2.05*b+3,2.05*c+4)*.25+
    noise(4.16*a,4.16*b,4.16*c)*.15+noise(8.6*a,8.6*b,8.6*c)*.09+noise(20*a,20*b,20*c)*.04;
  const grain=.6*noise(27*a,27*b,27*c)+.4*noise(52*a,52*b,52*c);
  return .83*smooth(.47,.70,mass+.019*Math.abs(ny)+(grain-.5)*.024)+.06*smooth(.52,.70,noise(.68*a,.68*b,.68*c));
}
export function earthPixel(nx,ny,nz,incidence,viewCos,phase,out,showAtmosphere=true,ambient=.22,light=null) {
  const phi=Math.atan2(-nz,nx),lat=Math.asin(Math.max(-1,Math.min(1,ny)))/DEG,lon=phi/DEG;
  const heights=cpuData?.heights;
  const land=isLand(cpuData?.land,lon,lat);
  const cosLat=Math.max(.065,Math.hypot(nx,nz));
  let h=0,east=0,north=0;
  if(heights) {
    const stepY=Math.max(180/heights.height,36/cpuRadius);
    const stepX=Math.min(4,stepY/cosLat);
    h=sampleEarthElevation(heights,lon,lat);
    east=(sampleEarthElevation(heights,lon+stepX,lat)-sampleEarthElevation(heights,lon-stepX,lat))/(222390*stepX*cosLat);
    north=(sampleEarthElevation(heights,lon,lat+stepY)-sampleEarthElevation(heights,lon,lat-stepY))/(222390*stepY);
  }
  if(land) {
    ecology(cpuData.biomes,lon,lat,out);
    const detail=.6*noise(126*nx,126*ny,126*nz)+.4*noise(475*nx,475*ny,475*nz);
    const slope=Math.hypot(east,north), rock=smooth(.065,.47,slope)*(.44+.48*smooth(750,3200,h));
    out[0]=mix(out[0],158+22*(detail-.5),rock);
    out[1]=mix(out[1],144+18*(detail-.5),rock);
    out[2]=mix(out[2],126+16*(detail-.5),rock);
    // Approximate elevation-based snow for the display palette.
    const snowline=6500*Math.pow(Math.max(.04,cosLat),1.8);
    const polar=Math.max(smooth(63,77,-lat),(1-smooth(.66,1,Math.hypot((lon+42)/20,(lat-73)/13)))*smooth(400,1350,h));
    const ice=Math.max(polar,smooth(snowline-220,snowline+370,h+(detail-.5)*420));
    const variation=.91+.18*detail;
    out[0]=mix(out[0],221+19*detail,ice)*variation;
    out[1]=mix(out[1],228+19*detail,ice)*variation;
    out[2]=mix(out[2],226+19*detail,ice)*variation;
  } else {
    const depth=heights?Math.max(0,-h):3500;
    const shelf=smooth(0,360,depth),slope=smooth(320,2300,depth),abyss=smooth(2000,6200,depth);
    const lake=smooth(5,65,h),ice=smooth(79,87,Math.abs(lat)+(noise(40*nx,40*ny,40*nz)-.5)*4);
    out[0]=mix(mix(mix(mix(mix(35,18,shelf),10,slope),8,abyss),36,lake),217,ice);
    out[1]=mix(mix(mix(mix(mix(123,79,shelf),52,slope),36,abyss),86,lake),230,ice);
    out[2]=mix(mix(mix(mix(mix(147,116,shelf),91,slope),68,abyss),109,lake),236,ice);
  }
  const exaggerate=land?4:2.6;
  const e=Math.max(-1.45,Math.min(1.45,east*exaggerate)),n=Math.max(-1.45,Math.min(1.45,north*exaggerate));
  let cosSurface=incidence;
  if(light) {
    const sinLon=Math.sin(phi),cosLon=Math.cos(phi);
    const directE=-sinLon*light.x-cosLon*light.z;
    const directN=-ny*cosLon*light.x+cosLat*light.y+ny*sinLon*light.z;
    cosSurface=mix(incidence,(incidence-e*directE-n*directN)/Math.sqrt(1+e*e+n*n),.85);
  }
  const fill=1+Math.max(-.42,Math.min(.42,(.66*east-.76*north)*exaggerate))*.64;
  const diffuse=Math.pow(Math.max(0,cosSurface),.63)*smooth(-.12,.06,incidence);
  const colorLight=fill*(ambient+(1.08-ambient)*diffuse);
  const alpha=showAtmosphere?cloudCover(nx,ny,nz,phase):0;
  const cloudLight=.18+.88*Math.pow(Math.max(0,incidence+.028),.59);
  const rim=showAtmosphere?Math.pow(1-sat(viewCos),3)*(.11+.63*diffuse):0;
  out[0]=mix(out[0]*colorLight,237*cloudLight,alpha)+rim*35;
  out[1]=mix(out[1]*colorLight,242*cloudLight,alpha)+rim*73;
  out[2]=mix(out[2]*colorLight,248*cloudLight,alpha)+rim*118;
  return out;
}
export function drawEarthThumbnail(canvas,{yaw=.26,pitch=.15,phase=0,showAtmosphere=true}={}) {
  prepareEarth(()=>drawEarthThumbnail(canvas,{yaw,pitch,phase,showAtmosphere}),{radiusPx:Math.min(canvas.width,canvas.height)/2});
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

function landGeometry(T, data) {
  const count=data.coordinates.length/2;
  const vertices=new Float32Array(count*3);
  for(let i=0;i<count;i++) {
    const lon=data.coordinates[i*2]*DEG/data.scale;
    const lat=data.coordinates[i*2+1]*DEG/data.scale;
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

function numericTexture(T,bytes,width,height,format) {
  const texture=new T.DataTexture(bytes,width,height,format,T.UnsignedByteType);
  texture.minFilter=texture.magFilter=T.NearestFilter;
  texture.unpackAlignment=1;texture.needsUpdate=true;
  return texture;
}
export function createEarthSurface(T,sphereGeometry,invalidate) {
  const group=new T.Group();
  const volume=new T.Data3DTexture(Uint8Array.from(lattice,n=>Math.round(n*255)),32,32,32);
  volume.format=T.RedFormat;volume.type=T.UnsignedByteType;
  volume.minFilter=volume.magFilter=T.LinearFilter;
  volume.wrapS=volume.wrapT=volume.wrapR=T.RepeatWrapping;
  volume.needsUpdate=true;
  const uniforms={field:{value:volume},light:{value:new T.Vector3(1,0,0)},grid:{value:false},
    terrain:{value:null},terrainSize:{value:new T.Vector2(1,1)},hasTerrain:{value:false},
    biome:{value:null},hasBiome:{value:false},cloudPhase:{value:0},ambient:{value:.22}};
  const shader=(fragmentShader,options={})=>new T.ShaderMaterial({vertexShader:earthVertex,
    fragmentShader,uniforms,glslVersion:T.GLSL3,...options});
  const ocean=new T.Mesh(sphereGeometry,shader(earthGround));
  const landMaterial=shader(earthGround,{defines:{LAND:1}});
  const cloudShell=new T.Mesh(sphereGeometry,shader(earthClouds,{transparent:true,depthWrite:false}));
  const airShell=new T.Mesh(sphereGeometry,shader(earthAir,{transparent:true,depthWrite:false}));
  cloudShell.scale.setScalar(1.003);
  airShell.scale.setScalar(1.016);
  cloudShell.renderOrder=2;
  airShell.renderOrder=3;
  group.add(ocean,cloudShell,airShell);
  let land,landSource,heightSource,live=true;
  const refresh=()=>{if(live)invalidate();};
  return {
    group,
    update({light,grid=false,phase=0,ambient=.22,showAtmosphere=true,radiusPx=64,highDetail=false,maxTextureSize=8192}) {
      const data=geography(refresh,{radiusPx,highDetail,maxTextureSize});
      if(data.land && landSource!==data.land) {
        if(land){group.remove(land);land.geometry.dispose();}
        landSource=data.land;
        land=new T.Mesh(landGeometry(T,landSource),landMaterial);
        land.scale.setScalar(1.0011);group.add(land);
      }
      if(data.heights && heightSource!==data.heights) {
        heightSource=data.heights;
        uniforms.terrain.value?.dispose();
        uniforms.terrain.value=numericTexture(T,heightSource.packed,heightSource.width,heightSource.height,T.RGFormat);
        uniforms.terrainSize.value.set(heightSource.width,heightSource.height);
        uniforms.hasTerrain.value=true;
      }
      if(data.biomes && !uniforms.hasBiome.value) {
        uniforms.biome.value=numericTexture(T,data.biomes.data,data.biomes.width,data.biomes.height,T.RedFormat);
        uniforms.hasBiome.value=true;
      }
      uniforms.light.value.copy(light);
      uniforms.grid.value=grid;
      uniforms.cloudPhase.value=phase;
      uniforms.ambient.value=ambient;
      cloudShell.visible=airShell.visible=showAtmosphere;
      return data.info;
    },
    dispose() {
      live=false;land?.geometry.dispose();volume.dispose();
      uniforms.terrain.value?.dispose();uniforms.biome.value?.dispose();
      for(const material of [ocean.material,landMaterial,cloudShell.material,airShell.material])material.dispose();
    }
  };
}
