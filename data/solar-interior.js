import { bs05Rows } from './bs05-profile.js';

export const profileSource = 'https://www.sns.ias.edu/~jnb/SNdata/Export/BS2005/bs05op.dat';
export const interiorBounds = [bs05Rows[0][1], bs05Rows.at(-1)[1]];
export const solarRadiusM = 695700000;

// Linear interpolation uses the authors' radius coordinate and actual tabulated
// values. No extrapolation from the last tabulated shell into the photosphere.
export function radialProfile(r) {
  if (!Number.isFinite(r) || r < interiorBounds[0] || r > interiorBounds[1]) return null;
  let lo = 0,
    hi = bs05Rows.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (bs05Rows[mid][1] > r) hi = mid;
    else lo = mid;
  }
  const a = bs05Rows[lo],
    b = bs05Rows[hi];
  const t = (r - a[1]) / (b[1] - a[1]);
  const value = (i) => a[i] + t * (b[i] - a[i]);
  return {
    radiusFraction: r,
    massFraction: value(0),
    temperature: value(2),
    density: value(3),
    pressurePa: value(4) * 0.1,
    luminosityFraction: value(5),
    hydrogen: value(6),
    helium4: value(7),
    helium3: value(8),
    carbon12: value(9),
    nitrogen14: value(10),
    oxygen16: value(11),
  };
}

export const structureLayers = [
  [
    ['氢聚变核心', 0.24, '#ffdd9c'],
    ['辐射区', 0.713, '#e88144'],
    ['对流包层', 1, '#b54c25'],
  ],
  [
    ['收缩的氦核', 0.13, '#f2e4c2'],
    ['氢燃烧壳', 0.17, '#f6a255'],
    ['膨胀包层', 1, '#bf6233'],
  ],
  [
    ['简并氦核', 0.07, '#dfd9c6'],
    ['氢燃烧壳', 0.12, '#fdb56b'],
    ['对流包层', 1, '#c75f35'],
  ],
  [
    ['氦燃烧核心', 0.17, '#ffe5b7'],
    ['氦富集区', 0.24, '#e08e51'],
    ['氢燃烧壳', 0.29, '#ffb16d'],
    ['外包层', 1, '#af5832'],
  ],
  [
    ['简并碳氧核', 0.09, '#c6dada'],
    ['氦燃烧壳', 0.16, '#ffbe73'],
    ['氢燃烧壳', 0.25, '#e68852'],
    ['稀薄包层', 1, '#b05231'],
  ],
  [
    ['碳氧核心', 0.86, '#a4cddd'],
    ['残余燃烧壳', 0.93, '#ffe9bd'],
    ['残留大气', 1, '#80b7d3'],
  ],
  [
    ['碳氧核心', 0.85, '#a0c9da'],
    ['氦幔', 0.965, '#e6ccaa'],
    ['薄氢层', 1, '#edddb8'],
  ],
  [
    ['碳氧内核', 0.86, '#a0c5d2'],
    ['氦幔', 0.965, '#d5baa1'],
    ['薄氢层', 1, '#bea382'],
  ],
  [
    ['冷却简并内核', 0.86, '#73808d'],
    ['轻元素外层', 1, '#8a929e'],
  ],
];
