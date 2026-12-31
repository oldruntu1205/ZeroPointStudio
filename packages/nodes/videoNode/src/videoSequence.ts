import { markMessages } from "@toonflow/i18n/vue";
import { IconMovie } from "@tabler/icons-vue";
import type { MediaToolRunner } from "@toonflow/node-shared/mediaTools";
import { field, fitSize, prepareJob, tool, videoFrameRate, type VideoJob } from "./videoToolJob";

export const sequenceTools = markMessages([
  tool("剪辑", "timelineCompose", "按时间线合成成片", [
    field("timeline", "时间线 JSON（video：片段数组 [{source,start,end}] 按顺序硬切；audio：额外音轨数组 [{source,start,end,offset,volume}]，offset 为成片时间起点；路径均为工作区相对路径）", "", "textarea"),
  ], { icon: IconMovie, outputs: [{ mimeType: "video/mp4", label: "合成成片" }], attachmentsRequired: false }),
]);

type TimelineVideoClip = { source: string; start?: number; end?: number; fadeIn?: number; fadeOut?: number };
type TimelineAudioClip = { source: string; start?: number; end?: number; offset?: number; volume?: number };
type Timeline = { video?: TimelineVideoClip[]; audio?: TimelineAudioClip[] };

function safePath(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 1024 || /[\x00-\x1f]/.test(value) || /^(?:[\\/]|[a-z][a-z\d+.-]*:)/i.test(value) || value.split(/[\\/]/).includes("..")) {
    throw new Error(`${label}必须是工作区内的相对路径`);
  }
  return value.replaceAll("\\", "/");
}

