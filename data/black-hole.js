const auKm = 149597870.7;
const rgPerSolarMassKm = 1.47662504;
const referenceMass = 40.7e9;
const referenceRgKm = referenceMass * rgPerSolarMassKm;

export function radiusAU(billionSuns) {
  return 2 * rgPerSolarMassKm * billionSuns * 1e9 / auKm;
}

export const blackHole = {
  id: 'ton-618',
  name: 'TON 618',
  en: 'TON 618',
  type: '类星体中心黑洞',
  color: '#f5a36d',
  aliases: ['黑洞', '深空', '类星体', 'ton618', 'ton-618', 'quasar', 'black hole'],
  description: '这颗遥远类星体的光谱，透露了中央超大质量黑洞的质量。拖动视角，可以从盘面上方或侧面观察同一圈发光气体的直接像与引力透镜像。',
  facts: [
    { label: '中心质量估计', value: '407 / 660 亿', unit: '太阳质量' },
    { label: '无自旋视界半径', value: '约 800 / 1,300', unit: 'AU' },
    { label: '视界半径 ÷ 日海平均距离', value: '约 27 / 43', unit: '倍' },
    { label: '光谱红移', value: '2.219', unit: '（无量纲）' },
    { label: '模型发光盘半径', value: '6–22', unit: 'GM/c²' }
  ],
  observationNote: '广义相对论薄盘示意。按无自旋时空积分光路并计算前两次盘面交点，橙金色代表相对亮度。盘的朝向、发光纹理和运动速度供演示使用。标准光照显示均匀方向发射，网格标出盘面方位和半径。',
  scaleNote: '两组尺度依次对应 Ge 等（2019）和 Shemmer 等（2004）的光谱质量估计。无自旋视界半径为 2GM/c²，远处观察者的光子捕获临界线半径为 3√3 GM/c²。画面尺度采用第一组质量。质量估计随光谱标定而异，其他候选者的模型估值也有较大不确定性。',
  diameterKm: 4 * referenceRgKm,
  shadowDiameterKm: 6 * Math.sqrt(3) * referenceRgKm,
  sources: [
    { label: 'Ge 等（2019）· 类星体光谱与质量估计', url: 'https://arxiv.org/abs/1903.08830' },
    { label: 'Shemmer 等（2004）· 表 2，TON 618', url: 'https://arxiv.org/abs/astro-ph/0406559' },
    { label: 'Luminet（1979）· 无自旋黑洞薄盘成像', url: 'https://articles.adsabs.harvard.edu/pdf/1979A%26A....75..228L' },
    { label: 'Brockamp 等（2016）· 星系团中心黑洞模型', url: 'https://doi.org/10.1051/0004-6361/201526873' }
  ]
};
