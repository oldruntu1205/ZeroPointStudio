// Only applies to explicit white-model motion cues. Do not invent provider controls.
export function inspectMotionReference(prompt:string, mode:unknown, images:number, videos:number) {
  if(!prompt.includes("【白模运镜】")) return;
  if(!images) return {blocked:true, hint:"请连接审核通过的白模首帧成图。"};
  if(mode==="startFrameOptional" && images===1)
    return {blocked:true, hint:"该模式将单图作为尾帧。请选择单图或首帧模式，或按首尾顺序补齐两图。"};
  if(Array.isArray(mode)) {
    return {blocked:false, hint:videos ? "混合参考：请确认白模视频与成图属于同一镜头。模型不保证严格复现轨迹。"
      : "混合参考不锁定首帧。如需指定起始画面，请切换到首帧模式。"};
  }
  if(mode==="singleImage" || mode==="endFrameOptional" || ((mode==="startFrameOptional" || mode==="startEndRequired") && images===2))
    return {blocked:false, hint:"白模运镜将作为文字提示提交。请核对图片顺序和视频时长。"};
  return {blocked:true, hint:"请选择支持当前图片数量的图生视频模式。"};
}
