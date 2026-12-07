// Display RGB for RESOLVE biome classes 0–14; elevation, lighting and snow are applied at render time.
export const biomeColors=[
  [134,133,96],[42,82,55],[105,122,69],[68,101,61],[90,115,68],
  [64,94,69],[72,96,77],[152,155,89],[153,151,98],[107,135,92],
  [135,137,97],[150,150,125],[137,142,101],[212,182,133],[62,111,83]
];
export const earthVertex=`
out vec3 localPosition;
out vec3 viewNormal;
void main(){
 localPosition=position;
 viewNormal=normalMatrix*normalize(position);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const common=`
precision highp sampler3D;
uniform sampler3D field;
uniform vec3 light;
uniform float ambient,cloudPhase;
uniform bool grid;
in vec3 localPosition;
in vec3 viewNormal;
out vec4 pixel;
const float PI=3.14159265359;
float noise3(vec3 p) {
 vec3 f=fract(p); f=f*f*(3.-2.*f);
 return texture(field,(floor(p)+f+.5)/32.).r;
}
vec2 angles(vec3 n) {return vec2(atan(-n.z,n.x),asin(clamp(n.y,-1.,1.)));}
float gridLines(vec2 angle) {
 vec2 a=angle*(6./PI);
 vec2 distanceToLine=abs(fract(a+.5)-.5)/max(fwidth(a),vec2(.0001));
 return 1.-smoothstep(.2,1.,min(distanceToLine.x,distanceToLine.y));
}
`;

export const earthGround=common+`
uniform sampler2D terrain,biome;
uniform bool hasTerrain,hasBiome;
uniform vec2 terrainSize;
const vec3 biomeColor[15]=vec3[15](`+biomeColors.map(rgb=>'vec3('+rgb.map(x=>x+'.').join(',')+')').join(',')+`);

