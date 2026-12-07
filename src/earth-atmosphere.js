// Thin spherical Earth atmosphere; lengths normalized by mean Earth radius.
const top=1.014, rayHeight=.00126, hazeHeight=.00022, steps=8;
export const EARTH_AIR_RADIUS=top;
const ray=[34,79,166], mie=10.5;
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(lo,hi,x)=>{const t=sat((x-lo)/(hi-lo));return t*t*(3-2*t);};
const channel=(x,peak)=>255*Math.sqrt(Math.max(0,x/peak));

// impact2 = squared projected ray distance from Earth center.
// tangentSun = Sun direction projected onto the ray's closest point from center.
export function atmosphereScatter(impact2,tangentSun,observerSun,footprint,out) {
  out[0]=out[1]=out[2]=out[3]=0;
  if(impact2>=top*top||impact2<.66)return out;
  const far=Math.sqrt(top*top-impact2);
  const ground=Math.sqrt(Math.max(0,1-impact2));
  // Blend the far hemisphere only across the raster footprint at the surface limb.
  const seeFar=smooth(1-footprint,1+footprint,impact2);
  const end=ground*(1-seeFar)-far*seeFar;
  const step=(far-end)/steps;
  const nu=-observerSun, phaseR=.0597*(1+nu*nu);
  const phaseM=.017/Math.pow(Math.max(.20,1.42-1.28*nu),1.5);
  let r=0,g=0,b=0,viewR=0,viewM=0;
  for(let i=0;i<steps;i++){
    const t=far-(i+.5)*step;
    const radius=Math.sqrt(impact2+t*t), h=Math.max(0,radius-1);
    const dR=Math.exp(-h/rayHeight), dM=Math.exp(-h/hazeHeight);
    const mu=(tangentSun+t*observerSun)/radius;
    const horizon=Math.sqrt(Math.max(0,1-1/(radius*radius)));
    const sun=smooth(-.010,.020,mu+horizon);
    if(sun>0){
      const airAngle=.085+Math.max(0,mu);
      const solarR=dR*rayHeight/airAngle,solarM=dM*hazeHeight/airAngle;
      const columnR=viewR+.5*dR*step+solarR, columnM=viewM+.5*dM*step+solarM;
      const amount=step*sun*Math.exp(-columnM*mie*1.34);
      r+=amount*(dR*phaseR*ray[0]+dM*phaseM*mie)*Math.exp(-columnR*ray[0]);
      g+=amount*(dR*phaseR*ray[1]+dM*phaseM*mie)*Math.exp(-columnR*ray[1]);
      b+=amount*(dR*phaseR*ray[2]+dM*phaseM*mie)*Math.exp(-columnR*ray[2]);
    }
    viewR+=dR*step;viewM+=dM*step;
  }
  const peak=Math.max(r,g,b);
  if(peak<=1e-6)return out;
  out[0]=channel(r,peak);out[1]=channel(g,peak);out[2]=channel(b,peak);
  out[3]=(1-Math.exp(-9.5*peak))*smooth(.66,.96,impact2);
  return out;
}

export const earthAtmosphereGLSL=`
const float AIR_RADIUS=${top};
const float RAY_HEIGHT=${rayHeight};
const float HAZE_HEIGHT=${hazeHeight};
vec4 airScatter(float impact2, float tangentSun, float observerSun, float footprint) {
  if(impact2>=AIR_RADIUS*AIR_RADIUS || impact2<.66) return vec4(0.);
  float farSide=sqrt(AIR_RADIUS*AIR_RADIUS-impact2);
  float ground=sqrt(max(0.,1.-impact2));
  float seeFar=smoothstep(1.-footprint,1.+footprint,impact2);
  float stepSize=(farSide-mix(ground,-farSide,seeFar))/float(${steps});
  float nu=-observerSun, phaseR=.0597*(1.+nu*nu);
  float phaseM=.017/pow(max(.20,1.42-1.28*nu),1.5);
  const vec3 beta=vec3(34.,79.,166.);
  const float mie=10.5;
  vec3 color=vec3(0.);
  float viewR=0.,viewM=0.;
  for(int i=0;i<${steps};i++){
    float t=farSide-(float(i)+.5)*stepSize;
    float radius=sqrt(impact2+t*t), h=max(0.,radius-1.);
    float dR=exp(-h/RAY_HEIGHT),dM=exp(-h/HAZE_HEIGHT);
    float mu=(tangentSun+t*observerSun)/radius;
    float horizon=sqrt(max(0.,1.-1./(radius*radius)));
    float sun=smoothstep(-.010,.020,mu+horizon);
    float airAngle=.085+max(0.,mu);
    float columnR=viewR+.5*dR*stepSize+dR*RAY_HEIGHT/airAngle;
    float columnM=viewM+.5*dM*stepSize+dM*HAZE_HEIGHT/airAngle;
    color+=stepSize*sun*(dR*phaseR*beta+dM*phaseM*mie)*exp(-columnR*beta-columnM*mie*1.34);
    viewR+=dR*stepSize;viewM+=dM*stepSize;
  }
  float peak=max(color.r,max(color.g,color.b));
  if(peak<=.000001)return vec4(0.);
  return vec4(sqrt(max(vec3(0.),color/peak)),(1.-exp(-9.5*peak))*smoothstep(.66,.96,impact2));
}
`;
