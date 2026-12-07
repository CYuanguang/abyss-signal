# 影像来源与再利用

本目录提供七颗使用纹理的行星的三个显示分辨率和一个透明缩略图。原始下载地址保存在 `scripts/maps.py`，页面中的图幅像素数以本地文件为准。

| 文件前缀 | 原始观测或图层 | 署名与使用依据 |
| --- | --- | --- |
| mercury | MESSENGER MDIS 全球单色形貌拼图，5,760 × 2,880 | NASA / Johns Hopkins University Applied Physics Laboratory / Carnegie Institution of Washington。[原图、修订记录与公有领域声明](https://commons.wikimedia.org/wiki/File:Mercury_-_complete_mono_basemap_2500mpp_equirectangular.png) |
| jupiter | 2017 年 10 月 24 日朱诺号 JunoCam 第 9 次近掠（PJ9）可见光 RGB 全球云图，`PJ09_cyl-map.jpg` | NASA / JPL / SwRI / MSSS / Gerald Eichstädt / John Rogers。[PJ9 观测报告](https://britastro.org/section_information_/jupiter-section-overview/results-from-juno-2016-2017-perijoves-1-10/juno-at-perijove-9-part-i-global-maps) · [原图档案与 CC BY 使用条款](https://britastro.org/section_information_/jupiter-section-overview/junocam-global-maps) |
| venus-surface | 金星无云地貌重建，8,192 × 4,096。色调为示意，并非可见光地表实拍；作者未注明具体轨道或滤镜。 | Solar System Scope / INOVE。[本版原图](https://www.solarsystemscope.com/textures/download/8k_venus_surface.jpg) · [来源](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| venus, mars, saturn, uranus, neptune, ring | 用于 3D 展示的云层、地貌或主环纹理，经过调色，部分区域经过补绘 | Solar System Scope / INOVE。[原始素材与作者说明](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

高清档尽量直接复制来源 JPEG。低档与中档做缩放和编码，并另行渲染球面缩略图。水星由单色 PNG 导出，土星环沿高度平均以保留径向亮度与透明度。

木星采用进场和离场影像拼接的等距圆柱投影，经原作者调色和增强对比度。本站将原图的 3,599 × 1,800 网格补齐为 3,600 × 1,800，并平滑经度接缝。北纬约 78° 以北及南纬约 85° 以南的缺测带以邻近纬度的颜色渐变补足。赤道近拍由同次近掠的第 84、85、88、89 帧柱状地图提取，按原投影定位，把可见细节叠加到飞越覆盖区。底图的赤道云带另做适度局部对比度增强。[近拍拼图与署名](https://www.missionjuno.swri.edu/junocam/processing?id=3327) 重建木星各级纹理可运行 `python scripts/maps.py --jupiter-only`。

金星、火星、土星、天王星和海王星的纹理属于重建或示意素材。原作者未公布逐行星的滤镜及逐像素观测履历，时间控件仅驱动星历位置。

逐文件的原图尺寸、打包尺寸及 SHA-256 见 [atlas-sources.json](./atlas-sources.json)。分辨率取解码后的尺寸，不取下载文件名：土星球面的 8k 开头文件实测为 4,096 × 2,048；天王星与海王星为 2,048 × 1,024。土星环的 8,192 是径向采样数，不代表土星云图宽度。

地球使用矢量地表模型与独立云层。[地理来源](../../data/earth-land.md) 太阳光球与大气采用程序化三维模型。[NASA 太阳结构](https://science.nasa.gov/sun/facts/)

移动端的水星、火星和金星雷达地表使用同一底图降采样至 4096 像素宽并编码为 WebP，可运行 `python scripts/compact-atlases.py` 重新生成。木星的轻量版宽度为 2048 像素，由木星纹理生成脚本一并输出。
