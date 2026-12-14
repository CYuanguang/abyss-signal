import { cie1931 } from '../data/cie1931-5nm.js';

export const INNER=6, OUTER=120, AZIMUTH_SAMPLES=1024, RADIUS_SAMPLES=640;
export const QUASAR_Z=2.219;
const G=6.67430e-11, C=299792458, SOLAR_MASS=1.98847e30, SIGMA=5.670374419e-8;
const H=6.62607015e-34, K=1.380649e-23, TAU=2*Math.PI;
// Bolometric estimate = 7 × measured rest-frame λLλ(510 nm), Shemmer+04.
// The quoted mass and the luminosity are independent estimates; eta assumes zero spin.
export const BOLOMETRIC_W=7*10**47.31*1e-7;
export const ETA=1-Math.sqrt(8/9);
const RG=G*40.7e9*SOLAR_MASS/(C*C);
const fluxScale=BOLOMETRIC_W/(ETA*4*Math.PI*RG*RG);
const root3=Math.sqrt(3);
const integralPrimitive=x=>x-.5*root3*Math.log((x-root3)/(x+root3));
const innerPrimitive=integralPrimitive(Math.sqrt(INNER));

export function diskFlux(r) {
  if (!(r>INNER)) return 0;
  // Page–Thorne zero-torque Schwarzschild disk: integrate (E−ΩL) L' from the ISCO.
  const integral=integralPrimitive(Math.sqrt(r))-innerPrimitive;
  return Math.max(0,fluxScale*1.5*integral/(r**3.5*(1-3/r)));
}
export const diskTemperature=r=>(diskFlux(r)/SIGMA)**.25;

// Radiance per wavelength; integrates to CIE XYZ with Y in cd/m².
export function planckXYZ(temperature) {
  if (!(temperature>0)) return [0,0,0];
  let X=0,Y=0,Z=0;
  for(let j=0;j<cie1931.length;j+=4) {
    const wavelength=cie1931[j]*1e-9;
    const weight=j===0||j===cie1931.length-4?.5:1;
    const spectral=2*H*C*C/(wavelength**5*Math.expm1(H*C/(wavelength*K*temperature)));
    const factor=spectral*5e-9*683*weight;
    X+=factor*cie1931[j+1];Y+=factor*cie1931[j+2];Z+=factor*cie1931[j+3];
  }
  return [X,Y,Z];
}

export const TEMP_MIN=1000,TEMP_MAX=110000,TEMP_STEPS=1024;
export const TEMP_COEFF=(TEMP_STEPS-1)/Math.log(TEMP_MAX/TEMP_MIN);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let spectrum, field, base;
export function spectralTable() {
  if(spectrum)return spectrum;
  spectrum=new Float32Array(TEMP_STEPS*4);
  for(let i=0;i<TEMP_STEPS;i++) {
    const [x,y,z]=planckXYZ(TEMP_MIN*Math.exp(i/TEMP_COEFF)), p=i*4;
    spectrum[p]=Math.max(0,3.2406*x-1.5372*y-.4986*z)/y;
    spectrum[p+1]=Math.max(0,-.9689*x+1.8758*y+.0415*z)/y;
    spectrum[p+2]=Math.max(0,.0557*x-.204*y+1.057*z)/y;
    spectrum[p+3]=y;
  }
  return spectrum;
}
export function temperatureIndex(t) {
  return clamp(Math.round(Math.log(t/TEMP_MIN)*TEMP_COEFF),0,TEMP_STEPS-1);
}
// Liouville invariance: g³ Bν(ν/g,T) = Bν(ν,gT); never apply an extra g⁴.
export function rayShift(invR,right,cosPitch,earth=false,ignoreLocal=false) {
  const local=ignoreLocal?1:Math.sqrt(1-3*invR)/(1+right*cosPitch*invR*Math.sqrt(invR));
  return earth?local/(1+QUASAR_Z):local;
}
// In Schwarzschild coordinates Q/E² = b² − (Lz/E)². The vertical
// photon momentum at the equator is √Q/r in the co-orbiting frame.
export function emissionCosine(invR, impactSquared, axialImpact, localShift) {
  return clamp(localShift*invR*Math.sqrt(Math.max(0,impactSquared-axialImpact**2)),0,1);
}

// Grey electron-scattering atmosphere, normalized so 2∫ μA(μ)dμ = 1.
export const limbDarkening = mu => .5 + .75*mu;

export function displayLuma(y,ev) {
  const x=y*2**ev/1e11;
  return x/(1+x);
}
export function getEmission() {
  if(field)return {field,base};
  field=new Float32Array(AZIMUTH_SAMPLES*RADIUS_SAMPLES);
  base=new Float32Array(RADIUS_SAMPLES);
  // Low-contrast, advected temperature perturbations are illustrative, not data or MHD.
  // Renormalize the azimuthal T⁴ mean so each annulus keeps its predicted flux.
  for(let j=0;j<RADIUS_SAMPLES;j++) {
    const fraction=j/(RADIUS_SAMPLES-1);
    const r=INNER+(OUTER-INNER)*fraction*fraction;
    base[j]=diskTemperature(r);
    let norm=0;
    const log=Math.log(r), offset=j*AZIMUTH_SAMPLES;
    for(let i=0;i<AZIMUTH_SAMPLES;i++) {
      const a=i*TAU/AZIMUTH_SAMPLES, shear=a+3.7*log;
      const v=1+.014*Math.sin(3*shear+.21*r+.73*Math.sin(2*a+1.8*log))
        +.012*Math.cos(5*shear-.31*r+.74*Math.sin(7*a-.23*r))
        +.007*Math.sin(11*shear+.97*r)+.005*Math.cos(17*shear-.61*r)
        +.0038*Math.cos(27*shear+1.3*r)+.0025*Math.sin(43*shear-2.05*r);
      // Sheared substructure is illustrative. Preserve the mean bolometric
      // flux of every ring, including when higher frequencies are enabled.
      const knot=2.4*Math.sin(3*a+11*log)+1.7*Math.cos(5*a-1.1*r);
      const temp=v+.032*Math.cos(8*a+24*log+knot)+.021*Math.sin(21*a-4.4*r+knot)
        +.014*Math.sin(41*a+6*r+2*knot)+.009*Math.cos(56*a-.3*r+3*knot);
      field[offset+i]=temp;
      norm+=temp**4;
    }
    const renormalize=(AZIMUTH_SAMPLES/norm)**.25;
    for(let i=0;i<AZIMUTH_SAMPLES;i++)field[offset+i]*=renormalize;
  }
  return {field,base};
}
