/** 时间线工程导出（EDL / FCPXML / OTIO）：与「按时间线合成成片」共用同一份 JSON 结构。仅导出顺序硬切的视频轨、顺序视频轨与额外音频轨；不含转场、字幕、特效与音量自动化。 */
export type ProjectTimelineClip = { source: string; start: number; end: number; duration: number; audio?: boolean; fps?: number; width?: number; height?: number };
export type ProjectTimelineAudio = { source: string; start: number; end: number; offset: number; volume: number };
export type ProjectTimeline = { name?: string; video: ProjectTimelineClip[]; audio: ProjectTimelineAudio[]; fps: number; width: number; height: number };

const escapeXml = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]!);
const pad = (value: number, length = 2) => String(value).padStart(length, "0");
const framesText = (seconds: number, fps: number) => `${Math.round(seconds * fps)}/${fps}s`;

function timecode(seconds: number, fps: number, hour = 0) {
  const totalFrames = Math.round(seconds * fps) + hour * 3600 * fps;
  const frames = fps | 0;
  return `${pad(Math.floor(totalFrames / frames / 3600))}:${pad(Math.floor(totalFrames / frames / 60) % 60)}:${pad(Math.floor(totalFrames / frames) % 60)}:${pad(totalFrames % frames)}`;
}

function fileUrl(workspaceDirectory: string, relativePath: string) {
  const absolute = `${workspaceDirectory.replace(/[\\/]+$/, "")}/${relativePath.replaceAll("\\", "/")}`.replaceAll("\\", "/");
  return `file:///${encodeURI(absolute.replace(/^\/+/, ""))}`;
}

function reelName(source: string) {
  const base = source.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") ?? "CLIP";
  const clean = base.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8);
  return clean || "AX";
}

/** CMX3600 EDL：视频轨逐段硬切；额外音轨只写注释说明（EDL 内多声道事件因目标软件差异大，不强行生成）。 */
export function createProjectEdl(timeline: ProjectTimeline) {
  const fps = Math.max(1, Math.round(timeline.fps));
  const lines = [`TITLE: ${(timeline.name || "TIMELINE").replace(/\s+/g, " ").slice(0, 70)}`, "FCM: NON-DROP FRAME", ""];
  let record = 0;
  for (const [index, clip] of timeline.video.entries()) {
    const duration = clip.end - clip.start;
    lines.push(`${pad(index + 1, 3)}  ${reelName(clip.source).padEnd(8).slice(0, 8)} V     C        ${timecode(clip.start, fps)} ${timecode(clip.end, fps)} ${timecode(record, fps, 1)} ${timecode(record + duration, fps, 1)}`);
    lines.push(`* FROM CLIP NAME: ${clip.source.split(/[\\/]/).pop()}`);
    record += duration;
  }
  for (const [index, track] of timeline.audio.entries()) {
    lines.push(`* AUDIO TRACK ${index + 1}: ${track.source} source ${timecode(track.start, fps)}-${timecode(track.end, fps)} offset ${track.offset}s volume ${track.volume}`);
  }
  return `${lines.join("\n")}\n`;
}