// Decode each height tap before mixing: filtering the split integer bytes
// independently could otherwise introduce discontinuities near byte carries.
ivec2 globeCell(ivec2 p,ivec2 size) {
 return ivec2((p.x%size.x+size.x)%size.x,clamp(p.y,0,size.y-1));
}
float heightTap(ivec2 p) {
 return dot(texelFetch(terrain,globeCell(p,ivec2(terrainSize)),0).rg,vec2(65280.,255.))-16384.;
}
float heightAt(vec2 uv) {
 if(!hasTerrain)return 0.;
 vec2 p=uv*terrainSize-.5,f=fract(p);
 ivec2 cell=ivec2(floor(p));
 float a=mix(heightTap(cell),heightTap(cell+ivec2(1,0)),f.x);
 float b=mix(heightTap(cell+ivec2(0,1)),heightTap(cell+1),f.x);
 return mix(a,b,f.y);
}
vec3 ecology(ivec2 cell,ivec2 size) {
 int cls=int(texelFetch(biome,globeCell(cell,size),0).r*255.+.5);
 return biomeColor[clamp(cls,0,14)];
}
vec3 groundColor(vec2 uv,vec3 n,vec2 ll,float h,float slope,float detail) {
 vec3 clr=biomeColor[0];
 if(hasBiome) {
   ivec2 size=textureSize(biome,0);
   vec2 p=uv*vec2(size)-.5, f=smoothstep(0.,1.,fract(p));
   ivec2 i=ivec2(floor(p));
   clr=mix(mix(ecology(i,size),ecology(i+ivec2(1,0),size),f.x),
           mix(ecology(i+ivec2(0,1),size),ecology(i+1,size),f.x),f.y);
 }
 float aspect=noise3(n*30.)*.56+noise3(108.*n)*.27+noise3(n*330.)*.17;
 // Exposed, steep high terrain and the latitude-dependent illustrative snow line.
 float rock=smoothstep(.065,.47,slope)*(.44+.48*smoothstep(750.,3200.,h));
 clr=mix(clr,vec3(158.,144.,126.)+vec3(22.,18.,16.)*(aspect-.5),rock);
 float snowline=6500.*pow(max(.04,cos(radians(ll.y))),1.8);
 float snow=smoothstep(snowline-220.,snowline+370.,h+(aspect-.5)*420.);
 float polar=max(smoothstep(63.,77.,-ll.y),
   (1.-smoothstep(.66,1.,length((ll-vec2(-42.,73.))/vec2(20.,13.))))*smoothstep(400.,1350.,h));
 clr=mix(clr,vec3(221.,228.,226.)+aspect*19.,max(snow,polar));
 return clr*(.91+.18*detail);
}
void main() {
 vec3 n=normalize(localPosition);
 vec2 a=angles(n), ll=degrees(a);
 vec2 uv=vec2(a.x/(2.*PI)+.5,.5-a.y/PI);
 float latitudeCos=max(.065,length(n.xz));
 // Use the screen footprint to retain the large-scale relief while zoomed out.
 vec2 d=max(1./terrainSize,vec2(min(.006,abs(dFdx(uv.x))+abs(dFdy(uv.x))),
                                 min(.006,abs(dFdx(uv.y))+abs(dFdy(uv.y)))));
 float h=heightAt(uv);
 float east=(heightAt(uv+vec2(d.x,0))-heightAt(uv-vec2(d.x,0)))/(80060458.*d.x*latitudeCos);
 float north=(heightAt(uv-vec2(0,d.y))-heightAt(uv+vec2(0,d.y)))/(40030229.*d.y);
 float slope=length(vec2(east,north));
 vec3 E=vec3(-sin(a.x),0.,-cos(a.x));
 vec3 N=cross(n,E);
 vec3 clr;
 float exaggerate;
#ifdef LAND
 float detail=noise3(126.*n)*.55+noise3(475.*n)*.28+noise3(1050.*n)*.17;
 clr=groundColor(uv,n,ll,h,slope,detail);
 exaggerate=4.;
#else
 // Shallow, broad shelves grade into the navy abyssal plain.
 float depth=hasTerrain?max(0.,-h):3500.;
 clr=mix(vec3(35.,123.,147.),vec3(18.,79.,116.),smoothstep(0.,360.,depth));
 clr=mix(clr,vec3(10.,52.,91.),smoothstep(320.,2300.,depth));
 clr=mix(clr,vec3(8.,36.,68.),smoothstep(2000.,6200.,depth));
 if(h>5.)clr=mix(clr,vec3(36.,86.,109.),smoothstep(5.,65.,h));
 float ice=smoothstep(79.,87.,abs(ll.y)+(noise3(n*40.)-.5)*4.);
 clr=mix(clr,vec3(217.,230.,236.),ice);
 exaggerate=2.6;
#endif
 vec3 normal=normalize(n-E*clamp(east*exaggerate,-1.45,1.45)-N*clamp(north*exaggerate,-1.45,1.45));
 float cosSolar=dot(n,light);
 float reliefLight=mix(cosSolar,dot(normal,light),.85);
 float diffuse=pow(max(0.,reliefLight),.63)*smoothstep(-.12,.06,cosSolar);
 // A small northwest cartographic fill makes topography legible at full phase.
 float fill=1.+clamp((east*.66-north*.76)*exaggerate,-.42,.42)*.64;
 clr*=fill*(ambient+(1.08-ambient)*diffuse)/255.;
 if(grid)clr=mix(clr,vec3(.65,.90,.91),.60*gridLines(a));
 pixel=vec4(clr,1.);
}`;

export const earthClouds=common+`
void main() {
 vec3 n=normalize(localPosition);
 float c=cos(cloudPhase),s=sin(cloudPhase);
 vec3 p=vec3(c*n.x-s*n.z,n.y,s*n.x+c*n.z);
 vec3 warp=vec3(noise3(p*3.+vec3(9,5,8)),noise3(p*4.+17.),noise3(p*3.+37.))-.5;
 vec3 q=p*vec3(9.,13.,9.)+vec3(5.*warp.x,4.*warp.y+1.4*p.x,4.*warp.z);
 float macro=.47*noise3(q)+.25*noise3(2.05*q+vec3(7,3,4))+.15*noise3(4.16*q)+.09*noise3(8.6*q)+.04*noise3(20.*q);
 float grain=.6*noise3(q*27.)+.4*noise3(q*52.);
 float veil=.06*smoothstep(.52,.70,noise3(q*.68));
 float cover=.83*smoothstep(.47,.70,macro+.019*abs(p.y)+(grain-.5)*.024)+veil;
 if(cover<.006)discard;
 float illumination=.18+.88*pow(max(0.,dot(n,light)+.028),.59);
 pixel=vec4(vec3(.933,.951,.975)*illumination*(.92+.11*grain),cover);
}`;
export const earthAir=common+`
void main(){
 vec3 n=normalize(localPosition);
 float mu=clamp(normalize(viewNormal).z,0.,1.);
 float impact=1.016*sqrt(max(0.,1.-mu*mu));
 float glow=pow(1.-mu,3.)*(1.-smoothstep(1.,1.016,impact));
 pixel=vec4(vec3(.22,.54,.91),glow*(.09+.53*smoothstep(-.18,.6,dot(n,light))));
}`;
