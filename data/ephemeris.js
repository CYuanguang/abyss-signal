/** A millisecond value represents a TDB calendar reading throughout this module.
 * Date.UTC()/Date.parse(...Z) are used only for proleptic Gregorian arithmetic.
 */
export const limits = Object.freeze({
  start: Date.UTC(2026, 0, 1),
  end: Date.UTC(2028, 0, 1),
});
export const auKm = 149597870.7;
export const planetIds = Object.freeze([
  'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
]);
const dataUrl = new URL('./ephemeris.json', import.meta.url);
let loading;

export async function loadEphemeris() {
  if (!loading) {
    loading = fetch(dataUrl).then(async response => {
      if (!response.ok) throw new Error('无法载入星历数据：HTTP ' + response.status);
      return response.json();
    }).catch(error => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

/** Three consecutive position/velocity records define a degree-five Hermite
 * polynomial. Differentiating that same polynomial also returns velocities.
 * Shared boundary states exactly constrain the position and first derivative.
 */
function evaluate(eph, id, instant, withVelocity) {
  const ms = Number(instant);
  if (!Number.isFinite(ms) || ms < limits.start || ms > limits.end) {
    throw new RangeError('星历时间超出 2026-01-01 至 2028-01-01 TDB');
  }
  const size = withVelocity ? 6 : 3;
  const result = new Array(size).fill(0);
  if (id === 'sun') return result;
  const records = eph.states[id];
  if (!Array.isArray(records)) throw new RangeError('未知天体：' + id);
  const seconds = eph.stepSeconds;
  const sample = (ms - limits.start) / (seconds * 1000);
  const base = Math.max(0, Math.min(Math.floor(sample) - 1, records.length - 3));
  const x = sample - base;
  const bases = [(x-1)*(x-2)/2, x*(2-x), x*(x-1)/2];
  const slopeAtNode = [-1.5, 0, 1.5];
  const derivatives = [x-1.5, 2-2*x, x-0.5];
  // Subtract a local origin before evaluating. This avoids cancellation when
  // differentiating coordinates of an outer planet billions of km from the Sun.
  const origin = records[base];
  for (let i = 0; i < 3; i++) {
    const u = x - i;
    const lSquared = bases[i] ** 2;
    const a = 1 - 2 * slopeAtNode[i] * u;
    const positionWeight = a * lSquared;
    const velocityWeight = u * seconds * lSquared;
    const squareDerivative = 2 * bases[i] * derivatives[i];
    const positionSlope = (a * squareDerivative - 2 * slopeAtNode[i] * lSquared) / seconds;
    const velocitySlope = lSquared + u * squareDerivative;
    const row = records[base + i];
    for (let axis = 0; axis < 3; axis++) {
      const delta = row[axis] - origin[axis];
      result[axis] += positionWeight * delta + velocityWeight * row[axis + 3];
      if (withVelocity) result[axis + 3] += positionSlope * delta + velocitySlope * row[axis + 3];
    }
  }
  for (let axis = 0; axis < 3; axis++) result[axis] += origin[axis];
  return result;
}

export function positionAt(eph, id, instant) {
  return evaluate(eph, id, instant, false);
}

export function positionAu(eph, id, instant) {
  return positionAt(eph, id, instant).map(value => value / auKm);
}

export function stateAt(eph, id, instant) {
  return evaluate(eph, id, instant, true);
}
