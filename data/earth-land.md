# 地球海岸线与湖泊

地球表面采用全球陆地与湖泊矢量多边形。沿海的主要岛屿、内陆湖面及湖中岛都使用经纬度轮廓。陆地数据和基础湖泊数据来自 Natural Earth 的 1∶10,000,000 系列，采用公有领域授权。[陆地来源](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/) · [湖泊来源与覆盖说明](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/) · [使用条款](https://www.naturalearthdata.com/about/terms-of-use/)

| 打包层级 | 简化容差 | 坐标量化步长 | 网格顶点 | 三角形 | 海岸与湖岸闭环 |
| --- | --- | --- | ---: | ---: | ---: |
| [快速版](earth-land.bin) | 0.04° | 0.01° | 72,097 | 75,051 | 2,819 |
| [高清版](earth-land-hd.bin) | 0.003° | 0.0001° | 384,906 | 376,247 | 8,389 |

两档取自同一组多边形。脚本先合并陆地片区并扣除湖面，再简化岸线，以不超过 3° 的分块三角化。快速版另外略去了面积小于 0.012 平方度的零散陆块。高清版保留全部通过简化与量化的陆块。源图已按地图比例尺概括，量化步长仅描述文件保存坐标的精细程度。湖岸形状取自该版地图；季节性水位和近期岸线变化没有按观测日期更新。

## 复现

安装 NumPy 和 Shapely 2.1 或更新版本，在项目根目录运行以下命令。脚本使用固定提交的两份 GeoJSON，下载后核对 SHA-256；缓存目录可在重建时重复使用。[生成脚本](../scripts/earth-surface.py) · [固定版本源文件](https://github.com/nvkelso/natural-earth-vector/tree/ca96624a56bd078437bca8184e78163e5039ad19/geojson)

```sh
python scripts/earth-surface.py --cache ./natural-earth-cache
python scripts/earth-surface.py --check
```

对两个打包文件分别做海陆分类抽查。苏必利尔湖（87°W，47.4°N）、贝加尔湖（108.65°E，53.65°N）、维多利亚湖与里海的选点均为水面。苏必利尔湖内的皇家岛（88.88°W，47.99°N）、马耳他、留尼汪和台湾的选点均为陆地。两个层级的海岸线判定与三角形覆盖在全部 11 个抽查点一致。
