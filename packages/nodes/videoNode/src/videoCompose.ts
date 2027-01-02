import type { BrowserFfmpegFactory } from "@toonflow/ffmpeg/browser";
import { probeMedia, runCommand } from "@toonflow/node-shared/mediaCommands";
import { fitSize, videoFrameRate } from "./videoToolJob";

export const maxComposeClips = 64;

/** 面板合成只接受当前项目 assets/videos 下生成的片段，输出固定写入 assets/exports。 */
export function validCompositionPaths(paths: readonly (string | undefined)[], output: string) {
  if (!paths.length || paths.length > maxComposeClips) return false;
  if (!/^assets\/exports\/[^/]+$/.test(output)) return false;
  return paths.every(path => !!path && /^assets\/videos\/[^/]+$/.test(path));
}

/** 按片段实际时长硬切拼接，混合有声/无声片段时补静音，以第一段画幅等比缩放补边。 */
export async function composeVideo(clips: readonly { path: string }[], output: string, ffmpeg: BrowserFfmpegFactory, signal: AbortSignal) {
  if (!clips.length || clips.length > maxComposeClips) throw new Error(`每次可合成 1 至 ${maxComposeClips} 段视频`);
  signal.throwIfAborted();
  const cmd = ffmpeg(clips[0]!.path);
  const inputs: { index: number; duration: number; audio: boolean; videoIndex: number }[] = [];
  let width = 0, height = 0, rate = "30";
  for (const [index, clip] of clips.entries()) {
    if (index > 0) cmd.input(clip.path);
    const data = await probeMedia(ffmpeg, clip.path, signal);
    const video = data.streams.find(stream => stream.codec_type === "video" && !stream.disposition?.attached_pic);
    const audio = data.streams.find(stream => stream.codec_type === "audio");
    if (!video) throw new Error("合成列表中存在没有画面的视频");
    const duration = Number(data.format.duration ?? video.duration);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("无法读取待合成视频的时长");
    if (index === 0) {
      width = Number(video.width) || 0;
      height = Number(video.height) || 0;
      rate = videoFrameRate(video)?.expression ?? "30";
    }
    inputs.push({ index, duration, audio: !!audio, videoIndex: video.index });
  }
  const sound = inputs.some(input => input.audio);
  const resize = fitSize(Math.max(2, width - width % 2), Math.max(2, height - height % 2));
  const graph: string[] = [];
  for (const input of inputs) {
    graph.push(`[${input.index}:${input.videoIndex}]setpts=PTS-STARTPTS,fps=${rate},${resize},format=yuv420p[v${input.index}]`);
    if (sound) {
      graph.push(input.audio
        ? `[${input.index}:a:0]aresample=48000:first_pts=0,aformat=channel_layouts=stereo,apad,atrim=duration=${input.duration},asetpts=PTS-STARTPTS[a${input.index}]`
        : `anullsrc=r=48000:cl=stereo,atrim=duration=${input.duration},asetpts=PTS-STARTPTS[a${input.index}]`);
    }
  }
  graph.push(`${inputs.map(input => `[v${input.index}]${sound ? `[a${input.index}]` : ""}`).join("")}concat=n=${inputs.length}:v=1:a=${Number(sound)}[v]${sound ? "[a]" : ""}`);
  const pad = "pad=ceil(iw/2)*2:ceil(ih/2)*2";
  cmd.complexFilter([...graph, `[v]${pad}[padded]`]).outputOptions("-map", "[padded]");
  if (sound) cmd.outputOptions("-map", "[a]").audioCodec("aac").audioBitrate(192);
  else cmd.noAudio();
  cmd.videoCodec("libx264").outputOptions("-pix_fmt", "yuv420p", "-crf", "19", "-preset", "fast", "-movflags", "+faststart");
  cmd.output(output);
  await runCommand(cmd, signal);
}
