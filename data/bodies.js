export const sources = {
  physical: 'https://ssd.jpl.nasa.gov/planets/phys_par.html',
  facts: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/',
  definitions: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/planetfact_notes.html',
  sun: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html',
  scope: 'https://www.solarsystemscope.com/textures/',
  mercury: 'https://commons.wikimedia.org/wiki/File:Mercury_-_complete_mono_basemap_2500mpp_equirectangular.png',
  earth: 'https://sos.noaa.gov/catalog/datasets/blue-marble/',
  jupiter: 'https://esahubble.org/images/heic1914b/',
  license: 'https://creativecommons.org/licenses/by/4.0/',
};

export const metrics = [
  { key:'diameterKm', label:'平均直径', unit:'km', note:'等体积球平均半径的两倍。', source:sources.physical },
  { key:'mass24', label:'质量', unit:'10²⁴ kg', note:'天体自身的质量。', source:sources.physical },
  { key:'density', label:'平均密度', unit:'g/cm³', note:'质量除以天体的总体积。', source:sources.physical },
  { key:'gravity', label:'赤道重力', unit:'m/s²', note:'采用 JPL 的赤道引力值，巨行星以参考椭球为准，未扣除自转离心效应。', source:sources.physical },
  { key:'rotationDays', label:'恒星自转周期', unit:'日', note:'相对于恒星的自转周期，负号表示逆行。太阳取日面纬度 16° 处。', source:sources.physical },
  { key:'periodYears', label:'恒星公转周期', unit:'年', note:'相对恒星的绕日公转周期，以儒略年计，每年 365.25 日。太阳本身不适用。', source:sources.physical },
  { key:'tilt', label:'转轴倾角', unit:'°', note:'自转轴与轨道法向之间的夹角。太阳以黄道面为基准。', source:sources.facts },
];

const descriptions = {
  sun: '太阳系的中心恒星。日面不同纬度以不同速度自转，能量从光球层向太空辐射。',
  mercury: '最靠近太阳的行星。密布的撞击坑和盆地，保留了内太阳系早期撞击的痕迹。',
  venus: '金星大小接近地球，浓密的硫酸云遮住地表。它的自转方向与绕日公转方向相反。',
  earth: '海洋、陆地和极地冰盖共同构成这颗岩石行星的表面。地轴倾斜使两半球交替经历四季。',
  mars: '火星的红褐色来自地表富含氧化铁的尘埃。沿赤道可见大型火山高地和深长的峡谷。',
  jupiter: '太阳系最大的行星。明暗相间的云带沿不同纬度流动，南半球的大红斑是一场长寿风暴。',
  saturn: '土星的主环由大量冰粒组成。明亮的 B 环与外侧 A 环之间，可辨认出较暗的卡西尼环缝。',
  uranus: '天王星的自转轴几乎躺在轨道面内。大气中的甲烷吸收红光，使云层呈现淡青色。',
  neptune: '海王星在远日轨道上缓慢公转，大气中的高速风与云系持续变化。',
};

const catalog = [
  // id, 中文名, English, 类型, 颜色, 平均直径 km, 赤道半径 km, 质量 ×10²⁴ kg,
  // 密度 g/cm³, 赤道引力 m/s², 恒星自转日, 恒星公转年, 倾角°, 温度
  ['sun','太阳','Sun','G2 V 型恒星','#ffc567',1391400,695700,1988400,1.408,274,25.38,null,7.25,5772],
  ['mercury','水星','Mercury','类地行星','#aba9a4',4878.8,2440.53,0.330103,5.4289,3.70,58.6462,0.2408467,0.034,167],
  ['venus','金星','Venus','类地行星','#e0b874',12103.6,6051.8,4.86731,5.243,8.87,-243.018,0.61519726,177.4,464],
  ['earth','地球','Earth','类地行星','#55b9e6',12742.0168,6378.1366,5.97217,5.5134,9.80,0.99726968,1.0000174,23.4,15],
  ['mars','火星','Mars','类地行星','#d87f5c',6779.0,3396.19,0.641691,3.9340,3.71,1.02595676,1.8808476,25.2,-65],
  ['jupiter','木星','Jupiter','气态巨行星','#d6ad89',139822,71492,1898.125,1.3262,24.79,0.41354,11.862615,3.1,-110],
  ['saturn','土星','Saturn','气态巨行星','#dabf8c',116464,60268,568.317,0.6871,10.44,0.44401,29.447498,26.7,-140],
  ['uranus','天王星','Uranus','冰巨行星','#89d7de',50724,25559,86.8099,1.270,8.87,-0.71833,84.016846,97.8,-195],
  ['neptune','海王星','Neptune','冰巨行星','#628ae8',49244,24764,102.4092,1.638,11.15,0.67125,164.79132,28.3,-200],
];

