import nodes from './stellar-nodes.json' with { type: 'json' };

// Each span gets its own share of the scrubber. The independent coordinate
// inside it is the fractional tabulated model index, not a uniform clock.
export const stageStops = Object.freeze([0, 0.15, 0.25, 0.4, 0.52, 0.66, 0.77, 0.89, 1]);
export const coolingDataEnd = 0.98;
export const trackSources = Object.freeze({
  mist: {
    label: 'MIST v1.2 · 1 M☉、太阳金属丰度、无自转',
    url: 'https://mist.science/model_grids.html',
  },
  mistPaper: {
    label: 'Choi 等（2016）· MIST 演化模型',
    url: 'https://doi.org/10.3847/0004-637X/823/2/102',
  },
  bedard: {
    label: 'Bédard 等（2020）· 0.55 M☉ 厚氢层冷却序列',
    url: 'https://www.astro.umontreal.ca/~bergeron/CoolingModels/',
  },
  coolingTable: { label: '蒙特利尔白矮星数表', url: nodes.metadata.coolingSource },
  theory: {
    label: 'NASA · 黑矮星理论终态',
    url: 'https://science.nasa.gov/missions/hubble/astronomers-announce-first-clear-evidence-of-a-brown-dwarf/',
  },
});
export const trackMethod =
  '滑块按阶段和数表节点重分配刻度，节点间线性插值；原表中的对数变量在对数空间插值。演化段使用 MIST 的 1 M☉、太阳金属丰度、无自转模型，今日标记取星龄 45.7 亿年。它是类太阳模型，今日日面实测约 5,772 K。演化轨迹末端遗骸约 0.540 M☉，在相同表面有效温度接上独立的 0.55 M☉ 白矮星冷却表；两个模型的半径、质量、中心条件可以在交界处有小幅跳变。白矮星时钟从冷却起点计起。表面温度低于约 1,469 K 的区域只作定性展示。';

const SOLAR_RADIUS_CM = 6.957e10;
const SOLAR_LUMINOSITY_ERG_S = 3.828e33;
const mist = nodes.mist;
const wd = nodes.cooling;
const sampleFlags = Object.freeze({
  mist: 'MIST 恒星演化轨迹插值',
  bedard: '独立白矮星冷却轨迹插值',
  theory: '超出数表 · 定性推演',
});

function blend(a, b, t) {
  return a + (b - a) * t;
}

// Accept a fractional table index to avoid interpolating a multi-million-year
// leap with the same clock resolution as a hundred-year envelope transition.
function rowAt(table, position) {
  const k = Math.min(table.length - 1, Math.max(0, position));
  const left = Math.floor(k);
  const right = Math.min(left + 1, table.length - 1);
  const fraction = k - left;
  return table[left].map((value, col) => blend(value, table[right][col], fraction));
}

function fractionalCrossing(table, column, value, descending = false) {
  const right = table.findIndex((row) =>
    descending ? row[column] <= value : row[column] >= value,
  );
  if (right < 0) throw new Error('Stellar model threshold outside source table');
  if (right === 0) return 0;
  const a = table[right - 1][column],
    b = table[right][column];
  return right - 1 + (value - a) / (b - a);
}

// TAMS, RGB tip / onset of He ignition, terminal central He burning, and
// post-AGB are EEP landmarks from the 1 M_sun file. MIST combines subgiant
// and RGB into one phase; R >= 4 R_sun is a documented display subdivision.
const eepIndex = (number) => number - nodes.metadata.firstEEP;
const rgbStart = mist.findIndex((r, k) => k >= eepIndex(454) && r[3] >= Math.log10(4));
const mistKnots = [
  fractionalCrossing(mist, 0, 4.57e9),
  eepIndex(454),
  rgbStart,
  eepIndex(605),
  eepIndex(707),
  eepIndex(1409),
  eepIndex(1710),
];
const coolingStart = fractionalCrossing(wd, 1, 10 ** mist.at(-1)[2], true);
const coolDwarf = fractionalCrossing(wd, 1, 6000, true);
const coolingKnots = [coolingStart, coolDwarf, wd.length - 1];
const yearFormatter = new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 7 });
function formatAge(years, prefix) {
  return years >= 1e8
    ? prefix + yearFormatter.format(years / 1e8) + ' 亿年'
    : prefix + yearFormatter.format(years / 1e4) + ' 万年';
}

