export const ZOOM_DETAIL_AT=1.52;
const views = {
  sun:['色球与日冕','光球 · 米粒与黑子'],
  'ton-618':['薄吸积盘 · 引力透镜像','内盘与中央阴影'],
  mercury:['水星 · 全貌','撞击坑与地貌'],
  venus:['云顶','雷达地表'],
  earth:['地球 · 云层与全貌','地表起伏与海底地形'],
  mars:['火星 · 全貌','地表峡谷与地貌'],
  jupiter:['大气云带','云纹与风暴细节'],
  saturn:['星环与大气','环带与云纹细节'],
  uranus:['大气外观','近距离云层'],
  neptune:['大气外观','高层云纹细节'],
};
export function zoomLayer(id,zoom=1) {
  const near=zoom>=ZOOM_DETAIL_AT;
  return {
    near, title:views[id]?.[Number(near)] ?? '近距离观测',
    layer:id==='venus'&&near?'surface':'base',
  };
}
