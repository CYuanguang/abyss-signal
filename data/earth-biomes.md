# 地球模型的生态区着色

地表按 RESOLVE Ecoregions 2017 中的 14 类陆地生物群系配色。原始多边形记录了生态区的分布。模型以 0.1° 的网格保存每个位置的类别编号，并结合海拔、坡度和日照计算屏幕颜色。它描述区域环境，无法识别单块农田、城市街区或所选日期的植被状态。[数据字典与授权](https://developers.google.com/earth-engine/datasets/catalog/RESOLVE_ECOREGIONS_2017) · [Dinerstein 等，2017](https://doi.org/10.1093/biosci/bix014)

来源为 RESOLVE 及合作者，使用 CC BY 4.0 授权。本站将原始矢量的 `BIOME_NUM` 字段转为 3,600 × 1,800 的分类网格，并自行选定显示色。编号 0 表示无分类。经度从西向东、纬度从北向南排列。原始许可同样适用于处理后的数据。[许可条款](https://creativecommons.org/licenses/by/4.0/) · [源文件](https://storage.googleapis.com/teow2016/Ecoregions2017.zip) · [生成脚本与源文件校验和](../scripts/earth-biomes.py)
