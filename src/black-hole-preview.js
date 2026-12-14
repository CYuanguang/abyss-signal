import { getRayTable, rayBands, ANGLE_SAMPLES, MAX_ANGLE, MAX_B, CRITICAL_B } from './black-hole-rays.js';
import { getEmission, spectralTable, RADIUS_SAMPLES, AZIMUTH_SAMPLES, TEMP_MIN,
  TEMP_COEFF, TEMP_STEPS, QUASAR_Z, INNER, OUTER } from './black-hole-emission.js';

// The interactive path samples exactly the same Schwarzschild ray table
// and colour data as the high-quality still renderer. It interpolates
// linearly within a band instead of taking 16 cubic interpolation taps.
const f=n=>n.toFixed(11);
const lookup=rayBands.map(({lo,hi,start,invStep})=>
  `if(b <= ${f(hi)}) return ${f(start+1)}+(b-${f(lo)})*${f(invStep)};`
).join('\n');
const fragment=`
precision highp float;
precision highp sampler2D;
in vec2 point;
out vec4 pixel;
uniform sampler2D rayMap,temperatures,colours;
uniform vec2 size,center;
uniform float units,phase,yaw,pitch,exposure,z;
uniform bool grid,standard;
const float PI=3.14159265;
float column(float b) {
  ${lookup}
  return 0.;
}
float bilinear(sampler2D tex,vec2 ij,int wrapAt) {
  ivec2 a=ivec2(floor(ij)), b=a+1;
  if(wrapAt>0 && b.x>=wrapAt)b.x=0;
  vec2 w=fract(ij);
  float p=mix(texelFetch(tex,a,0).r,texelFetch(tex,ivec2(b.x,a.y),0).r,w.x);
  float q=mix(texelFetch(tex,ivec2(a.x,b.y),0).r,texelFetch(tex,b,0).r,w.x);
  return mix(p,q,w.y);
}
vec3 srgb(vec3 c){
  return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
}
void main(){
  vec2 p=(point*size-center)*units;
  float b=length(p);
  if(b>=${f(MAX_B)})discard;
  if(b<.125){pixel=vec4(0.,0.,0.,1.);return;}
  vec2 dir=p/b;
  float s=abs(pitch)<.000001?.000001:sin(pitch),c=cos(pitch);
  float theta=atan(abs(s),-sign(s)*dir.y*c);
  float col=column(b);
  float weight=0.;
  vec3 result=vec3(0.);
  for(int n=0;n<2;n++){
    float angle=theta+float(n)*PI;
    float u=bilinear(rayMap,vec2(col,angle*${f((ANGLE_SAMPLES-1)/MAX_ANGLE)}),0);
    if(u<=0.||u>=.5)break;
    float r=1./u;
    if(r<${f(INNER)}||r>${f(OUTER)})continue;
    float cover=smoothstep(0.,24.,${f(OUTER)}-r);
    float az=yaw+atan(sin(angle)*dir.x,cos(angle)*c-sin(angle)*dir.y*s);
    float x=fract((az-phase*pow(${f(INNER)}/r,1.5))/(2.*PI))*${f(AZIMUTH_SAMPLES)};
    float y=sqrt(max(0.,(r-${f(INNER)})/${f(OUTER-INNER)}))*${f(RADIUS_SAMPLES-1)};
    float temp=bilinear(temperatures,vec2(x,min(y,${f(RADIUS_SAMPLES-1.001)})),${AZIMUTH_SAMPLES});
    float shift=sqrt(1.-3.*u)/(1.+p.x*c*u*sqrt(u));
    float mu=clamp(shift*u*sqrt(max(0.,b*b-p.x*p.x*c*c)),0.,1.);
    float received=temp*(standard?1.:shift)*z;
    int index=int(clamp(round(log(max(1.,received/${f(TEMP_MIN)}))*${f(TEMP_COEFF)}),0.,${f(TEMP_STEPS-1)}));
    vec4 spectrum=texelFetch(colours,ivec2(index,0),0);
    float raw=received<${f(TEMP_MIN)}?0.:spectrum.w*(.5+.75*mu)*exposure;
    float lum=raw/(1.+raw);
    float peak=lum*max(max(spectrum.r,spectrum.g),spectrum.b);
    float sat=peak>1.?(1.-lum)/(peak-lum):1.;
    vec3 rgb=lum*mix(vec3(1.),spectrum.rgb,sat);
    if(grid&&cover>.15){
      vec2 uv=vec2(az*6./PI,(r-${f(INNER)})*.25);
      if(any(lessThan(abs(uv-round(uv)),vec2(.016,.019))))rgb=.55*rgb+vec3(.16,.24,.29);
    }
    result+=rgb*cover*(1.-weight);
    weight+=cover*(1.-weight);
    if(weight>.9999)break;
  }
  weight+=clamp(.5+(${f(CRITICAL_B)}-b)/units,0.,1.)*(1.-weight);
  if(weight<=0.)discard;
  pixel=vec4(srgb(result/weight),weight);
}`;

export function createDiskPreview(T,renderer) {
  const rays=getRayTable(),width=rays.length/ANGLE_SAMPLES;
  if(renderer.capabilities.maxTextureSize<width)return null;
  const {field,base}=getEmission();
  const temp=field.map((v,i)=>v*base[Math.floor(i/AZIMUTH_SAMPLES)]);
  function texture(a,w,h,format=T.RedFormat){
    const tex=new T.DataTexture(a,w,h,format,T.FloatType);
    tex.needsUpdate=true;return tex;
  }
  const values={
    rayMap:texture(rays,width,ANGLE_SAMPLES),
    temperatures:texture(temp,AZIMUTH_SAMPLES,RADIUS_SAMPLES),
    colours:texture(spectralTable(),TEMP_STEPS,1,T.RGBAFormat),
    size:new T.Vector2(),center:new T.Vector2(),units:1,phase:0,yaw:0,pitch:0,exposure:1,z:1,grid:false,standard:false
  };
  const uniforms=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]));
  const material=new T.ShaderMaterial({
    uniforms,glslVersion:T.GLSL3,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:'out vec2 point; void main(){point=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:fragment
  });
  const scene=new T.Scene(),camera=new T.Camera(),geo=new T.PlaneGeometry(2,2);
  const plane=new T.Mesh(geo,material);
  plane.frustumCulled=false;scene.add(plane);
  return {
    draw({width,height,centerX,centerY,shadowRadiusPx,yaw,pitch,grid,phase,standardLight,earth,ev}){
      values.size.set(width,height);values.center.set(centerX,height-centerY);
      uniforms.units.value=CRITICAL_B/shadowRadiusPx;
      uniforms.yaw.value=yaw;uniforms.pitch.value=pitch;uniforms.grid.value=grid;
      uniforms.phase.value=phase;uniforms.standard.value=standardLight;
      uniforms.z.value=earth?1/(1+QUASAR_Z):1;
      uniforms.exposure.value=2**ev/1e11;
      renderer.render(scene,camera);
      return {columns:renderer.domElement.width,rows:renderer.domElement.height,moving:true,preview:true};
    },
    dispose(){
      values.rayMap.dispose();values.temperatures.dispose();values.colours.dispose();
      material.dispose();geo.dispose();
    }
  };
}
