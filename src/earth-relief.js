// Global ETOPO elevation in metres. Row zero is north and cells are pixel-centred.
const sizes = {base:[1800,900], medium:[3600,1800], detail:[7200,3600]};
const pending = new Map();

async function decode(level) {
  const response = await fetch(new URL('../data/earth-relief/' + level + '.bin', import.meta.url));
  if (!response.ok) throw new Error('ETOPO ' + level + ': HTTP ' + response.status);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.byteLength < 12) throw new Error('Truncated ETOPO ' + level + ' grid');
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = header.getUint32(4, true), height = header.getUint32(8, true);
  const count = width * height;
  if (header.getUint32(0) !== 0x45524831 || width !== sizes[level][0] ||
      height !== sizes[level][1] || bytes.byteLength !== 12 + 2 * count)
    throw new Error('Invalid ETOPO ' + level + ' grid');

  const packed = new Uint8Array(2 * count);
  const highOffset = 12 + count;
  let checkpoint = performance.now();
  for (let r = 0, i = 0; r < height; r++) {
    let elevation = 16384;
    for (let c = 0; c < width; c++, i++) {
      elevation = (elevation + bytes[12 + i] + (bytes[highOffset + i] << 8)) & 65535;
      packed[i * 2] = elevation >>> 8;
      packed[i * 2 + 1] = elevation & 255;
    }
    if ((r & 31) === 31 && performance.now() - checkpoint > 8) {
      // Yield periodically so dragging the model stays responsive during HD loading.
      await new Promise(resolve => setTimeout(resolve, 0));
      checkpoint = performance.now();
    }
  }
  return {width,height,packed};
}

export function loadEarthRelief(level='base') {
  if (!Object.hasOwn(sizes, level)) return Promise.reject(new RangeError('Unknown relief level'));
  if (!pending.has(level)) {
    pending.set(level, decode(level).catch(error => {
      pending.delete(level);
      throw error;
    }));
  }
  return pending.get(level);
}

export function sampleEarthElevation(grid, longitudeDeg, latitudeDeg) {
  const {width,height,packed} = grid;
  const x = ((longitudeDeg + 180) / 360) * width - .5;
  const y = Math.min(height - 1, Math.max(0, ((90 - latitudeDeg) / 180) * height - .5));
  const left = Math.floor(x), top = Math.floor(y), dy = y - top, dx = x - left;
  const x0 = ((left % width) + width) % width, x1 = (x0 + 1) % width;
  const y1 = Math.min(height - 1, top + 1);
  const a = 2 * (top * width + x0), b = 2 * (top * width + x1);
  const c = 2 * (y1  * width + x0), d = 2 * (y1  * width + x1);
  const v0 = packed[a] * 256 + packed[a + 1], v1 = packed[b] * 256 + packed[b + 1];
  const v2 = packed[c] * 256 + packed[c + 1], v3 = packed[d] * 256 + packed[d + 1];
  return ((1 - dx) * v0 + dx * v1) * (1 - dy) + ((1 - dx) * v2 + dx * v3) * dy - 16384;
}
