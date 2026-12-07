/** Central plasma estimates use the four tracked major isotopes and full ionization.
 * Atomic masses are approximated by A u; minor components are omitted. */
const massUnitKg = 1.66053906892e-27;

export const materialSources = {
  codata: {
    label: 'NIST · CODATA 2022',
    url: 'https://physics.nist.gov/cuu/Constants/Table/allascii.txt',
  },
  radii: { label: 'IAEA · Angeli & Marinova', url: 'https://www-nds.iaea.org/radii/' },
  gaiaCrystal: { label: 'Gaia 白矮星结晶证据', url: 'https://www.nature.com/articles/s41586-018-0791-x' },
  coPhase: { label: '碳氧离子固液相模拟', url: 'https://doi.org/10.1103/PhysRevLett.104.231101' },
  crystallization: {
    label: '白矮星碳氧结晶模型',
    url: 'https://doi.org/10.1051/0004-6361/202452021',
  },
};

export const isotopes = {
  H1: {
    symbol: '¹H',
    name: '氢-1',
    key: 'h',
    z: 1,
    a: 1,
    rms: 0.84075,
    uncertainty: 0.00064,
    color: '#ffcb80',
    source: 'codata',
  },
  He4: {
    symbol: '⁴He',
    name: '氦-4',
    key: 'he',
    z: 2,
    a: 4,
    rms: 1.6785,
    uncertainty: 0.0021,
    color: '#f39682',
    source: 'codata',
  },
  C12: {
    symbol: '¹²C',
    name: '碳-12',
    key: 'c',
    z: 6,
    a: 12,
    rms: 2.4702,
    uncertainty: 0.0022,
    color: '#75d6bc',
    source: 'radii',
  },
  O16: {
    symbol: '¹⁶O',
    name: '氧-16',
    key: 'o',
    z: 8,
    a: 16,
    rms: 2.6991,
    uncertainty: 0.0052,
    color: '#aea6f2',
    source: 'radii',
  },
};

const keys = Object.keys(isotopes);
const positive = (number) => Number.isFinite(number) && number > 0;
const stageNucleus = ['He4', 'He4', 'He4', 'He4', 'C12', 'C12', 'C12', 'C12', 'C12'];

export function materialFacts({ logMeters = -13.8, stageIndex = 0, sample = {}, species } = {}) {
  const fractions = sample?.coreMassFractions;
  const density = positive(sample?.coreDensity) ? sample.coreDensity : null;
  // Absolute fractions retain the abundance of minor species outside this estimate.
  const abundance = keys.map((id) => {
    const x = fractions?.[isotopes[id].key];
    return Number.isFinite(x) && x >= 0 ? x : 0;
  });
  const supplied = fractions && abundance.some((x) => x > 0);
  let representative = stageNucleus[stageIndex] || 'He4';
  if (supplied) {
    const largest = Math.max(...abundance);
    representative = keys[abundance.indexOf(largest)];
  }
  const id = Object.hasOwn(isotopes, species) ? species : representative;
  const isotope = isotopes[id];
  const countsPerU = keys.map((k, i) => abundance[i] / isotopes[k].a);
  const ionWeight = countsPerU.reduce((a, b) => a + b, 0);
  const electronWeight = countsPerU.reduce((sum, n, i) => sum + n * isotopes[keys[i]].z, 0);
  const ionDensity = density && supplied ? ((density * 1000) / massUnitKg) * ionWeight : null;
  const electronDensity =
    density && supplied ? ((density * 1000) / massUnitKg) * electronWeight : null;
  const spacingM = ionDensity ? 1 / Math.cbrt(ionDensity) : null;
  const crystal = sample?.crystallizedFraction;
  const crystalline = sample?.branch === 'bedard' && Number.isFinite(crystal) && crystal > 0;
  const hypothetical = stageIndex >= 8 || sample?.branch === 'theory';
  const crystalUnknown = hypothetical && !Number.isFinite(crystal);
  const temp = positive(sample?.coreTempK) ? sample.coreTempK : null;
  const x = electronDensity ? (1.054571817e-34*Math.cbrt(3*Math.PI**2*electronDensity))/(9.1093837139e-31*299792458) : null;
  const fermiK = x===null ? null : (9.1093837139e-31*299792458**2/1.380649e-23)*(x*x/(Math.hypot(1,x)+1));
  const fermiRatio = fermiK && temp ? temp/fermiK : null;
  const thermalPeakM = temp ? 2.897771955e-3 / temp : null;
  const phase = hypothetical
    ? '极冷简并遗骸（理论）'
    : crystalline
      ? '中心晶化离子 · 简并电子'
      : stageIndex >= 4
        ? '碳氧离子流体 · 简并电子'
        : stageIndex === 2
          ? '致密氦等离子体'
          : '高温电离等离子体';
  const fov = 10 ** logMeters;
  const mode =
    logMeters < -11.7 && (!spacingM || fov < spacingM * 0.28)
      ? 'nuclear'
      : spacingM && fov / spacingM < 24
        ? 'ions'
        : 'bulk';
  const colourKey =
    mode === 'nuclear'
      ? '橙色质子 · 蓝色中子；虚线标出均方根电荷半径。'
      : '氢金色、氦珊瑚色、碳青色、氧紫色；蓝底代表自由电子背景。';
  const observation =
    mode === 'nuclear'
      ? '核子位置与配色为组成示意。虚线半径描述电荷分布的均方根尺度，核电荷分布向外逐渐减弱。'
      : mode === 'ions'
        ? '点为放大显示的离子位置示意。间距取四种主要核素的数密度估算，电子用连续背景表示。'
        : '透明立方体是取样边界，不是固体。右侧把其中的局部放大到离子间距，使用独立标尺。';
  return {
    species: id,
    speciesLabel: isotope.name,
    symbol: isotope.symbol,
    protons: isotope.z,
    neutrons: isotope.a - isotope.z,
    rmsRadiusFm: isotope.rms,
    uncertaintyFm: isotope.uncertainty,
    radiusSource: materialSources[isotope.source],
    density,
    spacingM,
    ionDensity,
    electronDensity,
    fermiRatio,
    thermalPeakM,
    phase,
    crystalline,
    crystalUnknown,
    hypothetical,
    ionWeights: countsPerU.map((n) => (ionWeight > 0 ? n / ionWeight : 0)),
    mode,
    observation,
    colourKey,
  };
}

export function metricLength(meters) {
  if (!positive(meters)) return '—';
  const units = [
    [1e3, 'km'],
    [1, 'm'],
    [1e-3, 'mm'],
    [1e-6, 'µm'],
    [1e-9, 'nm'],
    [1e-12, 'pm'],
    [1e-15, 'fm'],
  ];
  const [scale, suffix] = units.find(([value]) => meters >= value * (1 - 1e-8)) || units.at(-1);
  return Number((meters / scale).toPrecision(3)).toLocaleString('en-US') + ' ' + suffix;
}