/** FCPXML：按顺序硬切的视频轨（带素材引用与源入出点）；额外音轨与音量自动化不写入，需在剪辑软件内添加。 */
export function createProjectFcpxml(timeline: ProjectTimeline, workspaceDirectory: string) {
  const fps = Math.max(1, Math.round(timeline.fps));
  const width = Math.max(2, Math.round(timeline.width)), height = Math.max(2, Math.round(timeline.height));
  const assets = new Map<string, { id: string; source: string; duration: number; fps: number; width?: number; height?: number }>();
  const assetId = (source: string, duration: number, fps: number, clip?: ProjectTimelineClip) => {
    const existing = assets.get(source);
    if (existing) { existing.duration = Math.max(existing.duration, duration); return existing; }
    const asset = { id: `r${assets.size + 2}`, source, duration, fps, ...(clip ? { width: clip.width, height: clip.height } : {}) };
    assets.set(source, asset);
    return asset;
  };
  let offset = 0;
  const clips: { ref: string; name: string; offset: number; duration: number; start: number }[] = [];
  for (const clip of timeline.video) {
    const asset = assetId(clip.source, clip.end, fps, { ...clip, source: clip.source });
    const name = clip.source.split(/[\\/]/).pop() ?? "clip";
    clips.push({ ref: asset.id, name, offset, duration: clip.end - clip.start, start: clip.start });
    offset += clip.end - clip.start;
  }
  const frameDuration = `1/${fps}s`;
  const formatId = "r1";
  const formatName = `FFVideoFormat${height}p${Math.round(fps)}`;
  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE fcpxml>`,
    `<fcpxml version="1.10">`,
    `  <resources>`,
    `    <format id="${formatId}" name="${formatName}" frameDuration="${frameDuration}" width="${width}" height="${height}"/>`,
    ...[...assets.values()].map(asset => `    <asset id="${asset.id}" name="${escapeXml(asset.source.split(/[\\/]/).pop() ?? "clip")}" start="0s" duration="${framesText(asset.duration, fps)}" hasVideo="1" format="${formatId}"><media-rep kind="original-media" src="${escapeXml(fileUrl(workspaceDirectory, asset.source))}"/></asset>`),
    `  </resources>`,
    `  <library>`,
    `    <event name="${escapeXml(timeline.name || "Timeline")}">`,
    `      <project name="${escapeXml(timeline.name || "Timeline")}">`,
    `        <sequence format="${formatId}" duration="${framesText(offset, fps)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">`,
    `          <spine>`,
    ...clips.map(clip => `            <asset-clip ref="${clip.ref}" offset="${framesText(clip.offset, fps)}" name="${escapeXml(clip.name)}" duration="${framesText(clip.duration, fps)}" start="${framesText(clip.start, fps)}"/>`),
    `          </spine>`,
    `        </sequence>`,
    `      </project>`,
    `    </event>`,
    `  </library>`,
    `</fcpxml>`,
    "",
  ];
  return lines.join("\n");
}

/** OpenTimelineIO JSON：视频轨（顺序硬切）+ 音频轨（Gap 定位、源入出点、音量写 metadata）。 */
export function createProjectOtio(timeline: ProjectTimeline, workspaceDirectory: string) {
  const fps = Math.max(1, Math.round(timeline.fps));
  const rate = fps;
  const rational = (seconds: number) => ({ OTIO_SCHEMA: "RationalTime.1", rate, value: Math.round(seconds * rate) });
  const timeRange = (start: number, duration: number) => ({ OTIO_SCHEMA: "TimeRange.1", start_time: rational(start), duration: rational(duration) });
  const reference = (source: string, total: number) => ({
    OTIO_SCHEMA: "ExternalReference.1",
    target_url: fileUrl(workspaceDirectory, source),
    available_range: timeRange(0, total),
    metadata: {},
  });
  const clips: unknown[] = [];
  for (const [index, clip] of timeline.video.entries()) {
    const duration = clip.end - clip.start;
    clips.push({
      OTIO_SCHEMA: "Clip.1",
      name: clip.source.split(/[\\/]/).pop() ?? `clip${index + 1}`,
      source_range: timeRange(clip.start, duration),
      media_reference: reference(clip.source, clip.end),
      metadata: { toonflow: { order: index + 1 } },
    });
  }
  const tracks: unknown[] = [
    { OTIO_SCHEMA: "Track.1", name: "V1", kind: "Video", children: clips, metadata: {} },
  ];
  for (const [index, track] of timeline.audio.entries()) {
    const children: unknown[] = [];
    if (track.offset > 0) children.push({ OTIO_SCHEMA: "Gap.1", name: `offset ${track.offset}s`, source_range: timeRange(0, track.offset), metadata: {} });
    children.push({
      OTIO_SCHEMA: "Clip.1",
      name: track.source.split(/[\\/]/).pop() ?? `audio${index + 1}`,
      source_range: timeRange(track.start, track.end - track.start),
      media_reference: reference(track.source, track.end),
      metadata: { toonflow: { volume: track.volume, offset: track.offset } },
    });
    tracks.push({ OTIO_SCHEMA: "Track.1", name: `A${index + 1}`, kind: "Audio", children, metadata: {} });
  }
  const timelineValue = {
    OTIO_SCHEMA: "Timeline.1",
    name: timeline.name || "Timeline",
    tracks: { OTIO_SCHEMA: "Stack.1", name: "tracks", children: tracks, metadata: {} },
    global_start_time: rational(0),
    metadata: { toonflow: { format: `${timeline.width}x${timeline.height}`, fps } },
  };
  return JSON.stringify(timelineValue, null, 2);
}

export type ProjectProbe = (path: string) => Promise<{
  format?: { duration?: string };
  streams: { codec_type?: string; disposition?: { attached_pic?: number }; width?: number; height?: number; avg_frame_rate?: string; r_frame_rate?: string }[];
}>;

const safeSource = (value: unknown, label: string) => {
  if (typeof value !== "string" || !value.trim() || value.length > 1024 || /[\x00-\x1f]/.test(value) || /^(?:[\\/]|[a-z][a-z\d+.-]*:)/i.test(value) || value.split(/[\\/]/).includes("..")) {
    throw new Error(`${label}必须是工作区内的相对路径`);
  }
  return value.replaceAll("\\", "/");
};
const numberField = (value: unknown, label: string) => {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label}必须是有效数字`);
  return value;
};

