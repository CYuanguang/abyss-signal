import { Matrix4, MathUtils, Quaternion, Vector3 } from './vendor/three.module.min.js';

export const AU = 149597870.7;
export const TAU = Math.PI * 2;
export const ids = ['sun','mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'];
export const names = ['太阳','水星','金星','地球','火星','木星','土星','天王星','海王星'];
export const hues = ['#ffb347','#b4aaa0','#ecc990','#6da7d9','#c77c5e','#d9bfa0','#dbcbab','#86c9d1','#6999df'];
export const visualRadii = [.75,.145,.195,.245,.192,.55,.406,.282,.278];
const displayAxes = [0,1.72,2.9,4.14,5.59,7.47,9.48,11.56,13.8];
const semiMajor = [0,.3871,.7233,1,1.5237,5.2029,9.537,19.189,30.07];
const massRatio = [0,1.66e-7,2.45e-6,3.00e-6,3.23e-7,9.55e-4,2.86e-4,4.37e-5,5.15e-5];
const solarGM = 132712440041.279419;
export const mapDistance = (i,physical) => physical ? 13.8/30.07 : displayAxes[i]/semiMajor[i];
export const toWorld = ([x,y,z]) => new Vector3(x,z,-y);
export const clamp = MathUtils.clamp;
const deg = Math.PI / 180;

// JPL NAIF generic PCK 00011, IAU pole and linear prime-meridian terms.
// https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc
// The simplified spin is for orienting the atlas, not a navigation frame.
const rotation = [
  [286.13,63.87,84.176,14.1844],[281.0103,61.4155,329.5988,6.1385108],
  [272.76,67.16,160.20,-1.4813688],[0,90,190.147,360.9856235],
  [317.269202,54.432516,176.049863,350.891982443297],[268.056595,64.495303,284.95,870.536],
  [40.589,83.537,38.90,810.7939024],[257.311,-15.175,203.81,-501.1600928],
  [299.36,43.46,249.978,541.1397757]
];
const ob = 23.43929111*deg;
function equatorial(x,y,z) {
  return toWorld([x,Math.cos(ob)*y+Math.sin(ob)*z,-Math.sin(ob)*y+Math.cos(ob)*z]);
}
export function bodyFrame(i,ms) {
  const [alpha,delta,w0,rate] = rotation[i];
  const a=alpha*deg, d=delta*deg;
  const north=equatorial(Math.cos(a)*Math.cos(d),Math.sin(a)*Math.cos(d),Math.sin(d));
  const node=equatorial(-Math.sin(a),Math.cos(a),0);
  const w = (w0 + rate*((ms-946728000000)/86400000)) % 360;
  const prime=node.applyAxisAngle(north,w*deg);
  const west=new Vector3().crossVectors(prime,north);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(prime,north,west));
}

// Each line is the instantaneous two-body conic inferred from the actual
// heliocentric geometric state. The plotted body itself always uses the ephemeris.
export function orbitPoints(i,position,velocity,scale) {
  if (!position) return [];
  const r=toWorld(position).multiplyScalar(AU);
  const samples=200, points=[];
  if (!velocity) {
    for (let j=0;j<=samples;j++) {
      const a=TAU*j/samples;
      points.push(new Vector3(Math.cos(a),0,-Math.sin(a)).multiplyScalar(r.length()/AU*scale));
    }
    return points;
  }
  const v=toWorld(velocity);
  const normal=new Vector3().crossVectors(r,v);
  const mu=solarGM*(1+massRatio[i]);
  const semilatus=normal.lengthSq()/mu;
  const rhat=r.clone().normalize();
  const eccentricity=new Vector3().crossVectors(v,normal).multiplyScalar(1/mu).sub(rhat);
  const side=new Vector3().crossVectors(normal.normalize(),rhat);
  const dir=new Vector3();
  for (let j=0;j<=samples;j++) {
    const angle=TAU*j/samples;
    dir.copy(rhat).multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));
    const radius=semilatus/(1+dir.dot(eccentricity));
    points.push(dir.clone().multiplyScalar(radius/AU*scale));
  }
  return points;
}

function randomSeed(n) {
  return () => {
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return n/4294967296;
  };
}

// Synthetic star background. It is intentionally uncorrelated with an epoch's sky.
export function drawSky(canvas,w,h,dpr) {
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#060b12'; ctx.fillRect(0,0,w,h);
  let rand=randomSeed(17534);
  const cloud=(x,y,r,color)=>{
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,color); grad.addColorStop(1,'rgba(14,32,50,0)');
    ctx.fillStyle=grad; ctx.fillRect(x-r,y-r,2*r,2*r);
  };
  for(let j=0;j<65;j++){
    const t=rand(), x=t*w+(rand()-.5)*w*.42, y=h*(.84-.75*t)+(rand()-.5)*h*.48;
    cloud(x,y,(.05+.22*rand())*Math.max(w,h),'rgba(31,49,73,'+(.012+.029*rand())+')');
  }
  const count=Math.round(w*h/390);
  for(let j=0;j<count;j++) {
    const x=rand()*w,y=rand()*h, bright=Math.pow(rand(),5);
    const radius=.24+bright*.63, alpha=.17+bright*.60;
    const tint=rand(), color=tint>.91?'220,201,170':tint<.25?'143,180,216':'188,202,213';
    ctx.fillStyle='rgba('+color+','+alpha+')'; ctx.beginPath(); ctx.arc(x,y,radius,0,TAU); ctx.fill();
    if(bright>.965) {
      cloud(x,y,4.6,'rgba(125,160,194,.12)');
      ctx.strokeStyle='rgba('+color+',.18)'; ctx.lineWidth=.6; ctx.beginPath();
      ctx.moveTo(x-2.5,y);ctx.lineTo(x+2.5,y);ctx.moveTo(x,y-2.5);ctx.lineTo(x,y+2.5);ctx.stroke();
    }
  }
}