const scopeCredit = 'Solar System Scope / INOVE · CC BY 4.0';
const scopeBand = 'RGB 外观重建，原作者未列逐滤镜波段';
const globalMap = '全球等距圆柱投影';
const mapInfo = {
  sun: { width:4096, kind:'日面示意', band:'RGB 艺术模拟', coverage:'全日面球壳',
    note:'纹理用于表现日面颗粒感，太阳黑子的位置和活动程度不随观测日期更新。' },
  mercury: { width:5760, source:sources.mercury, kind:'实测影像拼接', band:'MDIS 单色形貌观测（约 750 nm）', coverage:globalMap,
    credit:'NASA / Johns Hopkins University Applied Physics Laboratory / Carnegie Institution of Washington',
    note:'来自 MESSENGER 形貌镶嵌图。斜射光留下的坑壁阴影已记录在底图中，附加模型光照不会改变原始阴影。' },
  venus: { width:4096, kind:'云层外观重建', band:scopeBand, coverage:'全球云顶',
    note:'可见的是遮蔽地表的云层。对比度与色调为辨识云纹而增强。' },
  earth: { width:4096, source:sources.earth, kind:'卫星观测合成', band:'MODIS 可见光，极区云层辅以热红外', coverage:'全球陆地、海洋、海冰与云层',
    credit:'NASA/GSFC, Reto Stöckli 与 Robert Simmon；NOAA Science On a Sphere',
    note:'Blue Marble 以 2001 年 6–9 月地表数据和多日云图合成。赤道附近每个纹理像素约 9.8 km；云层为历史合成影像。' },
  mars: { width:8192, kind:'地貌外观重建', band:scopeBand, coverage:globalMap,
    note:'原作者以 NASA 地形和影像为基础调整颜色并填补缺口，文件像素数代表显示采样密度。' },
  jupiter: { width:7200, source:sources.jupiter, kind:'实测影像拼接', band:'Hubble WFC3 · 395 / 502 / 631 nm', coverage:'南纬约 80° 至北纬约 80°',
    credit:'NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley) · CC BY 4.0',
    note:'OPAL 于 2019 年 6 月 27 日取得的云图。原图 7,200 × 3,196 像素，两端以深灰留出极区无数据范围。' },
  saturn: { width:4096, kind:'云层外观重建', band:scopeBand, coverage:'全球云顶；主环径向截面',
    note:'星环依径向亮度纹理绘制。光照与环影由模型计算，颜色和透明度用于表现分带。' },
  uranus: { width:2048, kind:'云层外观重建', band:scopeBand, coverage:'全球云顶',
    note:'平滑的青色外观是代表性的大气重建，云系并未按所选日期更新。' },
  neptune: { width:2048, kind:'云层外观重建', band:scopeBand, coverage:'全球云顶',
    note:'蓝色及明暗对比经过增强以显示云纹，呈现的是代表性的大气外观。' },
};

export const bodies = catalog.map(([id, name, en, type, color, diameterKm, equatorialRadiusKm, mass24, density, gravity, rotationDays, periodYears, tilt, temp]) => {
  const info = mapInfo[id];
  const prefix = './assets/maps/' + id + '-';
  const temperature = id === 'sun'
    ? { value:temp, unit:'K', basis:'光球有效温度', source:sources.sun }
    : { value:temp, unit:'°C', basis:type==='类地行星' ? '全球地表平均' : '1 bar 气压层平均', source:sources.facts };
  return {
    id, name, en, type, color, description:descriptions[id], diameterKm, equatorialRadiusKm,
    mass24, density, gravity, rotationDays, periodYears, tilt, temperature,
    physicalSource:id==='sun' ? sources.sun : sources.physical,
    thumbnail:prefix+'thumb.webp',
    texture:{
      source:sources.scope, credit:scopeCredit, license:sources.license,
      ...info, height:info.width / 2,
      low:prefix+'low.jpg', medium:prefix+'medium.jpg', high:prefix+'high.jpg',
      lowWidth:512, mediumWidth:1536,
      ...(['mercury', 'earth'].includes(id) ? { license:id==='mercury' ? sources.mercury : 'https://www.nasa.gov/nasa-brand-center/images-and-media/' } : {}),
    },
  };
});

export const bodyById = Object.fromEntries(bodies.map(body => [body.id, body]));
bodyById.saturn.ring = {
  low:'./assets/maps/ring-low.png', medium:'./assets/maps/ring-medium.png', high:'./assets/maps/ring-high.png',
  width:8192, height:4, source:sources.scope, credit:scopeCredit, license:sources.license,
  innerRadiusRatio:1.11, outerRadiusRatio:2.34,
  note:'沿内缘至外缘采样。原始 8,192 × 500 的径向图案按高度平均，生成带透明度的窄条贴图。',
};
