export const sources = {
  physical: 'https://ssd.jpl.nasa.gov/planets/phys_par.html',
  facts: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/',
  definitions: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/planetfact_notes.html',
  sun: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html',
  scope: 'https://www.solarsystemscope.com/textures/',
  mercury: 'https://commons.wikimedia.org/wiki/File:Mercury_-_complete_mono_basemap_2500mpp_equirectangular.png',
  earth: 'https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/',
  jupiter: 'https://britastro.org/section_information_/jupiter-section-overview/results-from-juno-2016-2017-perijoves-1-10/juno-at-perijove-9-part-i-global-maps',
  saturn: 'https://doi.org/10.17189/rkkb-6y30',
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
  mercury: { width:5760, source:sources.mercury, kind:'实测影像拼接', band:'MDIS 单色形貌观测（约 750 nm）', coverage:globalMap,
    credit:'NASA / Johns Hopkins University Applied Physics Laboratory / Carnegie Institution of Washington',
    note:'来自 MESSENGER 形貌镶嵌图。斜射光留下的坑壁阴影已记录在底图中，附加模型光照不会改变原始阴影。' },
  venus: { width:4096, kind:'云层外观重建', band:scopeBand, coverage:'全球云顶',
    note:'可见的是遮蔽地表的云层。对比度与色调为辨识云纹而增强。' },
  mars: { width:8192, kind:'地貌外观重建', band:scopeBand, coverage:globalMap,
    note:'原作者以 NASA 地形和影像为基础调整颜色并填补缺口，文件像素数代表显示采样密度。' },
  jupiter: { width:3600, source:sources.jupiter, kind:'朱诺号实拍云图拼接', band:'JunoCam · 可见光 RGB', coverage:'360° 经度，极点附近以邻近云色补齐',
    credit:'NASA / JPL / SwRI / MSSS / Gerald Eichstädt / John Rogers · CC BY',
    license:'https://britastro.org/section_information_/jupiter-section-overview/junocam-global-maps',
    compact:'./assets/maps/jupiter-compact.webp', compactWidth:2048,
    detail:{url:'./assets/maps/jupiter-equator.webp',bounds:[2820/3600,640/1800,3260/3600,1160/1800],
      label:'赤道近拍',frameLabel:'JunoCam 赤道近拍',camera:{yaw:-2.53,pitch:-.09,zoom:4.5}},
    detailSource:'https://www.missionjuno.swri.edu/junocam/processing?id=3327',
    note:'2017 年 10 月 24 日朱诺号第 9 次近掠（PJ9）的进场和离场影像，拼成等距圆柱云图。影像已做色彩和对比度调整，另平滑了经度接缝并增强赤道云带的局部对比度。赤道飞越区叠加了同次近掠的 84、85、88 和 89 号近拍细节。两极缺测带以相邻高纬颜色补齐。' },
  saturn: { width:3600, source:sources.saturn, kind:'卡西尼号实拍云图拼接', band:'Cassini ISS · RGB 可见光 / MT2 近红外',
    coverage:'全球经度；环影遮挡与极区缺测处有补绘',
    credit:'NASA / JPL-Caltech / Space Science Institute；全球地图由 Li、West、Jiang、Knowles 归档。',
    license:'https://www.jpl.nasa.gov/jpl-image-use-policy/',
    compact:'./assets/maps/saturn-compact.webp', compactWidth:2048,
    detail:{url:'./assets/maps/saturn-polar.webp',bounds:[0,0,1,20/180],
      label:'北极近拍',frameLabel:'卡西尼号 · 北极六边形',camera:{yaw:0.4,pitch:1.56,zoom:7.4}},
    detailSource:'https://www.jpl.nasa.gov/images/pia17652-in-full-view-saturns-streaming-hexagon/',
    note:'可见光底图取自 2011 年 8 月 11 日的等距圆柱云图。赤道附近的环影遮挡处采用邻近色泽与 2009 年卡西尼号 MT2 近红外云纹补齐。北极六边形来自 2012 年 12 月 10 日的近拍，采用近似极区投影和增强色。北极影像署名 NASA / JPL-Caltech / SSI / Hampton University。' },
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
    thumbnail:info ? prefix+'thumb.webp' : null,
    texture:info ? {
      source:sources.scope, credit:scopeCredit, license:sources.license,
      ...info, height:info.width / 2,
      low:prefix+'low.jpg', medium:prefix+'medium.jpg', high:prefix+'high.jpg',
      lowWidth:512, mediumWidth:1536,
      ...(['mercury','mars'].includes(id) ? {compact:prefix+'compact.webp', compactWidth:4096} : {}),
      ...(id==='mercury' ? {license:sources.mercury} : {}),
    } : null,
  };
});

export const bodyById = Object.fromEntries(bodies.map(body => [body.id, body]));
bodyById.saturn.ring = {
  low:'./assets/maps/ring-low.png', medium:'./assets/maps/ring-medium.png', high:'./assets/maps/ring-high.png',
  width:8192, height:4, source:'https://science.nasa.gov/resource/a-full-sweep-of-saturns-rings-unlabeled/',
  credit:'NASA / JPL / Space Science Institute',
  innerRadiusRatio:1.11, outerRadiusRatio:2.34,
  note:'主环色带取自卡西尼号 2008 年 11 月 26 日的彩色径向扫描 PIA11142。环的透明度根据影像亮度与环区做显示估算，环影随模型光照改变。',
};

bodyById.venus.surfaceLayer = {
  width:8192, height:4096, lowWidth:512, mediumWidth:1536,
  low:'./assets/maps/venus-surface-low.jpg', medium:'./assets/maps/venus-surface-medium.jpg', high:'./assets/maps/venus-surface-high.jpg',
  compact:'./assets/maps/venus-surface-compact.webp', compactWidth:4096,
  source:sources.scope, license:sources.license, credit:scopeCredit,
  kind:'地表外观重建', band:'雷达地貌示意着色，非可见光', coverage:globalMap,
  note:'移除云层后展示的地貌纹理，经着色以辨识地形。雷达反射不等于岩石的真实颜色；本层不是光学照片。',
};
