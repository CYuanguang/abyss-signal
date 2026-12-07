export const auMeters = 149597870700;
export const solarNominalMeters = 695700000;
export const minimumField = 1e-15;
export const fieldUnits = Object.freeze([
  ['AU', auMeters], ['R☉', solarNominalMeters], ['km', 1000], ['m', 1],
  ['cm', .01], ['mm', .001], ['μm', 1e-6], ['nm', 1e-9], ['pm', 1e-12], ['fm', 1e-15],
]);
const positive = n => Number.isFinite(n) && n > 0;
const precision = new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 6 });
export function fieldLength(m, digits=precision) {
  if (!positive(m)) return '—';
  const [unit, factor] = fieldUnits.filter(([u]) => u !== 'R☉').find(([,f])=> m >= f * (1-1e-12)) ?? fieldUnits.at(-1);
  return digits.format(m/factor)+' '+unit;
}
export function fieldInput(n,unit) {
  const factor = fieldUnits.find(([u])=>u===unit)?.[1];
  const m = n * factor;
  return positive(m) ? m : null;
}
export function fitFieldWidth(radius,w,h) {
  return 2.32 * radius * (positive(w) && positive(h) ? Math.max(1,w/h) : 1.55);
}
export function angularArcsec(radius,distance) {
  return positive(radius) && positive(distance) && radius < distance
    ? 2 * Math.asin(radius/distance) * (648000/Math.PI) : null;
}
export function scaledField(width,w,h) {
  if (![width,w,h].every(positive)) return null;
  return { width, height: width*h/w, metersPerCssPixel: width/w };
}
export function rulerLength(width,pixels,targetPixels) {
  const desired = width/pixels*targetPixels;
  if (!positive(desired)) return null;
  const decade = 10 ** Math.floor(Math.log10(desired));
  return decade * ([5,2,1].find(n=> n*decade <= desired*(1+1e-12)) ?? 1);
}
