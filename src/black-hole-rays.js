// Geometric units: r_g = GM/c² = 1. Observer at infinity; angle is the sweep
// in the orbital plane of a past-directed ray. The conserved null orbit is:
//   (du/dψ)² = 1/b² - u² + 2u³, where u = 1/r and b = L/E.
// See J. P. Luminet (1979), 1979A&A....75..228L, §2, and Gralla et al.
// (2019), doi:10.1103/PhysRevD.100.024018, the Schwarzschild model.
export const CRITICAL_B = 3 * Math.sqrt(3);
export const MAX_B = 124;
export const MAX_ANGLE = 3 * Math.PI;
// The public normalised impact coordinate still uses a uniform [0, B_SAMPLES−1] scale.
// Internally each band gets its own lattice. Extra edge columns preserve cubic
// interpolation across band boundaries without blending slopes on unequal lattices.
export const B_SAMPLES = 2049;
export const ANGLE_SAMPLES = 1537;
const H = MAX_ANGLE / (ANGLE_SAMPLES - 1);
const INV_H = 1 / H;
const HALF = H * .5;
const SIXTH = H / 6;
const TO_B = MAX_B / (B_SAMPLES - 1);
const SMALL = .125;
const bands = [
  [SMALL, 1, 128],
  [1, 4.7, 384],
  [4.7, CRITICAL_B - .045, 256],
  [CRITICAL_B - .045, CRITICAL_B - .002, 160],
  [CRITICAL_B - .002, CRITICAL_B + .002, 256],
  [CRITICAL_B + .002, CRITICAL_B + .045, 240],
  [CRITICAL_B + .045, 5.7, 640],
  [5.7, 10, 384],
  [10, 26, 384],
  [26, 45, 450],
  [45, 85, 240],
  [85, MAX_B, 180],
];
let columns = 0;
for (const band of bands) {
  const [lo, hi, count] = band;
  band.push(columns, (hi - lo) / count, count / (hi - lo));
  columns += count + 3;
}
// Read-only coefficients for the GPU lookup. The CPU sampler uses the
// very same bands, including one halo sample on either side.
export const rayBands=bands.map(([lo,hi,,start,,invStep])=>({lo,hi,start,invStep}));
let cached;

export function getRayTable() {
  if (cached) return cached;
  const data = new Float32Array(columns * ANGLE_SAMPLES);
  const accel = u => u * (3 * u - 1);
  for (const [lo, , count, start, db] of bands) {
    for (let i = -1; i <= count + 1; i++) {
      const b = lo + i * db, col = start + i + 1;
      let u = 0, v = 1 / b;
      for (let j = 1, index = col + columns; j < ANGLE_SAMPLES; j++, index += columns) {
        if (u === .5 || (v === 0 && u === 0)) {
          data[index] = u;
          continue;
        }
        // RK4 for u'' = 3u²-u. Unlike inward-only quadrature this form passes
        // continuously through periapsis without a square-root sign switch.
        const a1 = accel(u), v2 = v + HALF * a1;
        const a2 = accel(u + HALF * v), v3 = v + HALF * a2;
        const a3 = accel(u + HALF * v2), v4 = v + H * a3;
        const a4 = accel(u + H * v3);
        u += SIXTH * (v + 2 * v2 + 2 * v3 + v4);
        v += SIXTH * (a1 + 2 * a2 + 2 * a3 + a4);
        if (u >= .5) { u = .5; v = 0; } // Captured: stop at r=2M.
        else if (u <= 0) { u = 0; v = 0; } // Escaped: stop at infinity.
        data[index] = u;
      }
    }
  }
  cached = data;
  return data;
}

function cubic(p, q, left, right, t) {
  // Cubic on a uniform local lattice; the halo columns belong to the same lattice.
  return p + t * (.5 * (q - left) + t * (left - 2.5 * p + 2 * q - .5 * right + t * (.5 * (right - left) + 1.5 * (p - q))));
}

function cubicB(table, i, t) {
  return cubic(table[i], table[i + 1], table[i - 1], table[i + 2], t);
}

export function sampleInverseRadius(table, impactCoordinate, angle){
  if (!(angle > 0)) return 0;
  const b = Math.max(0, Math.min(MAX_B, impactCoordinate * TO_B));
  if (b < SMALL) {
    if (!b) return .5;
    // Near-radial rays cross the entire table radius range in a tiny sweep.
    // Expand in b² at fixed s=ψ/b to resolve it independently of the angular grid.
    const s = angle / b;
    if (s > .51) return .5;
    const s2 = s * s, b2 = b * b;
    return Math.min(.5, s + b2 * s * s2 * (.25 * s - 1 / 6 + b2 * s2 * (1 / 120 - s / 24 + s2 / 28)));
  }
  const band = b < 4.7 ? bands[b < 1 ? 0 : 1] : b < CRITICAL_B + .045
    ? bands[b < CRITICAL_B - .045 ? 2 : b < CRITICAL_B - .002 ? 3 : b < CRITICAL_B + .002 ? 4 : 5]
    : bands[b < 5.7 ? 6 : b < 10 ? 7 : b < 26 ? 8 : b < 45 ? 9 : b < 85 ? 10 : 11];
  const pos = (b - band[0]) * band[5];
  const cell = Math.min(band[2] - 1, Math.floor(pos));
  const x = pos - cell;
  const yPos = Math.min(MAX_ANGLE, angle) * INV_H;
  const y = Math.min(ANGLE_SAMPLES - 2, Math.floor(yPos));
  const base = y * columns + band[3] + cell + 1;
  const u = cubicB(table, base, x);
  const v = cubicB(table, base + columns, x);
  const previous = y === 0 ? -v : cubicB(table, base - columns, x);
  const next = y === ANGLE_SAMPLES - 2 ? 2*v-u : cubicB(table, base + 2*columns, x);
  return Math.max(0, Math.min(.5, cubic(u, v, previous, next, yPos-y)));
}
