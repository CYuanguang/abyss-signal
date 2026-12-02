# Orbital Atlas · 太阳系观测台

[进入在线观测台](https://cyuanguang.github.io/abyss-signal/) · [太阳演化](https://cyuanguang.github.io/abyss-signal/#evolution) · [星历校验结果](data/ephemeris-report.md)

中文交互式太阳系。可以输入 TDB 日期观察日心轨道，近看太阳和八大行星的表面，把两至四颗天体放在一起比较，并探索太阳从主序星到冷却遗骸的过程。

## 本地运行

使用 Node.js 22 或更新版本，在项目根目录运行以下命令。Windows 也可双击 `打开网站.cmd`。

```sh
npm start
```

浏览器打开 [本地观测台](http://127.0.0.1:4173/)。端口已占用时，命令行会显示可用的新地址。贴图、星历和 Three.js 均随源码提供，运行时无需下载 npm 依赖。GitHub Pages 使用同一组静态文件。

## 操作

- 在轨道视图中拖动旋转，滚轮或双指捏合缩放。按 `/` 搜索中文名或英文名，点选天体进入近观。键盘聚焦星图后，方向键旋转，`+` 与 `-` 缩放，`Home` 复位。
- 输入 TDB 日期和时间或拖动时间轴。时间轴获得焦点后，方向键每次调整一分钟，`Home` 和 `End` 跳至边界。回放速度单位为模拟天／秒。
- 「真实比例」对半径与轨道距离应用相同线性缩放。行星圆盘缩小到亚像素后，仍可通过名称或目录选中。「观测视图」按轨道压缩间距并放大天体圆盘。曲线为基于瞬时位置、速度计算的密切轨道。
- 在近观中切换经纬网、极点与标准光照。天体档案中的资料按钮显示影像来源、分辨率、波段与覆盖范围；太阳活动和行星云纹为代表性外观。星空背景、表面姿态、光照与环影用于可视化。
- 「天体比较」支持同一比例尺或相同星盘直径。旋转可联动也可单独控制，温度栏分别注明地表均温、1 bar 大气层均温或太阳有效温度。自转周期负号代表逆行。
- 「太阳演化」提供九个阶段的剖面示意、有效温度、半径、能量来源与抵抗引力的压力机制。可点选、拖动、键盘微调或自动播放。阶段等距排列，具体时间见每个阶段的文字。白矮星冷却年龄从冷却开始计时。黑矮星为理论终态，形成时刻与有效温度没有公认阈值。

## 精度与复核

轨道数据覆盖 **2026-01-01 00:00 至 2028-01-01 00:00 TDB**。时间选择器按 TDB 日历解读。坐标原点为太阳中心，参考面为 J2000.0 黄道。目标为各行星中心，采用 km 和 km/s 的几何向量。

每 6 小时取一次位置与速度，按相邻三个节点作五次 Hermite 插值。另保留 23,360 个未参与插值的区间中点。观测到的最大三维插值残差约为 **9.84 米（天王星）**。残差衡量网页插值与参考向量的差异，连续时刻的上界与参考星历的物理不确定度需分别评估。[逐行星报告](data/ephemeris-report.md) · [JPL Horizons 手册](https://ssd.jpl.nasa.gov/horizons/manual.html)

```sh
npm run check
```

如需重新获取 Horizons 数据并生成检验记录，运行 `node scripts/ephemeris.mjs fetch`。获取影像、生成多级纹理与缩略图的脚本是 `scripts/maps.py`，需要 Python、Pillow 和 NumPy。运行网页无需这些 Python 工具。

## 科学资料和资产

- 八大行星的质量、平均直径、密度与周期等参数见项目数据，太阳保留独立口径。[天体参数与来源](data/bodies.js) · [JPL 行星物理参数](https://ssd.jpl.nasa.gov/planets/phys_par.html)
- 水星 MESSENGER、地球 Blue Marble、木星 Hubble OPAL 影像与其余天体的外观重建均附逐项署名。分辨率随显示大小、设备能力和缩放等级调整。[影像来源、授权与处理](assets/maps/CREDITS.md)
- 巨星数据点取已发表的太阳演化轨迹，白矮星选用 0.55 个太阳质量的厚氢层碳氧核模型。两者为不同模型；在高失质量率阶段，模型给出的半径可明显不同。[阶段数据与出处](data/solar-evolution.js) · [Sackmann、Boothroyd 和 Kraemer](https://www.cita.utoronto.ca/~boothroy/sun3.html) · [蒙特利尔白矮星冷却序列](https://www.astro.umontreal.ca/~bergeron/CoolingModels/)
- 三维绘制使用本地 Three.js，缺少 WebGL2 时可切换到软件绘制路径。[Three.js 许可](src/vendor/three-LICENSE.txt)
