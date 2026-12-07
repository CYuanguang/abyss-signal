# 地球地表与大气

大陆和主要岛屿的轮廓来自 Natural Earth 的 1∶50,000,000 陆地矢量数据，覆盖全球，采用公有领域授权。[数据说明](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) · [使用条款](https://www.naturalearthdata.com/about/terms-of-use/)

生成脚本以 0.025° 容差简化多边形，按 3° 网格切分并三角化，最后以 0.01° 为步长存储经纬度。显示使用 35,384 个顶点和 34,835 个三角形；这些数字是绘制规格。海岸线的可用细节由原始地图比例尺及简化方式决定。[生成脚本与输入 SHA-256](../scripts/earth-surface.py) · [矢量数据](earth-land.bin)

观测缺测区域的地表着色由海陆范围、纬度和示意性地理区域决定。独立球壳承载程序云纹和大气边缘散射效果，旋转时会随观察方向显示另一侧。云形、冰雪、植被色彩及层间高度用于辨认结构；如需核对某一时刻的实际云况，可查看 [NASA EPIC 观测](https://epic.gsfc.nasa.gov/)。


## NOAA 地形和海底高程

高程数据来源是 NOAA NCEI ETOPO 2022 的 60 角秒全球冰面版：格陵兰和南极显示冰面而非冰下基岩，垂向参考为 EGM2008。构建脚本分别合并 12 × 12、6 × 6、3 × 3 个原始像元，取均值后四舍五入到米，得到 1800 × 900、3600 × 1800、7200 × 3600 的 12、6、3 角分三级网格。[NOAA 数据与指南](https://www.ncei.noaa.gov/products/etopo-global-relief-model) · [数据范围与校验和](earth-relief/manifest.json) · [重建脚本](../scripts/earth-relief.py)

球面上的地形起伏用着色与阴影表现，不把垂直高程放大成球体形变。海底配色表示深浅，不是透过海水的真实外观。画面中心高程取对应网格的双线性插值；受网格平均和分辨率限制，不应当作山峰、海沟最深点、测站等单点数据。独立云层、海洋配色与缺测区底色为示意。


## 近期陆地真彩底色

近观陆地使用 NASA GIBS 提供的 NOAA-21 VIIRS 真彩校正反射率。当前底色由 2026-11-13 至 2026-12-01 UTC 间 12 天的日图拼合，以较暗且相近的像元减轻高亮云的影响。它不是单日实拍，也不是经过云掩膜认证的无云产品。极夜、少样本和缺测区域仍使用地形着色。曲面光照、海洋与可开关的独立云层是再绘制，不代表同期卫星天气。保留原始地形数据与经纬度方向。[NASA GIBS 影像服务](https://nasa-gibs.github.io/gibs-api-docs/access-basics/) · [NASA Worldview](https://worldview.earthdata.nasa.gov/) · [合成日期与文件校验](../assets/maps/earth-viirs.json)

可用 `py scripts/earth-viirs.py --end YYYY-MM-DD --cache <目录>` 重建（Pillow、NumPy、curl.exe），默认生成 1024、2048 和 4096 像素宽度档，对应不同画质与缩放。不将合成分辨率视为仪器原生像元尺寸。


## 大气与晨昏线

蓝色边缘由球壳内近似单次散射计算，不是固定宽度的描边。模型按指数密度、高度和视线光程累积瑞利散射与简化气溶胶散射，并按太阳高度和地球遮挡计算晨昏过渡。近地蓝光、大气边缘及薄云的颜色和亮度经过显示映射，非观测值；云形是程序生成的独立球壳，关闭「大气层」可查看未叠加气辉和模拟云的地表。[NASA 地球边缘照片](https://science.nasa.gov/earth/earth-observatory/earths-limb-with-a-crescent-moon-150240/) · [大气散射方法参考](https://doi.org/10.1111/j.1467-8659.2008.01245.x)
