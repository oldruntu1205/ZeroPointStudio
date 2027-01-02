export type DramaStyleCategory = "真人" | "古风" | "动漫";

export type DramaStyle = {
  id: string;
  name: string;
  category: DramaStyleCategory;
  description: string;
  imageStyle: string;
  videoStyle: string;
  cover: readonly [string, string];
};

export const dramaStyleCategories: readonly DramaStyleCategory[] = ["真人", "古风", "动漫"];

export const dramaStyles: readonly DramaStyle[] = [
  {
    id: "urbanRealism", name: "都市写实", category: "真人",
    description: "贴近日常生活的现代都市质感",
    imageStyle: "现代都市实拍照片质感，自然日光与街景柔和散射光，真实通透的日常色调，皮肤与织物纹理细腻，浅景深生活化构图。",
    videoStyle: "现代都市写实摄影剧质感",
    cover: ["#f2e8da", "#8fa5b8"],
  },
  {
    id: "cinematic", name: "电影质感", category: "真人",
    description: "电影级光影与沉稳克制的银幕氛围",
    imageStyle: "电影级实拍摄影，戏剧化侧逆光与柔和高光，低饱和青橙电影色调，胶片颗粒与细腻肤质，宽银幕浅景深构图，氛围沉稳高级。",
    videoStyle: "电影级写实光影与胶片质感",
    cover: ["#14232e", "#c39a5b"],
  },
  {
    id: "sweetIdol", name: "甜宠偶像", category: "真人",
    description: "明亮柔光下的甜蜜心动偶像氛围",
    imageStyle: "明亮通透的偶像剧实拍质感，柔光箱与暖色逆光，粉橘色调白皙肤色，清透水光肌与细腻发丝纹理，近景浅景深，甜美浪漫氛围。",
    videoStyle: "明亮柔光的甜宠偶像剧实拍",
    cover: ["#ffe0ea", "#ff9ab5"],
  },
  {
    id: "mysteryNoir", name: "悬疑冷调", category: "真人",
    description: "低饱和冷光营造紧张悬疑气氛",
    imageStyle: "冷峻悬疑剧实拍摄影，低照度侧光与硬朗阴影，冷蓝灰绿色调，高对比暗部层次与细腻质感，深景深压迫构图，气氛紧张克制。",
    videoStyle: "冷峻低饱和悬疑剧实拍",
    cover: ["#182733", "#4d6f7d"],
  },
  {
    id: "ancientChinese", name: "古装国风（写实）", category: "古风",
    description: "典雅东方美学与写实古装质感",
    imageStyle: "古装写实摄影，柔和自然光与烛火暖光，莫兰迪雅致低饱和色调，丝绸织锦与木石纹理细腻，古典留白构图，东方典雅质感。",
    videoStyle: "古装写实国风与典雅东方美学",
    cover: ["#efe3cb", "#a86f4c"],
  },
  {
    id: "chineseAnimation", name: "国风动漫", category: "古风",
    description: "水墨意境与国潮配色融合的东方动画",
    imageStyle: "国风二维动画插画，流畅线稿与淡彩水墨晕染，柔和透光与颗粒纸纹，朱红青绿国潮配色，层次分明的东方意境场景，细节精致。",
    videoStyle: "水墨淡彩国风二维动画",
    cover: ["#f6e7c8", "#cf5648"],
  },
  {
    id: "japaneseYouth", name: "日系青春", category: "动漫",
    description: "清透日系光感与青春校园气息",
    imageStyle: "日系二维动画插画，干净细线稿与清透赛璐璐上色，明亮散射光与光斑，淡蓝粉白色调，清新空气感与细腻发丝，青春校园氛围。",
    videoStyle: "清透日系青春二维动画",
    cover: ["#c6e7f7", "#ffd3e0"],
  },
  {
    id: "shonenAction", name: "热血国漫", category: "动漫",
    description: "燃系国漫笔触与高对比战斗张力",
    imageStyle: "燃系国漫二维插画，硬朗粗线条与动感速度线，强烈对比光影与高光边缘，高饱和橙红蓝紫配色，肌理笔触粗粝，战斗张力十足。",
    videoStyle: "燃系高对比热血国漫动画",
    cover: ["#ff9a3c", "#c2292f"],
  },
  {
    id: "healingHandDrawn", name: "治愈手绘", category: "动漫",
    description: "柔和手绘线条与温暖治愈的日常",
    imageStyle: "治愈系手绘插画，柔和彩铅笔触与温润水彩铺色，暖黄柔光与朦胧光晕，低饱和奶绿米白色调，纸纹颗粒质感，温馨松弛的日常感。",
    videoStyle: "柔和手绘治愈系插画动画",
    cover: ["#e3f0d5", "#f8e6bf"],
  },
  {
    id: "cartoon3d", name: "3D卡通", category: "动漫",
    description: "圆润立体造型与明亮活泼的卡通质感",
    imageStyle: "3D卡通渲染，圆润软萌的立体造型与材质，柔和全局光与明亮轮廓光，高饱和糖果色调，细腻次表面散射与干净质感，画面活泼童趣。",
    videoStyle: "明亮圆润的3D卡通渲染",
    cover: ["#a8dcff", "#ffc46f"],
  },
];

export function findDramaStyle(id: string | null | undefined) {
  return id ? dramaStyles.find(style => style.id === id) : undefined;
}
