import { Router } from "express";
import u from "@/utils";

// 页面的公共事件流，一个页面一条。单机模式经此流订阅画布协作、FFmpeg 下载与素材变更通知。
export default Router().get("/", (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const stream = u.pageEvents.open(res, { collab: u.workspace.isLocalWorkspaceRequest(req) });
  stream.onClose(u.ffmpeg.onRequired(() => stream.send("ffmpeg", { type: "required" })));
  // Bun 可能在写入时同步触发 drain。只有跳过进度时才等排空，最多补发一次最新值。
  const sendProgress = () => {
    res.off("drain", sendProgress);
    if (res.writableNeedDrain) {
      res.once("drain", sendProgress);
      return;
    }
    const { phase, file, received, total } = u.ffmpeg.getProgress();
    stream.send("ffmpeg", { type: "progress", progress: { phase, file, received, total } });
  };
  stream.onClose(u.ffmpeg.onProgress(sendProgress));
  stream.onClose(() => res.off("drain", sendProgress));
  sendProgress();
  // ACT: 素材变更推送依赖 assets.onAssetChange，目标尚未实现；后续接入素材变更通知时在此订阅。
});