function finiteNumber(value: unknown, label: string) {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label}必须是有效数字`);
  return value;
}

function readTimeline(text: string): Timeline {
  if (!text.trim()) throw new Error("请填写时间线 JSON：至少包含 video 片段数组");
  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch { throw new Error("时间线 JSON 格式无效"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("时间线必须是一个 JSON 对象");
  const timeline = parsed as Timeline;
  if (!Array.isArray(timeline.video) || !timeline.video.length) throw new Error("时间线至少需要一个 video 片段");
  if (timeline.video.length > 240) throw new Error("时间线一次最多合成 240 个视频片段");
  if (timeline.audio !== undefined && !Array.isArray(timeline.audio)) throw new Error("audio 必须是音轨数组");
  if ((timeline.audio?.length ?? 0) > 64) throw new Error("额外音轨一次最多 64 条");
  return timeline;
}

async function timelineCompose(job: VideoJob) {
  const { command, workspace, width, height, video } = job;
  const timeline = readTimeline(job.s("timeline"));
  const cmd = command();
  const rate = videoFrameRate(video)?.expression ?? "30";
  let nextInput = 1; // 输入 0 是工具来源视频；时间线里的素材统一从 1 起单独添加，不复用它。
  const videoInputs: { index: number; start: number; end: number; duration: number; audio: boolean; fadeIn: number; fadeOut: number }[] = [];
  for (const [index, clip] of timeline.video!.entries()) {
    if (!clip || typeof clip !== "object") throw new Error(`第 ${index + 1} 个视频片段格式无效`);
    const source = safePath(clip?.source, `第 ${index + 1} 个视频片段`);
    let info: Awaited<ReturnType<VideoJob["probe"]>>;
    try { info = await job.probe(source); }
    catch { throw new Error(`第 ${index + 1} 个视频片段无法读取：${source}`); }
    const hasVideo = info.streams.some(stream => stream.codec_type === "video" && !stream.disposition?.attached_pic);
    if (!hasVideo) throw new Error(`第 ${index + 1} 个视频片段没有画面：${source}`);
    const total = Number(info.format.duration);
    if (!Number.isFinite(total) || total <= 0) throw new Error(`第 ${index + 1} 个视频片段无法读取时长：${source}`);
    const start = finiteNumber(clip.start, `第 ${index + 1} 个视频片段 start`) ?? 0;
    const end = finiteNumber(clip.end, `第 ${index + 1} 个视频片段 end`) ?? total;
    if (start < 0 || end > total + 0.001 || end <= start) throw new Error(`第 ${index + 1} 个视频片段区间必须在 0–${total.toFixed(2)} 秒内且 end 大于 start`);
    const fadeIn = finiteNumber(clip.fadeIn, `第 ${index + 1} 个视频片段 fadeIn`) ?? 0;
    const fadeOut = finiteNumber(clip.fadeOut, `第 ${index + 1} 个视频片段 fadeOut`) ?? 0;
    if (fadeIn < 0 || fadeOut < 0 || fadeIn + fadeOut > end - start + 0.001) throw new Error(`第 ${index + 1} 个视频片段 fadeIn/fadeOut 不能为负且合计不能超过片段时长`);
    cmd.input(source);
    const audio = info.streams.some(stream => stream.codec_type === "audio");
    videoInputs.push({ index: nextInput++, start, end, duration: end - start, audio, fadeIn, fadeOut });
  }
  const audioTracks: { index: number; start: number; end: number; offset: number; volume: number }[] = [];
  for (const [index, track] of (timeline.audio ?? []).entries()) {
    if (!track || typeof track !== "object") throw new Error(`第 ${index + 1} 条音轨格式无效`);
    const source = safePath(track?.source, `第 ${index + 1} 条音轨`);
    let info: Awaited<ReturnType<VideoJob["probe"]>>;
    try { info = await job.probe(source); }
    catch { throw new Error(`第 ${index + 1} 条音轨无法读取：${source}`); }
    const hasAudio = info.streams.some(stream => stream.codec_type === "audio");
    if (!hasAudio) throw new Error(`第 ${index + 1} 条音轨没有声音：${source}`);
    const available = info.streams.find(stream => stream.codec_type === "audio" && stream.duration !== undefined);
    const total = Number(info.format.duration ?? available?.duration);
    if (!Number.isFinite(total) || total <= 0) throw new Error(`第 ${index + 1} 条音轨无法读取时长：${source}`);
    const start = finiteNumber(track.start, `第 ${index + 1} 条音轨 start`) ?? 0;
    const end = finiteNumber(track.end, `第 ${index + 1} 条音轨 end`) ?? total;
    if (start < 0 || end > total + 0.001 || end <= start) throw new Error(`第 ${index + 1} 条音轨区间必须在 0–${total.toFixed(2)} 秒内且 end 大于 start`);
    const offset = finiteNumber(track.offset, `第 ${index + 1} 条音轨 offset`) ?? 0;
    if (offset < 0) throw new Error(`第 ${index + 1} 条音轨 offset 不能小于 0`);
    const volume = finiteNumber(track.volume, `第 ${index + 1} 条音轨 volume`) ?? 1;
    if (volume < 0 || volume > 5) throw new Error(`第 ${index + 1} 条音轨 volume 需在 0–5 之间`);
    cmd.input(source);
    audioTracks.push({ index: nextInput++, start, end, offset, volume });
  }

  const graph: string[] = [];
  const evenWidth = Math.max(2, width - width % 2), evenHeight = Math.max(2, height - height % 2);
  const sound = audioTracks.length > 0 || videoInputs.some(clip => clip.audio);
  for (const [index, clip] of videoInputs.entries()) {
    const range = `start=${clip.start}:end=${clip.end}`;
    const fades = [
      clip.fadeIn > 0 ? `fade=t=in:st=0:d=${clip.fadeIn}` : "",
      clip.fadeOut > 0 ? `fade=t=out:st=${Math.max(0, clip.duration - clip.fadeOut)}:d=${clip.fadeOut}` : "",
    ].filter(Boolean).join(",");
    graph.push(`[${clip.index}:v:0]trim=${range},setpts=PTS-STARTPTS${fades ? `,${fades}` : ""},${fitSize(evenWidth, evenHeight)},fps=${rate},format=yuv420p[v${index}]`);
    if (sound) graph.push(clip.audio
      ? `[${clip.index}:a:0]atrim=${range},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo${clip.fadeIn > 0 ? `,afade=t=in:st=0:d=${clip.fadeIn}` : ""}${clip.fadeOut > 0 ? `,afade=t=out:st=${Math.max(0, clip.duration - clip.fadeOut)}:d=${clip.fadeOut}` : ""}[a${index}]`
      : `anullsrc=r=48000:cl=stereo,atrim=duration=${clip.duration.toFixed(3)},asetpts=PTS-STARTPTS[a${index}]`);
  }
  graph.push(`${videoInputs.map((_, index) => `[v${index}]${sound ? `[a${index}]` : ""}`).join("")}concat=n=${videoInputs.length}:v=1:a=${Number(sound)}[v]${sound ? "[acat]" : ""}`);
  if (!sound) return job.mp4(cmd, graph, "");
  if (audioTracks.length) {
    for (const [index, track] of audioTracks.entries()) {
      const range = `start=${track.start}:end=${track.end}`;
      graph.push(`[${track.index}:a:0]atrim=${range},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=${track.volume},adelay=${Math.round(track.offset * 1000)}:all=1[at${index}]`);
    }
    graph.push(`[acat]${audioTracks.map((_, index) => `[at${index}]`).join("")}amix=inputs=${audioTracks.length + 1}:duration=first:normalize=0[a]`);
    return job.mp4(cmd, graph, "[a]");
  }
  return job.mp4(cmd, graph, "[acat]");
}

export const runSequence: MediaToolRunner = async (id, context) => {
  if (id !== "timelineCompose") throw new Error("未知的时间线工具");
  return timelineCompose(await prepareJob(sequenceTools.find(item => item.id === id)!, context));
};
