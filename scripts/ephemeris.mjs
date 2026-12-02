/** Run with Node 22+ from any working directory. Only "fetch" uses the network. */
import {readFile, writeFile, mkdir, rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {limits, planetIds, positionAt, stateAt} from '../data/ephemeris.js';

const directory = new URL('../data/', import.meta.url);
const dataFile = new URL('ephemeris.json', directory);
const checkFile = new URL('ephemeris-checkpoints.bin', directory);
const reportFile = new URL('ephemeris-report.md', directory);
const api = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const docs = 'https://ssd-api.jpl.nasa.gov/doc/horizons.html';
const names = ['水星','金星','地球','火星','木星','土星','天王星','海王星'];
const stepSeconds = 21600;
const intervalCount = (limits.end - limits.start) / (1000 * stepSeconds);
const startJd = 2440587.5 + limits.start / 86400000;
const timestamp = ms => new Date(ms).toISOString().slice(0, 19).replace('T',' ');
const sha256 = data => createHash('sha256').update(data).digest('hex');
const expectedCheckBytes = planetIds.length * intervalCount * 3 * 8;
const assert = (ok, explanation) => { if (!ok) throw new Error(explanation); };

function requestUrl(target) {
  const url = new URL(api);
  url.search = new URLSearchParams({
    format: 'json', COMMAND: target, CENTER: '500@10', EPHEM_TYPE: 'VECTORS',
    REF_SYSTEM: 'ICRF', REF_PLANE: 'ECLIPTIC', VEC_CORR: 'NONE', OUT_UNITS: 'KM-S',
    TIME_TYPE: 'TDB', VEC_TABLE: '2', CSV_FORMAT: 'YES', OBJ_DATA: 'NO',
    START_TIME: '2026-01-01', STOP_TIME: '2028-01-01', STEP_SIZE: "'3 h'",
  }).toString();
  return url;
}

async function download(url) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {signal: AbortSignal.timeout(90000)});
      assert(response.ok, 'Horizons HTTP ' + response.status);
      const payload = await response.json();
      assert(!payload.error && payload.result, 'Horizons: ' + (payload.error ?? 'empty response'));
      return payload;
    } catch (error) {
      lastError = error;
      await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
  throw lastError;
}

function measure(eph, control) {
  assert(control.length === expectedCheckBytes, 'Invalid validation vector file length');
  const result = {};
  for (const [planetIndex, id] of planetIds.entries()) {
    const nodes = eph.states[id];
    assert(nodes.length === intervalCount + 1, 'Incomplete knot series: ' + id);
    let maxKm = -1, maxIndex = -1, sumSquares = 0;
    for (let i = 0; i < intervalCount; i++) {
      const instant = limits.start + (i + 0.5) * stepSeconds * 1000;
      const p = positionAt(eph, id, instant);
      const byte = (planetIndex * intervalCount + i) * 24;
      const error = Math.hypot(...p.map((value, a) => value - control.readDoubleLE(byte + 8 * a)));
      assert(Number.isFinite(error), 'Non-finite interpolation: ' + id + ' ' + i);
      sumSquares += error * error;
      if (error > maxKm) { maxKm = error; maxIndex = i; }
    }
    // Additional continuity and endpoint checks at every input knot.
    for (let i = 0; i < nodes.length; i++) {
      const state = stateAt(eph, id, limits.start + i * stepSeconds * 1000);
      const positionError = Math.hypot(...state.slice(0, 3).map((x, a) => x - nodes[i][a]));
      const velocityError = Math.hypot(...state.slice(3).map((x, a) => x - nodes[i][a+3]));
      assert(positionError <= 1e-5 && velocityError <= 1e-10, 'Knot mismatch: ' + id + ' ' + i);
    }
    result[id] = {
      count: intervalCount,
      maxKm,
      rmsKm: Math.sqrt(sumSquares / intervalCount),
      maxTdb: timestamp(limits.start + (maxIndex + 0.5) * stepSeconds * 1000),
    };
  }
  return result;
}

function report(eph) {
  const rows = planetIds.map((id, i) => {
    const r = eph.validation[id];
    return '| ' + [names[i], eph.sources[id].targetId, r.count, r.maxKm.toPrecision(5), r.rmsKm.toPrecision(4), r.maxTdb].join(' | ') + ' |';
  });
  return [
    '# 行星位置插值校验', '',
    '有效时段为 **2026-01-01 00:00 至 2028-01-01 00:00 TDB**。界面的日期按质心动力学时 TDB 解读。坐标以太阳中心为原点，在 J2000.0 黄道参考面上表达，以千米为单位。X 轴指向 J2000 春分方向，Z 轴指向黄道北极。速度单位为 km/s。太阳位于原点。', '',
    'NASA/JPL Horizons 的目标编号 199 至 899 对应各行星中心。请求采用几何状态向量，不加入光行时、光行差或观测者视差。每颗行星实际采用的星历解及完整查询链接保存在 ephemeris.json 的 sources 字段。', '',
    '每 6 小时保存一组位置和速度，使用连续三个节点定义的五次 Hermite 多项式插值。每段中心的 3 小时偏移位置均从 JPL 返回值独立留出，只用于校验。表中误差为网页使用的同一插值函数与留出位置的三维欧氏距离，统计涵盖所有区间。该最大值是离散检验结果，无法作为连续时段任意时刻的误差上界，也不包含 JPL 轨道解本身的不确定度。', '',
    '| 行星 | Horizons ID | 留出时刻数 | 最大误差 km | RMS km | 最大误差时刻 TDB |',
    '| --- | ---: | ---: | ---: | ---: | --- |', ...rows, '',
    '## 复核', '',
    '使用 Node.js 22 或更新版本，在项目根目录运行下列命令。第一条使用随附的独立校验向量离线复核；第二条从 JPL 顺序下载全部数据并生成新的校验记录。', '',
    '    node scripts/ephemeris.mjs check', '    node scripts/ephemeris.mjs fetch', '',
    '校验二进制文件依次存放水星至海王星分块，每个分块的检查点按时间递增，每行存储 X、Y、Z 三个小端 Float64 数值。SHA-256 与网格信息见 ephemeris.json。', '',
    '[JPL Horizons API 参数](https://ssd-api.jpl.nasa.gov/doc/horizons.html) · [系统手册](https://ssd.jpl.nasa.gov/horizons/manual.html)', '',
  ].join('\n');
}

