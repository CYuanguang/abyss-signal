import * as T from './vendor/three.module.min.js';
import { ids, hues, TAU } from './space-math.js';
import { createEarthSurface } from './earth-surface.js';
import { earthReliefLevel } from './earth-relief.js';
import { earthColorLevel } from './earth-color.js';
import { sunSurfaceGLSL } from './sun-surface.js';
import { nightURL } from './earth-night.js';
import { createDiskPreview } from './black-hole-preview.js';
import { atlasRequest, gpuAtlasLimit } from './render-quality.js';

const vertex = `
varying vec2 texCoord;
varying vec3 local;
varying vec3 norm;
varying vec3 eye;
void main(){
  texCoord=uv;
  local=position;
  vec4 v=modelViewMatrix*vec4(position,1.);
  norm=normalize(normalMatrix*normal);
  eye=normalize(-v.xyz);
  gl_Position=projectionMatrix*v;
}`;
const common = `
varying vec2 texCoord; varying vec3 local; varying vec3 norm; varying vec3 eye;
uniform sampler2D atlas; uniform sampler2D ringMap;
uniform bool hasMap; uniform bool hasRing; uniform bool gridOn;
uniform vec3 base; uniform vec3 localLight;
uniform float ringInner; uniform float ringOuter;
float ringDensity(float r){
  if(r<=ringInner||r>=ringOuter) return 0.;
  float u=(r-ringInner)/(ringOuter-ringInner);
  if(hasRing) return texture2D(ringMap,vec2(u,.5)).a;
  return (.62+.17*sin(65.*r)+.11*sin(258.*r))*(.1+.9*smoothstep(.001,.013,abs(u-.69)));
}
`;
const bodyFragment = common+`
uniform bool saturn;
uniform bool hasDetail;
uniform sampler2D detailMap;
uniform vec4 detailBounds;
uniform float ambient; uniform float atmosphere;
uniform float crisp;
uniform float contrast;
uniform bool moonRelief;
uniform sampler2D lunarHeight;
void main(){
  vec3 n=normalize(local);
  vec3 color=hasMap ? texture2D(atlas,texCoord).rgb : base;
  if(hasMap && crisp>0.){
    // Recover local contrast at the actual footprint, without changing
    // the coordinates of any landmark. Only the Moon uses this height map.
    vec3 broad=texture2D(atlas,texCoord,1.7).rgb;
    color+=clamp(color-broad,vec3(-.105),vec3(.105))*crisp;
    color=clamp((color-.42)*contrast+.42,0.,1.);
  }
  if(moonRelief && abs(n.y)<.99) {
    vec2 s=vec2(1./1024.,0.),t=vec2(0.,1./512.);
    float dx=texture2D(lunarHeight,texCoord+s).r-texture2D(lunarHeight,texCoord-s).r;
    float dy=texture2D(lunarHeight,texCoord+t).r-texture2D(lunarHeight,texCoord-t).r;
    vec3 east=normalize(vec3(n.z,0.,-n.x));
    n=normalize(n-1.8*(dx*east+dy*cross(n,east)));
  }
  if(hasDetail) {
    vec2 uv=(vec2(texCoord.x,1.-texCoord.y)-detailBounds.xy)/(detailBounds.zw-detailBounds.xy);
    if(min(uv.x,uv.y)>=0. && max(uv.x,uv.y)<1.) {
      vec4 detail=texture2D(detailMap,vec2(uv.x,1.-uv.y));
      color=mix(color,detail.rgb,detail.a);
    }
  }
  float incidence=dot(n,localLight);
  float limb=pow(1.-clamp(dot(normalize(norm),normalize(eye)),0.,1.),3.);
  {
    float diffuse=pow(max(0.,incidence+.008),.54)*smoothstep(-.025,.035,incidence);
    float shadow=1.;
    if(saturn && abs(localLight.y)>.002) {
      float t=-local.y/localLight.y;
      if(t>0.) {
        float r=length((local+t*localLight).xz);
        float tau=ringDensity(r);
        shadow-=.86*(1.-pow(1.-clamp(tau,0.,1.),1./max(.18,abs(localLight.y))));
      }
    }
    color*=ambient+(1.07-ambient)*diffuse*shadow;
    color+=atmosphere*limb*(.1+.9*diffuse)*vec3(.53,.76,.99);
  }
  if(gridOn) {
    vec2 scaled=texCoord*vec2(12.,6.);
    vec2 delta=abs(fract(scaled-.5)-.5)/max(fwidth(scaled),vec2(.0001));
    float line=1.-smoothstep(.25,1.05,min(delta.x,delta.y));
    color=mix(color,vec3(.65,.9,.91),line*.56);
  }
  gl_FragColor=vec4(color,1.);
}`;
const sunFragment = common + sunSurfaceGLSL + `
uniform float seconds;
uniform float radiusPx;
void main() {
  vec3 color = sunSurface(normalize(local), clamp(dot(normalize(norm),normalize(eye)),0.,1.), seconds, radiusPx);
  if(gridOn) {
    vec2 scaled=texCoord*vec2(12.,6.);
    vec2 delta=abs(fract(scaled-.5)-.5)/max(fwidth(scaled),vec2(.0001));
    color=mix(color,vec3(.54,.85,.88),.6*(1.-smoothstep(.25,1.05,min(delta.x,delta.y))));
  }
  gl_FragColor=vec4(color,1.);
}`;
const ringFragment = common+`
void main(){
  float r=length(local.xz);
  float u=clamp((r-ringInner)/(ringOuter-ringInner),0.,1.);
  vec4 c=hasRing?texture2D(ringMap,vec2(u,.5)):vec4(vec3(.82,.74,.60)*(.88+.11*sin(150.*r)),ringDensity(r));
  float t=dot(-local,localLight);
  float impact=length(local+max(0.,t)*localLight);
  float light=t<=0.?1.:smoothstep(.99,1.01,impact);
  float elevation=max(.1,abs(localLight.y));
  float density=1.-pow(1.-clamp(c.a,0.,1.),1./max(.17,abs(dot(normalize(norm),normalize(eye)))));
  float direct=dot(norm,eye)*localLight.y>=0.?1.:.64;
  if(c.a<.015) discard;
  gl_FragColor=vec4(c.rgb*(.13+.91*light*direct)*(.86+.24*sqrt(elevation)),mix(c.a,density,.65));
}`;

