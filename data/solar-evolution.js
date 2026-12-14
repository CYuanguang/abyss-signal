// Each chapter has a representative point on the track. The panel always
// describes the sampled phase, including between the eleven landmarks.
export const chapters = [
  ['birth','原太阳','引力收缩','气体和尘埃向中心聚集，年轻的太阳从收缩中释放能量。周围扁平的盘里，细小的颗粒开始聚合。','pre'],
  ['young','主序起点','核心氢聚变','核心开始稳定地把氢聚变成氦。年轻的太阳进入一生中最长的阶段，随后会逐渐增亮。','main-sequence'],
  ['today','今日太阳','核心氢聚变','氢在核心深处聚变。能量穿过辐射区和对流区，从光球逸出，照亮地球。','main-sequence'],
  ['subgiant','亚巨星','氢壳层燃烧','核心的氢逐渐耗尽，聚变移到氦核周围。核心收缩升温，外层开始膨胀，表面反而变凉。','subgiant'],
  ['rgb','红巨星','氢壳层燃烧','薄薄的燃烧壳包裹着致密的氦核。光球变得更红、更冷，巨大的辐射面积让整颗恒星格外明亮。','red-giant'],
  ['he','核心燃氦','三氦反应','氦点燃后，核心膨胀，外层逐渐回缩。三个氦核聚合成碳，部分碳再俘获氦形成氧。','helium-burning'],
  ['agb','渐近巨星','双壳层燃烧','氢和氦在碳氧核外的两个壳层里燃烧。热脉冲让恒星反复膨胀，强风把外层物质吹向太空。','agb'],
  ['loss','包层抛射','残余壳层燃烧','中心星收缩升温。若紫外线及时照亮逸出的气体，周围会出现短暂发光的行星状星云。','envelope-ejection'],
  ['wd','热白矮星','余热释放','炽热的碳氧遗骸只剩地球大小的量级。电子简并压支撑着它，储存的热量逐渐散失。','white-dwarf'],
  ['cool','冷白矮星','冷却与结晶','随着中心降温，碳氧离子逐渐有序排列。结晶释放的潜热会减慢冷却。','cool-white-dwarf'],
  ['dark','黑矮星','理论推演','如果白矮星能长期孤立地冷却，可见光将变得极其微弱。目前没有确认的黑矮星，也没有确定的形成日期。','black-dwarf']
].map(([id,name,power,summary,guide],index)=>({id,name,power,summary,guide,index}));

export const planetRadiiAU=[
  ['水星',.3871,'#d6c3ab'],['金星',.7233,'#ffd891'],['地球',1,'#8acbff'],['火星',1.5237,'#fa9874']
];
export const chapterSources = [
  ['NASA · 类太阳恒星的一生','https://science.nasa.gov/resource/the-life-cycle-of-a-sun-like-star-annotated/'],
  ['ESA · 太阳在赫罗图上的演化','https://www.esa.int/media/the-sun-s-future'],
  ['ESA · 白矮星冷却和结晶','https://www.esa.int/ga/media/white-dwarf-cooling-sequence-and-crystallisation'],
  ['NASA · 年轻恒星周围的气体与尘埃盘','https://science.nasa.gov/asset/hubble/planetary-systems-in-the-making-dust-and-gas-disks-around-young-stars-in-orion-nebula/']
];
