# 影像来源与再利用

本目录提供七颗使用纹理的行星的三个显示分辨率和一个透明缩略图。原始下载地址保存在 `scripts/maps.py`，页面中的图幅像素数以本地文件为准。

| 文件前缀 | 原始观测或图层 | 署名与使用依据 |
| --- | --- | --- |
| mercury | MESSENGER MDIS 全球单色形貌拼图，5,760 × 2,880 | NASA / Johns Hopkins University Applied Physics Laboratory / Carnegie Institution of Washington。[原图、修订记录与公有领域声明](https://commons.wikimedia.org/wiki/File:Mercury_-_complete_mono_basemap_2500mpp_equirectangular.png) |
| jupiter | 2019 年 6 月 27 日 Hubble WFC3 / OPAL 云顶镶嵌，来自 395、502、631 nm 滤镜 | NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)。[观测与原图](https://esahubble.org/images/heic1914b/) · [ESA/Hubble 使用条款](https://esahubble.org/public/copyright/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| venus-surface | 金星无云地貌重建，8,192 × 4,096。色调为示意，并非可见光地表实拍；作者未注明具体轨道或滤镜。 | Solar System Scope / INOVE。[本版原图](https://www.solarsystemscope.com/textures/download/8k_venus_surface.jpg) · [来源](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| venus, mars, saturn, uranus, neptune, ring | 用于 3D 展示的云层、地貌或主环纹理，经过调色，部分区域经过补绘 | Solar System Scope / INOVE。[原始素材与作者说明](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

高清档尽量直接复制来源 JPEG；低档与中档做缩放、编码，另渲染球面缩略图。水星由单色 PNG 导出，木星重新编码以保留缺测范围；土星环沿高度平均，保留径向亮度与透明度。木星保留原图的 7,200 × 3,196 有效图幅，上下补深灰至 7,200 × 3,600，记录观测缺失区。三维显示时，仅对两极缺测处用邻近高纬的颜色平滑补全，不改变原图文件，也不把补全当作实测。

金星、火星、土星、天王星和海王星的纹理属于重建或示意素材。原作者未公布逐行星的滤镜及逐像素观测履历，时间控件仅驱动星历位置。

逐文件的原图尺寸、打包尺寸及 SHA-256 见 [atlas-sources.json](./atlas-sources.json)。分辨率取解码后的尺寸，不取下载文件名：土星球面的 8k 开头文件实测为 4,096 × 2,048；天王星与海王星为 2,048 × 1,024。土星环的 8,192 是径向采样数，不代表土星云图宽度。

地球使用矢量地表模型与独立云层。[地理来源](../../data/earth-land.md) 太阳光球与大气采用程序化三维模型。[NASA 太阳结构](https://science.nasa.gov/sun/facts/)

移动端的水星、火星、木星和金星雷达地表使用同一底图降采样至 4096 像素宽并编码为 WebP。原始高清 JPG 不变。可运行 `python scripts/compact-atlases.py` 重新生成。
