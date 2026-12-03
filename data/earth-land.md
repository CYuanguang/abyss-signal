# 地球地表与大气

大陆和主要岛屿的轮廓来自 Natural Earth 的 1∶50,000,000 陆地矢量数据，覆盖全球，采用公有领域授权。[数据说明](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) · [使用条款](https://www.naturalearthdata.com/about/terms-of-use/)

生成脚本以 0.025° 容差简化多边形，按 3° 网格切分并三角化，最后以 0.01° 为步长存储经纬度。显示使用 35,384 个顶点和 34,835 个三角形；这些数字是绘制规格。海岸线的可用细节由原始地图比例尺及简化方式决定。[生成脚本与输入 SHA-256](../scripts/earth-surface.py) · [矢量数据](earth-land.bin)

地表着色由海陆范围、纬度和示意性地理区域决定。独立球壳承载程序云纹和大气边缘散射效果，旋转时会随观察方向显示另一侧。云形、冰雪、植被色彩及层间高度用于辨认结构；如需核对某一时刻的实际云况，可查看 [NASA EPIC 观测](https://epic.gsfc.nasa.gov/)。