/** 解析「按时间线合成成片」同一 JSON，并用宿主 ffprobe 解析源素材时长/帧率/分辨率。 */
export async function buildProjectTimeline(text: string, probe: ProjectProbe, nameOverride?: string): Promise<ProjectTimeline> {
  if (!text.trim()) throw new Error("请填写时间线 JSON：至少包含 video 片段数组");
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("时间线 JSON 格式无效"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("时间线必须是一个 JSON 对象");
  const input = parsed as { video?: unknown; audio?: unknown; name?: unknown };
  if (!Array.isArray(input.video) || !input.video.length) throw new Error("时间线至少需要一个 video 片段");
  if (input.video.length > 240) throw new Error("时间线一次最多导出 240 个视频片段");
  if (input.audio !== undefined && !Array.isArray(input.audio)) throw new Error("audio 必须是音轨数组");
  if (Array.isArray(input.audio) && input.audio.length > 64) throw new Error("额外音轨一次最多 64 条");
  const video: ProjectTimelineClip[] = [];
  let fps = 0, width = 0, height = 0;
  for (const [index, raw] of input.video.entries()) {
    if (!raw || typeof raw !== "object") throw new Error(`第 ${index + 1} 个视频片段格式无效`);
    const clip = raw as { source?: unknown; start?: unknown; end?: unknown };
    const source = safeSource(clip.source, `第 ${index + 1} 个视频片段`);
    let info: Awaited<ReturnType<ProjectProbe>>;
    try { info = await probe(source); } catch { throw new Error(`第 ${index + 1} 个视频片段无法读取：${source}`); }
    const stream = info.streams.find(item => item.codec_type === "video" && !item.disposition?.attached_pic);
    if (!stream) throw new Error(`第 ${index + 1} 个视频片段没有画面：${source}`);
    const total = Number(info.format?.duration);
    if (!Number.isFinite(total) || total <= 0) throw new Error(`第 ${index + 1} 个视频片段无法读取时长：${source}`);
    const start = numberField(clip.start, `第 ${index + 1} 个视频片段 start`) ?? 0;
    const end = numberField(clip.end, `第 ${index + 1} 个视频片段 end`) ?? total;
    if (start < 0 || end > total + 0.001 || end <= start) throw new Error(`第 ${index + 1} 个视频片段区间必须在 0–${total.toFixed(2)} 秒内且 end 大于 start`);
    const rateText = String(stream.avg_frame_rate ?? stream.r_frame_rate ?? "");
    const [numerator, denominator] = rateText.split("/").map(Number);
    const clipFps = numerator && denominator ? Math.round(numerator / denominator) : 30;
    if (!fps && clipFps > 0 && clipFps <= 120) fps = clipFps;
    if (!width && stream.width && stream.height) { width = stream.width; height = stream.height; }
    video.push({ source, start, end, duration: end - start, audio: info.streams.some(item => item.codec_type === "audio"), fps: clipFps, width: stream.width, height: stream.height });
  }
  const audio: ProjectTimelineAudio[] = [];
  for (const [index, raw] of (Array.isArray(input.audio) ? input.audio : []).entries()) {
    if (!raw || typeof raw !== "object") throw new Error(`第 ${index + 1} 条音轨格式无效`);
    const track = raw as { source?: unknown; start?: unknown; end?: unknown; offset?: unknown; volume?: unknown };
    const source = safeSource(track.source, `第 ${index + 1} 条音轨`);
    let info: Awaited<ReturnType<ProjectProbe>>;
    try { info = await probe(source); } catch { throw new Error(`第 ${index + 1} 条音轨无法读取：${source}`); }
    if (!info.streams.some(item => item.codec_type === "audio")) throw new Error(`第 ${index + 1} 条音轨没有声音：${source}`);
    const total = Number(info.format?.duration);
    if (!Number.isFinite(total) || total <= 0) throw new Error(`第 ${index + 1} 条音轨无法读取时长：${source}`);
    const start = numberField(track.start, `第 ${index + 1} 条音轨 start`) ?? 0;
    const end = numberField(track.end, `第 ${index + 1} 条音轨 end`) ?? total;
    if (start < 0 || end > total + 0.001 || end <= start) throw new Error(`第 ${index + 1} 条音轨区间必须在 0–${total.toFixed(2)} 秒内且 end 大于 start`);
    const offset = numberField(track.offset, `第 ${index + 1} 条音轨 offset`) ?? 0;
    const volume = numberField(track.volume, `第 ${index + 1} 条音轨 volume`) ?? 1;
    if (offset < 0) throw new Error(`第 ${index + 1} 条音轨 offset 不能小于 0`);
    if (volume < 0 || volume > 5) throw new Error(`第 ${index + 1} 条音轨 volume 需在 0–5 之间`);
    audio.push({ source, start, end, offset, volume });
  }
  return {
    name: nameOverride || (typeof input.name === "string" && input.name.trim() ? input.name.trim().slice(0, 80) : "Timeline"),
    video, audio,
    fps: fps || 30,
    width: width || 1920,
    height: height || 1080,
  };
}
