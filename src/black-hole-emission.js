// Emissivity in disk coordinates. Both renderers sample this generated polar
// field; observer direction is always applied after the geodesic intersection.
export const AZIMUTH_SAMPLES = 512;
export const RADIUS_SAMPLES = 256;
export const INNER = 6;
export const OUTER = 22;
let field;
export function getEmission() {
  if (field) return field;
  field = new Uint8Array(AZIMUTH_SAMPLES * RADIUS_SAMPLES);
  for (let j = 0; j < RADIUS_SAMPLES; j++) {
    const r = INNER + (OUTER - INNER) * j / (RADIUS_SAMPLES - 1);
    const temperature = Math.pow(INNER / r, .9);
    for (let i = 0; i < AZIMUTH_SAMPLES; i++) {
      const a = i * 2 * Math.PI / AZIMUTH_SAMPLES;
      const flow = a + 1.7 * Math.log(r);
      const eddy = .85 * Math.sin(2 * flow + .36 * r) + .35 * Math.sin(5 * flow - .1 * r);
      const bands = .14 * Math.sin(4.9 * r + eddy + .7 * Math.sin(3 * a))
        + .085 * Math.sin(12.3 * r - 3 * flow + eddy * 2.1)
        + .04 * Math.sin(22.7 * r + 7 * flow + 1.7 * eddy);
      const clumps = .15 * Math.sin(3 * flow + .4 * r) + .1 * Math.cos(a + .69 * r);
      field[j * AZIMUTH_SAMPLES + i] = Math.round(245 * Math.min(1, temperature * (.88 + clumps + bands)));
    }
  }
  return field;
}
