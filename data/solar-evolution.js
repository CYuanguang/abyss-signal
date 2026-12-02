// Calibrated solar snapshots are from the eta=0.6 track of Sackmann et al.
// (1993), Table 2. White dwarfs use separate 0.55 Msun DA cooling models.
export const solarEvolutionSources = {
  nasa: {label:'NASA · 太阳物理参数', url:'https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html'},
  track: {label:'Sackmann 等（1993）· 表 2、3', url:'https://www.cita.utoronto.ca/~boothroy/sun3.html'},
  massLoss: {label:'Schröder 与 Smith（2008）· 不同质量损失模型', url:'https://doi.org/10.1111/j.1365-2966.2008.13022.x'},
  cooling: {label:'Bédard 等（2020）· 白矮星冷却模型', url:'https://www.astro.umontreal.ca/~bergeron/CoolingModels/'},
  sequence: {label:'0.55 M☉ 厚氢层碳氧核数表', url:'https://www.astro.umontreal.ca/~bergeron/CoolingModels/CoolingModels/seq_055_thick.txt'},
  black: {label:'NASA · 黑矮星的理论定义', url:'https://science.nasa.gov/missions/hubble/astronomers-announce-first-clear-evidence-of-a-brown-dwarf/'},
};

export const solarEvolutionMethod = '巨星阶段取自初始质量为 1 M☉ 的一条演化轨迹，年龄从太阳形成计起。半径、温度是特定节点的模型取值。白矮星采用 0.55 M☉ 厚氢层碳氧核的独立冷却序列，年龄从冷却起点计起。红巨星顶端的半径在两种已发表模型中分别约为 166 与 256 R☉，差异反映恒星风、对流等模型假设。';
export const solarStages = [
  {
    id:'main-sequence', name:'主序星', en:'Main sequence', kind:'当代太阳',
    age:'星龄约 46 亿年', ageNote:'当前太阳；半径采用 695,700 km 的太阳半径单位。',
    radiusSolar:1, radiusLabel:'1.00 R☉', temperatureK:5772, temperatureLabel:'5,772 K', massSolar:1,
    description:'太阳核心把氢聚变成氦。质子链产生的能量缓慢传到光球，再以辐射的形式离开。',
    energy:'核心氢聚变', core:'中心温度约 1,570 万 K，压强约 2.48 × 10¹⁶ Pa。由内向外递减的压强提供向外的力，与各层所受引力平衡。',
    sourceIds:['nasa','track'],
  },
  {
    id:'subgiant', name:'亚巨星', en:'Subgiant', kind:'演化模型',
    age:'星龄约 110–116 亿年', ageNote:'该模型从离开主序至红巨星支底部约历时 7 亿年。数值取亚巨星阶段末端的 F 点。',
    radiusSolar:2.30, radiusLabel:'约 2.3 R☉', temperatureK:4902, temperatureLabel:'约 4,900 K', massSolar:0.9998,
    description:'中心氢耗尽后，氢燃烧转移到氦核外的壳层。外包层膨胀使光球变凉，核心却继续升温。',
    energy:'核心外的氢壳层燃烧', core:'氦核在自引力下收缩，压缩功提升内部温度。壳层增亮后，外包层可以在更大半径重新达到平衡。',
    sourceIds:['track'],
  },
  {
    id:'red-giant', name:'红巨星', en:'Red giant branch', kind:'演化模型',
    age:'星龄约 122.3 亿年', ageNote:'红巨星支顶端，模型 H 点。原模型的顶端半径为 165.8 R☉，不同模型可得到约 256 R☉。',
    radiusSolar:165.8, radiusLabel:'约 166 R☉', temperatureK:3107, temperatureLabel:'约 3,100 K', massSolar:0.7249,
    description:'氢壳层向致密氦核持续供给氦。稀薄的外包层大幅膨胀，表面冷而偏红，恒星的总光度却显著上升。',
    energy:'氢壳层燃烧', core:'氦核密度升高，电子简并压逐渐重要。核心接近一亿 K 时会经历氦闪，释放的能量主要使核心膨胀。',
    sourceIds:['track','massLoss'],
  },
  {
    id:'helium-burning', name:'核心氦燃烧', en:'Core helium burning', kind:'演化模型',
    age:'星龄约 122.4 亿年', ageNote:'取氦燃烧早期的红端节点 Red-HB。该模型的稳定核心氦燃烧持续约一亿年。',
    radiusSolar:10.3, radiusLabel:'约 10 R☉', temperatureK:4688, temperatureLabel:'约 4,700 K', massSolar:0.7241,
    description:'氦闪后核心进入稳定燃烧，三个氦核可结合成碳，部分碳再俘获氦形成氧。外包层比红巨星顶端紧凑。',
    energy:'核心氦聚变与外围氢壳层燃烧', core:'氦闪使核心膨胀、简并程度降低。热气体的压强梯度支撑核心，温度随结构调整而自我调节。',
    sourceIds:['track'],
  },
  {
    id:'agb', name:'渐近巨星支', en:'Asymptotic giant branch', kind:'演化模型',
    age:'星龄约 123.6 亿年', ageNote:'数值取首次氦壳闪前的节点。热脉冲会使半径和光度反复变化。',
    radiusSolar:180.3, radiusLabel:'约 180 R☉', temperatureK:3160, temperatureLabel:'约 3,160 K', massSolar:0.5901,
    description:'碳氧核心外存在氢、氦两个燃烧壳层。氦壳层的热脉冲与强恒星风相伴，外包层逐渐流失。',
    energy:'氢、氦双壳层燃烧', core:'太阳剩余质量不足以点燃核心碳聚变。致密碳氧核由电子简并压支撑，壳层则持续改变包层结构。',
    sourceIds:['track','massLoss'],
  },
  {
    id:'envelope-ejection', name:'包层抛射', en:'Envelope loss', kind:'演化模型',
    age:'星龄约 123.7 亿年', ageNote:'数值为包层流失后的中心星快照，取表 2 最后一个节点；周围气体壳的尺寸和温度另计。',
    radiusSolar:0.058, radiusLabel:'约 0.058 R☉', temperatureK:74080, temperatureLabel:'约 74,000 K', massSolar:0.54137,
    description:'风带走大部分包层，炽热的致密中心逐渐裸露。逸出气体若在扩散前获得充足紫外辐射，就会成为可见的行星状星云。',
    energy:'残余壳层燃烧与热量释放', core:'残留碳氧核心的电子简并压抵抗引力。稀薄包层收缩，光球面积变小，表面有效温度因而大幅升高。',
    sourceIds:['track','massLoss'],
  },
  {
    id:'white-dwarf', name:'白矮星', en:'White dwarf', kind:'冷却模型',
    age:'冷却约 890 万年', ageNote:'从白矮星冷却起点计时。数值来自 0.55 M☉ 模型第 39 行，作为太阳遗骸的近似示例。',
    radiusSolar:0.01527, radiusLabel:'约 0.015 R☉', temperatureK:29746, temperatureLabel:'约 29,700 K', massSolar:0.55,
    description:'地球尺度的碳氧遗骸具有很高的表面温度。持续的核心聚变已经结束，余热通过辐射和中微子逐渐散失。',
    energy:'内部热储备', core:'电子简并压在低温下仍能支撑遗骸。此模型中心压强约 1.1 × 10²² Pa，表面引力加速度约 6.5 × 10⁵ m/s²。',
    sourceIds:['cooling','sequence'],
  },
  {
    id:'cool-white-dwarf', name:'冷却白矮星', en:'Cool white dwarf', kind:'冷却模型',
    age:'冷却约 89 亿年', ageNote:'取同一冷却序列的第 209 行。给定冷却时间取决于遗骸质量、包层成分和结晶过程。',
    radiusSolar:0.01291, radiusLabel:'约 0.013 R☉', temperatureK:4005, temperatureLabel:'约 4,000 K', massSolar:0.55,
    description:'白矮星越来越暗，核心的碳氧离子逐渐结晶。结晶释放的潜热减慢降温，这个样本中约 98% 的质量已结晶。',
    energy:'余热与结晶释热', core:'电子简并压继续平衡自引力。这一阶段的中心压强仍约 1.3 × 10²² Pa，温度降低对半径的影响已很小。',
    sourceIds:['cooling','sequence'],
  },
  {
    id:'black-dwarf', name:'黑矮星', en:'Black dwarf', kind:'理论终态',
    age:'远超当前宇宙年龄', ageNote:'黑矮星尚无观测实例，其起始温度与形成时刻都没有公认的精确阈值。',
    radiusSolar:null, radiusLabel:'白矮星尺度', temperatureK:null, temperatureLabel:'无确定阈值', massSolar:null,
    description:'孤立白矮星若能在足够长的时间内持续冷却，可见光辐射将变得极其微弱。黑矮星是这一极限情况的理论名称。',
    energy:'极微弱的余热辐射', core:'在遗骸长期稳定、没有外部加热的假设下，低温电子简并物质仍可支撑其自身引力。视觉轮廓用于示意。',
    sourceIds:['black','cooling'],
  },
];
