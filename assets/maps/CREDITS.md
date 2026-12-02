# 影像来源与再利用

本目录提供每个球体的三个显示分辨率和一个透明缩略图。原始下载地址保存在 `scripts/maps.py`，页面中的图幅像素数以本地文件为准。

| 文件前缀 | 原始观测或图层 | 署名与使用依据 |
| --- | --- | --- |
| mercury | MESSENGER MDIS 全球单色形貌拼图，5,760 × 2,880 | NASA / Johns Hopkins University Applied Physics Laboratory / Carnegie Institution of Washington。[原图、修订记录与公有领域声明](https://commons.wikimedia.org/wiki/File:Mercury_-_complete_mono_basemap_2500mpp_equirectangular.png) |
| earth | Blue Marble，2001 年的陆地、海洋、海冰与多日云层合成，4,096 × 2,048 | NASA/GSFC，Reto Stöckli 与 Robert Simmon。NOAA Science On a Sphere 分发。[数据集](https://sos.noaa.gov/catalog/datasets/blue-marble/) · [NASA 图像使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/) |
| jupiter | 2019 年 6 月 27 日 Hubble WFC3 / OPAL 云顶镶嵌，来自 395、502、631 nm 滤镜 | NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)。[观测与原图](https://esahubble.org/images/heic1914b/) · [ESA/Hubble 使用条款](https://esahubble.org/public/copyright/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| sun, venus, mars, saturn, uranus, neptune, ring | 用于 3D 展示的日面、云层、地貌或主环纹理，经过调色，部分区域经过补绘 | Solar System Scope / INOVE。[原始素材与作者说明](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

本项目对贴图做缩放、JPEG 编码及球面缩略渲染；土星环沿高度平均，保留径向亮度与透明度。木星保留原图的 7,200 × 3,196 有效图幅，上下补深灰至 7,200 × 3,600，显示观测缺失区。

太阳、金星、火星、土星、天王星和海王星的纹理属于重建或示意素材。原作者未公布逐行星的滤镜及逐像素观测履历，时间控件仅驱动星历位置。