export function mistFromRow(row,modelIndex) {
  const [age, massSolar, logT, logR, logL, logTc, logRho, h, he, c, o, logG] = row;
  return {
    branch: 'mist',
    sourceUrl: trackSources.mist.url,
    provenance: trackSources.mist.label,
    quality: sampleFlags.mist,
    modelIndex,
    dataAvailable: true,
    ageYears: age,
    coolingAgeYears: null,
    ageLabel: formatAge(age, '模型星龄约 '),
    tempK: 10 ** logT,
    radiusSolar: 10 ** logR,
    luminositySolar: 10 ** logL,
    massSolar,
    coreTempK: 10 ** logTc,
    coreDensity: 10 ** logRho,
    corePressurePa: null,
    coreMassFractions: { h, he, c, o },
    surfaceGravity: 10 ** logG / 100,
    crystallizedFraction: null,
    modelNote:
      modelIndex < 454
        ? '今日刻度采用同龄的 1 M☉ 模型，今日日面有效温度的参考值为 5,772 K。数表给出中心温度、密度与主要同位素质量分数；中心压强未列出。'
        : 'MIST 给出中心温度、密度和主要同位素质量分数。源数表未提供中心压强。亚巨星与红巨星的显示分界取半径 4 R☉。',
  };
}

function coolingState(index) {
  const [age, tempK, radiusCm, luminosity, logTc, logPc, logRho, crystal, logG] = rowAt(wd, index);
  return {
    branch: 'bedard',
    sourceUrl: trackSources.coolingTable.url,
    provenance: trackSources.bedard.label,
    quality: sampleFlags.bedard,
    modelIndex: index + 1,
    dataAvailable: true,
    coolingAgeYears: age,
    ageYears: null,
    ageLabel: formatAge(age, '模型冷却约 '),
    tempK,
    radiusSolar: radiusCm / SOLAR_RADIUS_CM,
    luminositySolar: luminosity / SOLAR_LUMINOSITY_ERG_S,
    massSolar: 0.55,
    coreTempK: 10 ** logTc,
    coreDensity: 10 ** logRho,
    corePressurePa: 10 ** logPc * 0.1,
    surfaceGravity: 10 ** logG / 100,
    coreMassFractions: { h: 0, he: 0, c: 0.5, o: 0.5 },
    crystallizedFraction: crystal,
    modelNote:
      '冷却年龄从该白矮星模型的起点计起。核心等质量碳氧是模型输入；结晶分数按整颗白矮星质量计算。低于 6,000 K 后归入冷白矮星展示段。',
  };
}

function qualitativeState(final) {
  return {
    branch: 'theory',
    dataAvailable: false,
    quality: sampleFlags.theory,
    provenance: trackSources.theory.label,
    sourceUrl: trackSources.theory.url,
    ageLabel: final ? '理论终态 · 形成时间未知' : '数表终点以后 · 时间未定',
    modelIndex: null,
    ageYears: null,
    coolingAgeYears: null,
    tempK: null,
    radiusSolar: null,
    massSolar: null,
    luminositySolar: null,
    coreTempK: null,
    coreDensity: null,
    corePressurePa: null,
    surfaceGravity: null,
    coreMassFractions: null,
    crystallizedFraction: null,
    modelNote:
      '选用的冷却序列截止于约 155 亿年、1,469 K。此后的冷却与黑矮星外观仅为定性示意；形成黑矮星的温度、半径和时间没有可直接采用的观测值。',
  };
}

/** Sample an arbitrary scrubber position. Densities are g/cm³, temperatures K,
 * pressures Pa, surface gravity m/s². ageYears and coolingAgeYears use different
 * clock origins. A null field denotes an unmodeled or unreported quantity. */
export function sampleEvolution(input) {
  const n = Number(input);
  const progress = Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
  let stageIndex = 0;
  while (stageIndex + 1 < stageStops.length && progress >= stageStops[stageIndex + 1]) stageIndex++;
  const start = stageStops[stageIndex];
  const fraction = stageIndex === 8 ? 1 : (progress - start) / (stageStops[stageIndex + 1] - start);
  let state;
  if (stageIndex < 6) {
    const index=blend(mistKnots[stageIndex], mistKnots[stageIndex + 1], fraction);
    state = mistFromRow(rowAt(mist,index),index+nodes.metadata.firstEEP);
  } else if (progress <= coolingDataEnd) {
    const segment = stageIndex - 6;
    const end = segment === 0 ? stageStops[7] : coolingDataEnd;
    const t = (progress - start) / (end - start);
    state = coolingState(blend(coolingKnots[segment], coolingKnots[segment + 1], t));
  } else {
    state = qualitativeState(stageIndex === 8);
  }
  return { stageIndex, progress, fraction, ...state };
}