async function rebuild() {
  const eph = {
    source: 'NASA/JPL Horizons', documentation: docs,
    startTdb: timestamp(limits.start), endTdb: timestamp(limits.end),
    frame: 'Ecliptic of J2000.0, ICRF', origin: 'Sun center (500@10)',
    units: ['km','km','km','km/s','km/s','km/s'], timeScale: 'TDB',
    stepSeconds, method: 'quintic Hermite on three consecutive position/velocity states',
    validationOffsetSeconds: stepSeconds/2, validationMethod: 'held-out 3 h midpoints; Euclidean XYZ error (km)',
    sources: {}, states: {}, validation: {},
  };
  const control = Buffer.alloc(expectedCheckBytes);
  // JPL requests are issued one at a time in accordance with their fair-use policy.
  for (const [planetIndex, id] of planetIds.entries()) {
    const targetId = String(100 * (planetIndex + 1) + 99);
    const url = requestUrl(targetId);
    const {result, signature} = await download(url);
    const target = result.match(/Target body name:\s+([^\r\n]+)/)?.[1];
    const center = result.match(/Center body name:\s+([^\r\n]+)/)?.[1];
    assert(target?.includes('(' + targetId + ')') && center?.includes('Sun (10)'), 'Wrong target/center: ' + id);
    for (const text of ['Ecliptic of J2000.0', 'KM-S', 'GEOMETRIC cartesian states', 'JDTDB']) {
      assert(result.includes(text), 'Unexpected coordinate metadata: ' + text);
    }
    const block = result.split('$$SOE')[1]?.split('$$EOE')[0]?.trim();
    assert(block, 'Missing ephemeris: ' + id);
    const lines = block.split(/\r?\n/);
    assert(lines.length === 2 * intervalCount + 1, 'Unexpected sample count: ' + id);
    const nodes = [];
    lines.forEach((line, index) => {
      const items = line.split(',').map(s => s.trim());
      const jd = Number(items[0]);
      assert(Math.abs(jd - (startJd + index * 0.125)) < 1e-8, 'Invalid time grid: ' + id);
      const state = items.slice(2, 8).map(Number);
      assert(state.length === 6 && state.every(Number.isFinite), 'Invalid state: ' + id);
      if (index % 2 === 0) {
        nodes.push(state);
      } else {
        const byte = (planetIndex * intervalCount + (index - 1) / 2) * 24;
        state.slice(0, 3).forEach((value, axis) => control.writeDoubleLE(value, byte + 8 * axis));
      }
    });
    eph.sources[id] = {targetId, target: target.trim(), center: center.trim(), apiVersion: signature.version, url: url.href, vectorBlockSha256: sha256(block)};
    eph.states[id] = nodes;
    console.log(id, nodes.length, 'states,', intervalCount, 'held-out positions');
  }
  eph.checkpointSha256 = sha256(control);
  eph.validation = measure(eph, control);
  await mkdir(directory, {recursive:true});
  for (const [file, content] of [[checkFile, control], [reportFile, report(eph)], [dataFile, JSON.stringify(eph)]]) {
    const scratch = new URL(file.href + '.new');
    await writeFile(scratch, content);
    await rename(scratch, file);
  }
}

if (process.argv[2] === 'fetch') {
  await rebuild();
} else if (!process.argv[2] || process.argv[2] === 'check') {
  const eph = JSON.parse(await readFile(dataFile, 'utf8'));
  const control = await readFile(checkFile);
  assert(sha256(control) === eph.checkpointSha256, 'Validation vector checksum mismatch');
  const measured = measure(eph, control);
  for (const id of planetIds) {
    const r = measured[id], stored = eph.validation[id];
    assert(r.count === stored.count && Math.abs(r.maxKm-stored.maxKm) < 1e-9 && Math.abs(r.rmsKm-stored.rmsKm) < 1e-9, 'Validation result changed: ' + id);
    console.log(id.padEnd(8), r.count, 'checks, max', (r.maxKm*1000).toPrecision(5), 'm');
  }
} else {
  throw new Error('Usage: node scripts/ephemeris.mjs [check|fetch]');
}
