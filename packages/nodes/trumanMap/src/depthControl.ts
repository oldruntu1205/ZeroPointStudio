/** Reject failed captures before publishing a misleading reference. */
export function validateDepthPixels(pixels: Uint8ClampedArray) {
  let min = 255, max = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const v = pixels[i]!;
    if (pixels[i + 3] !== 255 || v !== pixels[i + 1] || v !== pixels[i + 2]) throw new Error("深度图不是不透明灰度图");
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  if (max - min < 2) throw new Error("深度图无有效层次，请检查场景、机位或显卡支持");
}
