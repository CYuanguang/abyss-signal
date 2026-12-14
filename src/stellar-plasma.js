// Orthographic sphere and optically thin circumstellar structures. Radiance
// and length contrasts are deliberately compressed for the appearance view.
const vert=`#version 300 es
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const frag=`#version 300 es
precision highp float;
precision highp sampler3D;
out vec4 outColor;
uniform sampler3D field;
uniform vec2 extent,angle;
uniform float clock,radius,proto,gas,giant,dwarf,dark,heat,zoom;
uniform vec3 tint;
mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
float noise3(vec3 p){return texture(field,p/64.).r;}
float fbm(vec3 p){
 float f=noise3(p)*.51;
 p=p.yzx*2.04+13.2;f+=.26*noise3(p);
 p=p.yzx*2.07+18.1;f+=.14*noise3(p);
 return f+.09*noise3(p.zxy*2.12+17.);
}
float peak(float a){return exp(-a*a);}
vec3 local(vec3 p){
 p.yz=turn(-angle.y)*p.yz;
 p.xz=turn(-angle.x)*p.xz;
 return p;
}
float rand(vec2 p){
 vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
 v+=dot(v,v.yzx+19.19);
 return fract((v.x+v.y)*v.z);
}
vec3 stars(vec2 p,float size,float limit){
 vec2 cell=floor(p*size),pos=fract(p*size);
 float n=rand(cell);
 if(n<limit)return vec3(0.);
 vec2 d=pos-.18-.64*vec2(rand(cell+2.),rand(cell+9.));
 float v=(n-limit)/(1.-limit),r=dot(d,d);
 return mix(vec3(.61,.76,1.),vec3(1.,.84,.69),rand(cell+5.))*
   (.14+.63*v*v)*(exp(-r*min(475.,extent.y*extent.y/(size*size*1.2)))+.09*exp(-r*36.));
}
vec3 sky(vec2 p){
 vec2 s=p+vec2(.067*angle.x,.04*angle.y);
 float f=fbm(vec3(s*3.,11.8));
 float lanes=peak((s.x+.63*s.y+.49+f*.27)*4.);
 vec3 diffuse=vec3(.011,.021,.042)+vec3(.052,.083,.123)*f*f;
 return diffuse+vec3(.078,.058,.051)*lanes*f+stars(s,27.,.86)+stars(s+69.,73.,.951)*.43;
}
float spot(vec3 n,vec3 dir,float size,float g){
 float d=length(n-normalize(dir))/size+.5*(g-.5);
 return .46*(1.-smoothstep(.48,1.16,d))+.5*(1.-smoothstep(.23,.59,d));
}
vec3 star(vec3 n,float mu){
 vec3 flow=n*(6.5-giant*2.)+clock*.023;
 float cells=fbm(flow);
 float twist=fbm(flow*2.8+cells*1.2);
 vec3 p=(n+.052*vec3(cells,twist,fbm(flow.zxy+19.)))*(1.-.73*giant);
 float detail=noise3(p*455.+clock*.08);
 float granules=noise3(p*185.+detail*.62+clock*.045);
 float veins=fbm(p*71.+granules*.52);
 float clumps=fbm(flow*3.9+vec3(twist*.38,cells,detail*.19));
 float filaments=1.-smoothstep(.024,.14,abs(veins-.5));
 float light=.56*(cells-.5)+.82*(clumps-.5)+.73*(granules-.5)+.52*(detail-.5)-.155*filaments;
 float sunspot=spot(n,vec3(.73,.46,.87),.059,granules)
  +spot(n,vec3(.82,.43,.83),.031,detail)+spot(n,vec3(.24,-.19,1.),.027,detail)
  +spot(n,vec3(.19,-.16,1.),.017,granules)+spot(n,vec3(-.52,-.24,.85),.046,granules)
  +spot(n,vec3(-.63,-.19,.83),.024,detail)+spot(n,vec3(.65,.27,-.81),.055,granules)
  +spot(n,vec3(-.89,.12,-.36),.048,detail);
 sunspot=min(.97,sunspot)*(1.-giant)*(1.-dwarf);
 float limb=.37+.63*pow(mu,.54);
 float activity=pow(smoothstep(.48,.96,twist+clumps*.24),3.)*(.55+1.32*granules);
 vec3 base=tint*vec3(.74+.26*limb,limb,limb*limb);
 base*=1.+light*vec3(.42,1.11,1.49);
 base+=vec3(.48,.34,.18)*activity;
 base+=vec3(.11,.07,.02)*pow(1.-mu,6.);
 vec3 white=mix(vec3(1.,.43,.25),vec3(1.,.96,.87),smoothstep(1600.,5200.,heat));
 white=mix(white,vec3(.7,.86,1.14),smoothstep(5500.,13500.,heat));
 white*=.79+.25*limb+light*.084;
 white+=vec3(.2,.18,.1)*mu*heat/(heat+8200.);
 white*=.48+.61*smoothstep(1450.,5600.,heat);
 return mix(base*(1.-sunspot),white,dwarf)*(1.-dark)+dark*vec3(.075,.104,.125)*pow(1.-mu,3.);
}
vec3 halo(vec2 dir,float dist){
 float h=max(0.,dist-1.);
 vec3 n=local(vec3(dir,0.));
 float curl=fbm(n*5.+vec3(h,-h,clock*.017));
 vec3 p=n*(11.+h*1.6)+curl*(1.+h*3.);
 float arcs=fbm(p*1.5+vec3(h*6.-clock*.042,0.,0.));
 float ray=noise3(p*12.2+arcs*3.1);
 float fibre=fbm(p*4.7+vec3(h*13.-clock*.075)+curl);
 float emission=pow(max(0.,.5*arcs+.46*fibre+.44*curl-.39),3.);
 vec3 light=vec3(1.,.31,.065)*exp(-h*6.7)*(.1+2.8*emission+.14*ray);
 light+=vec3(1.,.51,.13)*exp(-h*2.55)*(.06+emission*.65);
 light+=vec3(.95,.32,.052)*exp(-h*29.)*(.31+1.34*max(0.,fibre-.37));
 light+=vec3(1.,.54,.21)*exp(-h*176.)*(.29+1.4*ray);
 // Arc emission on a band of closed loops just beyond the limb.
 float a=atan(dir.y,dir.x);
 for(int j=0;j<6;j++){
   float k=float(j),da=a-(.23+k*1.047+.39*sin(k*2.77))+.31*angle.x;
   float side=sin(da),height=.033+.132*fract(k*.619+.23)+.012*sin(clock*.48+k);
   if(cos(da)<.94)continue;
   float breadth=height*(.49+.25*cos(k*3.));
   float ring=length(vec2((side+.43*h*sin(k+1.))/breadth,h/height))+.23*(fibre-.5);
   light+=vec3(1.,.275,.05)*(.6*peak((ring-.95)*22.)+.24*peak((ring-.91)*6.5))*(.22+ray);
 }
 vec3 wd=mix(vec3(.88,.34,.13),vec3(.39,.68,1.),smoothstep(3800.,12500.,heat));
 wd*=.29+smoothstep(1900.,7600.,heat);
 return mix(light*vec3(1.,.95-giant*.42,.69),wd*(.14*exp(-h*1.2)+.44*exp(-h*11.)),dwarf)*(1.-dark);
}
// An inclined dust disk. Its near and far halves are occulted separately.
vec4 dust(vec2 uv){
 vec2 q=turn(-.28)*uv;
 float inc=clamp(.13+angle.y*.54,-.88,.88);
 float depth=q.y/(inc<0.?min(inc,-.095):max(inc,.095));
 vec2 v=vec2(q.x,depth);
 float r=length(v);
 float a=atan(v.y,v.x)+angle.x+clock*.08/(.22+r);
 vec3 p=vec3(cos(a)*r,sin(a)*r,r);
 float cl=fbm(p*5.8);
 float stream=sin(r*32.+cl*4.-a*2.)*.5+.5;
 float t=fbm(p*27.+cl*2.);
 float f=fbm(p*90.+t*2.);
 float density=exp(-r*1.21)*smoothstep(.24,.47,r)*(.22+stream*.52+.65*t+f*.35);
 density*=.49+.51*smoothstep(.06,.09,abs(r-.94));
 vec3 color=mix(vec3(1.32,.57,.21),vec3(.62,.71,.89),smoothstep(.21,1.25,r));
 color*=density*(.5+cl+t);
 return vec4(color,depth);
}
vec3 cloud(vec2 uv){
 vec2 q=turn(-.58)*uv;
 vec3 layer=local(vec3(q,.21));
 float d=length(q*vec2(.78,1.2));
 float cl=fbm(layer*3.85+clock*.008);
 float n=fbm(layer*13.+cl*2.);
 float g=fbm(layer*55.+vec3(n+cl));
 float r=d+cl*.29+n*.117+g*.066-.24;
 float petal=.93+.14*cos(2.*atan(q.y,q.x));
 float shell=peak((r-petal)*10.)+.52*peak((r-.74)*17.);
 float wisp=peak((r-1.29)*6.)+.14*peak((r-1.6)*12.);
 vec3 c=vec3(.18,.65,.79)*peak((r-.65)*2.6)*(.12+g*n*1.6);
 c+=mix(vec3(.25,.91,.79),vec3(.92,.36,.19),smoothstep(.69,1.09,r))*shell*(.26+1.4*n*g);
 c+=vec3(.95,.28,.17)*wisp*(.08+g*n);
 return c*pow(max(.05,cl*.65+n*.78+g*.56),2.);
}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*extent)/min(extent.x,extent.y);
 vec2 p=uv/radius;
 float r=length(p);
 vec3 color=sky(uv);
 vec4 disk=vec4(0.);
 if(proto>.001){disk=dust(uv*2.34/zoom);color+=disk.rgb*proto;}
 if(gas>.001)color+=gas*cloud(uv*2.96/zoom);
 if(r<1.){
   float z=sqrt(max(0.,1.-r*r));
   vec3 n=local(vec3(p,z));
   color=star(n,z);
   if(proto>.001&&disk.a<0.)color=color*(1.-.39*disk.r*proto)+disk.rgb*.45*proto;
 }else{
   if(r<4.&&dark<1.)color+=halo(p/r,r)*(1.-smoothstep(3.,4.,r));
   if(dark>0.)color+=dark*vec3(.08,.14,.19)*exp(-abs(r-1.)*39.);
 }
 outColor=vec4(max(vec3(0.),color),1.);
}`;

export function createPlasma(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:false});
 if(!gl)return null;
 const program=gl.createProgram();
 for(const [kind,code] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
   const sh=gl.createShader(kind);
   gl.shaderSource(sh,code);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
   gl.attachShader(program,sh);gl.deleteShader(sh);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const field=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_3D,field);
 for(const dir of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,dir,gl.REPEAT);
 for(const mode of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,mode,gl.LINEAR);
 let seed=27931;
 const volume=Uint8Array.from({length:64**3},()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed>>>24;});
 gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,64,64,64,0,gl.RED,gl.UNSIGNED_BYTE,volume);
 const u={};
 for(const id of 'extent angle radius clock proto gas giant dwarf dark heat zoom tint'.split(' '))u[id]=gl.getUniformLocation(program,id);
 return ({yaw,pitch,clock,zoom,tint,...params})=>{
   gl.viewport(0,0,canvas.width,canvas.height);
   gl.uniform2f(u.extent,canvas.width,canvas.height);
   gl.uniform2f(u.angle,yaw,pitch);
   gl.uniform1f(u.clock,clock);
   gl.uniform1f(u.zoom,zoom);
   gl.uniform3fv(u.tint,tint);
   for(const [name,v] of Object.entries(params))gl.uniform1f(u[name],v);
   gl.drawArrays(gl.TRIANGLES,0,3);
 };
}
