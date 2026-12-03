// Geometric units: r_g = GM/c², observer at infinity. The transfer map stores
// u = 1/r for a photon of impact parameter b that has swept through angle psi.
export const CRITICAL_B = 3 * Math.sqrt(3);
export const MAX_B = 26;
export const MAX_ANGLE = 2 * Math.PI;
export const B_SAMPLES = 1025;
export const ANGLE_SAMPLES = 257;

let cached;
export function getRayTable() {
  if (cached) return cached;
  const data = new Float32Array(B_SAMPLES * ANGLE_SAMPLES);
  const step = MAX_ANGLE / (ANGLE_SAMPLES - 1);
  const half = step / 2;
  const accel = u => 3 * u * u - u;
  for (let i = 0; i < B_SAMPLES; i++) {
    const b = MAX_B * i / (B_SAMPLES - 1);
    let u = 0, slope = b > 0 ? 1 / b : 0, stopped = false;
    for (let j = 1; j < ANGLE_SAMPLES; j++) {
      if (!stopped && b > 0) {
        // RK4 integration of the Schwarzschild null orbit u'' + u = 3u².
        const a1 = accel(u), v2 = slope + half * a1;
        const a2 = accel(u + half * slope), v3 = slope + half * a2;
        const a3 = accel(u + half * v2), v4 = slope + step * a3;
        const a4 = accel(u + step * v3);
        u += step / 6 * (slope + 2 * v2 + 2 * v3 + v4);
        slope += step / 6 * (a1 + 2 * a2 + 2 * a3 + a4);
        if (u >= .5 || u <= 0) stopped = true;
      }
      if (b === 0 || u >= .5) u = .5; // Ray crossed the event horizon.
      if (u < 0) u = 0;                // Ray escaped to infinity.
      data[j * B_SAMPLES + i] = u;
    }
  }
  cached = data;
  return data;
}

export function sampleInverseRadius(table, impactCoordinate, angle) {
  const angularCoordinate = angle * (ANGLE_SAMPLES - 1) / MAX_ANGLE;
  const i = Math.min(B_SAMPLES - 2, Math.floor(impactCoordinate));
  const j = Math.min(ANGLE_SAMPLES - 2, Math.floor(angularCoordinate));
  const fx = impactCoordinate - i, fy = angularCoordinate - j;
  const k = j * B_SAMPLES + i;
  const a = table[k] + fx * (table[k + 1] - table[k]);
  const c = table[k + B_SAMPLES] + fx * (table[k + B_SAMPLES + 1] - table[k + B_SAMPLES]);
  return a + fy * (c - a);
}
