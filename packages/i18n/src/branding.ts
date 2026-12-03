// ACT: 二开品牌层（own/main）。只改显示名，不改字典键，避免打断 22 种语言的翻译匹配。
// 换品牌只改这里；如需保留上游原名，把 brandName 设为 "ZeroPoint AI Studio" 即可。
export const brandName = "ZeroPoint AI Studio";

// 显示名替换：不会动协议 scheme（toonflow://）、路径或仓库名（Toonflow-app）。
const brandPattern = /(?<![/\-.\w])ZeroPoint AI Studio(?![/\-.\w])/g;

export function applyBrand(text: string): string {
  return text.includes("ZeroPoint AI Studio") ? text.replace(brandPattern, brandName) : text;
}