function ringGeometry(inner,outer) {
  const p=[],uv=[],idx=[];
  for(let j=0;j<=256;j++) {
    const a=TAU*j/256;
    for(const [u,r] of [[0,inner],[1,outer]]) {
      p.push(Math.cos(a)*r,0,Math.sin(a)*r); uv.push(u,j/256);
    }
    if(j<256) { const k=2*j; idx.push(k,k+2,k+1,k+1,k+2,k+3); }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

export function createGpu(canvas,bodyById,invalidate) {
  let gl;
  try {
    const options={alpha:true,antialias:true,powerPreference:'high-performance'};
    const context=canvas.getContext('webgl2',options);
    if(!context)return null;
    gl = new T.WebGLRenderer({canvas,context,...options});
  }
  catch { return null; }
  gl.autoClear=false;
  gl.setClearColor(0,0);
  let active=true, updated=0,diskPreview;
  const cache=new Map(), failed=new Set(), loading=new Set();
  const coarse=matchMedia('(pointer: coarse)').matches;
  const saveData=!!navigator.connection?.saveData;
  const constrained=coarse||(navigator.deviceMemory||8)<6||saveData;
  const maxAnisotropy=gl.capabilities.getMaxAnisotropy();
  const blank=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1); blank.needsUpdate=true;
  const lookup=(url,maxWidth=Infinity)=> {
    if(!url) return null;
    const key=url+'@'+maxWidth;
    if(failed.has(key)) return null;
    const hit=cache.get(key);
    if(hit) {hit.touched=++updated; return hit.map;}
    if(!loading.has(key)) {
      loading.add(key);
      new T.TextureLoader().load(url, texture=>{
        loading.delete(key);
        if(!active) {texture.dispose();return;}
        if(texture.image.width>maxWidth) {
          const image=texture.image,c=document.createElement('canvas');
          c.width=maxWidth;c.height=Math.max(1,Math.round(maxWidth*image.height/image.width));
          const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,c.width,c.height);
          texture.image=c;texture.needsUpdate=true;
        }
        texture.anisotropy=Math.min(8,maxAnisotropy);
        if(texture.image.height>128)texture.wrapS=T.RepeatWrapping;
        texture.colorSpace=T.NoColorSpace;
        cache.set(key,{map:texture,touched:++updated}); invalidate();
      },undefined,()=>{loading.delete(key);failed.add(key);invalidate();});
    }
    return null;
  };
  const sphere=new T.SphereGeometry(1,112,72), fineSphere=new T.SphereGeometry(1,192,128);
  const ring=bodyById.saturn.ring;
  const inner=ring?.innerRadiusRatio || 1.24, outer=ring?.outerRadiusRatio || 2.27;
  const ringGeo=ringGeometry(inner,outer);
  const models=ids.map((id,i)=>{
    const uniforms={
      atlas:{value:blank},ringMap:{value:blank},hasMap:{value:false},hasRing:{value:false},gridOn:{value:false},
      detailMap:{value:blank},hasDetail:{value:false},detailBounds:{value:new T.Vector4()},
      crisp:{value:0},contrast:{value:1},moonRelief:{value:false},lunarHeight:{value:blank},
      localLight:{value:new T.Vector3()},base:{value:new T.Vector3(...new T.Color(hues[i]).convertLinearToSRGB().toArray())},
      seconds:{value:0},radiusPx:{value:0},saturn:{value:id==='saturn'},ambient:{value:.23},atmosphere:{value:i===3 ? .76 : [7,8].includes(i) ? .35 : 0},
      ringInner:{value:inner},ringOuter:{value:outer}
    };
    const scene=new T.Scene(), model=new T.Group();
    const earth=id==='earth' ? createEarthSurface(T,sphere,invalidate) : null;
    if (earth) model.add(earth.group);
    else {
      const skin=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:id==='sun'?sunFragment:bodyFragment});
      model.add(new T.Mesh(sphere,skin));
    }
    if(id==='saturn'){
      const mat=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:ringFragment,side:T.DoubleSide,transparent:true,depthWrite:false});
      model.add(new T.Mesh(ringGeo,mat));
    }
    scene.add(model);
    return {id,scene,model,uniforms,earth};
  });
  return {
    drawDisk(options){
      if(diskPreview===undefined)diskPreview=createDiskPreview(T,gl);
      return diskPreview?.draw(options);
    },
    resize(w,h,dpr) {gl.setPixelRatio(dpr);gl.setSize(w,h,false);},
    clear(w,h) {gl.setScissorTest(false);gl.setViewport(0,0,w,h);gl.clear(true,true,true);},
    draw(item,camera,view,H) {
      const {id,scene,model,uniforms,earth}=models[item.i];
      const body=bodyById[id];
      const wanted=item.r*gl.getPixelRatio()*6.3;
      let info=null;
      if (earth || id==='sun') {
        uniforms.seconds.value=item.motionSeconds;
        uniforms.radiusPx.value=wanted/6.3;
      } else {
        const source=(item.useSurface?body.surfaceLayer || body.texture:body.texture) || {};
        const level=item.hd||wanted>1536?'high':wanted>460?'medium':'low';
        const available=item.focus?gl.capabilities.maxTextureSize:Math.min(2048,gl.capabilities.maxTextureSize);
        const maxWidth=gpuAtlasLimit(source.width,wanted,available,coarse||saveData,item.hd);
        const request=atlasRequest(source,level,maxWidth);
        const map=lookup(request.url,request.limit) || (level==='high' && lookup(source.medium)) || lookup(source.low);
        uniforms.atlas.value=map || blank;
        uniforms.hasMap.value=!!map;
        uniforms.crisp.value=item.overview?0:item.moving?.18:id==='mars'||id==='jupiter'?.64:.38;
        uniforms.contrast.value=item.overview?1:id==='jupiter'?1.15:id==='saturn'?1.09:id==='mars'?1.12:1.04;
        const height=id==='moon'&&!item.overview?lookup('./assets/maps/moon-height.jpg'):null;
        uniforms.moonRelief.value=!!height;
        uniforms.lunarHeight.value=height||blank;
        const detail=source.detail && item.focus && !item.preview ? lookup(source.detail.url) : null;
        uniforms.detailMap.value=detail || blank;
        uniforms.hasDetail.value=Boolean(map && detail);
        if(detail) uniforms.detailBounds.value.fromArray(source.detail.bounds);
        info={width:map?.image.width||0,target:request.width,pending:loading.has(request.url+'@'+request.limit),detailLoaded:uniforms.hasDetail.value};
      }
      if (!earth) model.children[0].geometry=item.hd?fineSphere:sphere;
      if(id==='saturn') {
        const rings=bodyById.saturn.ring;
        const ringMap=lookup(rings?.[wanted>900?'high':'low']) || lookup(rings?.low);
        uniforms.hasRing.value=!!ringMap;uniforms.ringMap.value=ringMap || blank;
      }
      model.position.copy(item.center);model.quaternion.copy(item.frame);model.scale.setScalar(item.radius);
      uniforms.localLight.value.copy(item.light).applyQuaternion(item.frame.clone().invert());
      uniforms.ambient.value=item.overview ? .55 : earth&&item.night ? .095 : item.closeDetail ? .25 : .16;
      // Soft rim only in the wide model; near mode keeps contrast in the atlas.
      const rim=[0,0,.20,.76,.16,.15,.20,.35,.35][item.i];
      uniforms.atmosphere.value=item.useSurface?0:(rim??0)*(item.closeDetail?.42:1);
      uniforms.gridOn.value=!!item.grid;
      if(earth) {
        const reliefLevel=earthReliefLevel({radiusPx:wanted/6.3,zoom:item.zoom,focus:item.focus,
          near:item.closeDetail,hd:item.hd,preview:item.preview,overview:item.overview,
          maxSize:gl.capabilities.maxTextureSize,constrained,saveData});
        info=earth.update({light:uniforms.localLight.value,grid:item.grid,phase:item.motionSeconds*.019,
          night:item.night?lookup(nightURL,Math.min(constrained?1800:3600,gl.capabilities.maxTextureSize)):null,
          ambient:uniforms.ambient.value,showAtmosphere:item.showAtmosphere,reliefLevel,colorLevel:earthColorLevel({focus:item.focus,zoom:item.zoom,hd:item.hd,maxSize:gl.capabilities.maxTextureSize,limited:coarse||saveData})});
      }
      gl.setViewport(view.x,H-view.y-view.h,view.w,view.h);
      gl.setScissor(view.x,H-view.y-view.h,view.w,view.h);gl.setScissorTest(true);
      gl.render(scene,camera);
      return info;
    },
    trim() {
      // Release stale high-detail atlases after switching through several bodies.
      const large=[...cache.entries()].filter(([,v])=>v.map.image.height>256 && v.map.image.width>1500).sort((a,b)=>b[1].touched-a[1].touched);
      let bytes=0;
      const budget=(coarse?96:240)*1024**2;
      // Retain at least the four most recently used entries for comparison and fallbacks.
      for(const [key,rec] of large) {
        const size=rec.map.image.width*rec.map.image.height*4*4/3;
        if(bytes+size>budget && rec.touched<updated-3) {rec.map.dispose();cache.delete(key);}
        else bytes+=size;
      }
    },
    dispose() {
      diskPreview?.dispose();
      active=false; sphere.dispose();fineSphere.dispose();ringGeo.dispose();blank.dispose();
      for(const {model,earth} of models) { if(earth) earth.dispose(); else model.traverse(o=>o.material?.dispose()); }
      for(const {map} of cache.values()) map.dispose();
      gl.dispose();
    }
  };
}
