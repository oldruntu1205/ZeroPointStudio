import { markMessages } from "@toonflow/i18n/vue";
import { IconCheck, IconVolume } from "@tabler/icons-vue";
import type { MediaToolRunner } from "@toonflow/node-shared/mediaTools";
import { numeric, prepareJob, tool, type VideoJob } from "./videoToolJob";

export const qcTools = markMessages([
  tool("成片质检", "videoQualityReport", "成片质检", [
    numeric("blackMinSeconds", "黑帧最短（秒）", 0.5, 0.1, 10, 0.1),
    numeric("freezeMinSeconds", "静帧最短（秒）", 1, 0.5, 30, 0.5),
    numeric("silenceThresholdDb", "静音阈值（dB）", -40, -80, -10, 1),
    numeric("silenceMinSeconds", "静音最短（秒）", 0.5, 0.1, 30, 0.1),
  ], { icon: IconCheck, outputs: [{ mimeType: "application/json", label: "成片质检报告" }] }),
  tool("成片质检", "normalizeLoudness", "响度归一化", [
    numeric("lufs", "目标响度（LUFS）", -14, -30, -8, 1),
    numeric("truePeak", "真峰值上限（dBTP）", -1, -9, -0.1, 0.1),
    numeric("lra", "响度范围（LU）", 11, 1, 30, 1),
  ], { icon: IconVolume, outputs: [{ mimeType: "video/mp4" }] }),
]);

const round = (value: number) => Math.round(value * 1000) / 1000;
const errorText = (error: unknown) => error instanceof Error ? error.message : "检测失败";

function parseRanges(lines: string[], label: "freeze" | "silence", duration: number) {
  const ranges: { start: number; end: number; duration: number }[] = [];
  let start: number | undefined;
  for (const line of lines) {
    const begin = line.match(new RegExp(`${label}_start:\\s*(-?[0-9.]+)`));
    const finish = line.match(new RegExp(`${label}_end:\\s*(-?[0-9.]+)`));
    if (begin) start = Math.max(0, Number(begin[1]));
    if (finish && start !== undefined) {
      const end = Math.min(duration, Math.max(start, Number(finish[1])));
      ranges.push({ start: round(start), end: round(end), duration: round(end - start) });
      start = undefined;
    }
  }
  if (start !== undefined && start < duration) ranges.push({ start: round(start), end: round(duration), duration: round(duration - start) });
  return ranges;
}

function parseBlack(lines: string[]) {
  const ranges: { start: number; end: number; duration: number }[] = [];
  for (const line of lines) {
    const match = line.match(/black_start:\s*([0-9.]+)\s+black_end:\s*([0-9.]+)\s+black_duration:\s*([0-9.]+)/);
    if (match) ranges.push({ start: round(Number(match[1])), end: round(Number(match[2])), duration: round(Number(match[3])) });
  }
  return ranges;
}

function parseLoudness(lines: string[]) {
  const text = lines.join("\n");
  const integrated = text.match(/Integrated loudness:\s*I:\s*(-?[0-9.]+)\s*LUFS/)?.[1]
    ?? [...text.matchAll(/I:\s*(-?[0-9.]+)\s*LUFS/g)].at(-1)?.[1];
  const truePeak = text.match(/True peak:\s*Peak:\s*(-?[0-9.]+)\s*dBFS/)?.[1]
    ?? [...text.matchAll(/Peak:\s*(-?[0-9.]+)\s*dBFS/g)].at(-1)?.[1];
  const lra = text.match(/Loudness range:\s*LRA:\s*([0-9.]+)\s*LU/)?.[1];
  return {
    ...(integrated !== undefined ? { integratedLufs: Number(integrated) } : {}),
    ...(truePeak !== undefined ? { truePeakDbfs: Number(truePeak) } : {}),
    ...(lra !== undefined ? { loudnessRangeLu: Number(lra) } : {}),
  };
}

async function qualityReport(job: VideoJob) {
  const { command, duration, workspace, audio, probe, source, n } = job;
  const media = await probe(source);
  const videoStream = media.streams.find((stream: { codec_type?: string; disposition?: { attached_pic?: number } }) => stream.codec_type === "video" && !stream.disposition?.attached_pic);
  const audioStream = media.streams.find((stream: { codec_type?: string }) => stream.codec_type === "audio");
  const fpsText = String((videoStream as { avg_frame_rate?: string; r_frame_rate?: string } | undefined)?.avg_frame_rate ?? (videoStream as { r_frame_rate?: string } | undefined)?.r_frame_rate ?? "");
  const [fpsNum, fpsDen] = fpsText.split("/").map(Number);
  const fps = fpsNum && fpsDen ? round(fpsNum / fpsDen) : undefined;
  const format = media.format as { duration?: string; bit_rate?: string; size?: string; format_name?: string } | undefined;
  const basic = {
    source,
    duration: round(duration),
    format: format?.format_name ?? "",
    bitRate: Number(format?.bit_rate) || undefined,
    sizeBytes: Number(format?.size) || undefined,
    video: videoStream ? {
      codec: (videoStream as { codec_name?: string; profile?: string; width?: number; height?: number; pix_fmt?: string }).codec_name ?? "",
      profile: (videoStream as { profile?: string }).profile ?? "",
      width: (videoStream as { width?: number }).width ?? 0,
      height: (videoStream as { height?: number }).height ?? 0,
      fps,
      pixelFormat: (videoStream as { pix_fmt?: string }).pix_fmt ?? "",
      bitRate: Number((videoStream as { bit_rate?: string }).bit_rate) || undefined,
    } : null,
    audio: audioStream ? {
      codec: (audioStream as { codec_name?: string }).codec_name ?? "",
      sampleRate: Number((audioStream as { sample_rate?: string }).sample_rate) || undefined,
      channels: (audioStream as { channels?: number }).channels ?? undefined,
      bitRate: Number((audioStream as { bit_rate?: string }).bit_rate) || undefined,
    } : null,
  };

  const errors: Record<string, string> = {};
  let blackLines: string[] = [];
  try {
    const scan = command().noAudio().videoFilters(`blackdetect=d=${n("blackMinSeconds")}:pix_th=0.10`).format("null").output(job.file("qc-black.null"));
    scan.on("stderr", line => blackLines.push(line));
    await job.run(scan);
  } catch (error) { errors.blackFrames = errorText(error); }
  const blackFrames = parseBlack(blackLines);

  let freezeLines: string[] = [];
  try {
    const scan = command().noAudio().videoFilters(`freezedetect=n=0.003:d=${n("freezeMinSeconds")}`).format("null").output(job.file("qc-freeze.null"));
    scan.on("stderr", line => freezeLines.push(line));
    await job.run(scan);
  } catch (error) { errors.freezes = errorText(error); }
  const freezes = parseRanges(freezeLines, "freeze", duration);

  let silenceLines: string[] = [];
  const silences: { start: number; end: number; duration: number }[] = [];
  let loudness: Record<string, number | string> = { skipped: "无音轨" };
  if (audio) {
    try {
      const scan = command().noVideo().audioFilters(`silencedetect=noise=${n("silenceThresholdDb")}dB:d=${n("silenceMinSeconds")}`)
        .outputOptions("-map", `0:${(audio as { index?: number }).index}`).format("null").output(job.file("qc-silence.null"));
      scan.on("stderr", line => silenceLines.push(line));
      await job.run(scan);
      silences.push(...parseRanges(silenceLines, "silence", duration));
    } catch (error) { errors.silences = errorText(error); }
    let loudnessLines: string[] = [];
    try {
      const scan = command().noVideo().audioFilters("ebur128=peak=true:framelog=quiet")
        .outputOptions("-map", `0:${(audio as { index?: number }).index}`).format("null").output(job.file("qc-loudness.null"));
      scan.on("stderr", line => loudnessLines.push(line));
      await job.run(scan);
      loudness = parseLoudness(loudnessLines);
      if (!Object.keys(loudness).length) loudness = { error: "未能从 FFmpeg 输出读取响度，可能当前构建不支持 ebur128" };
    } catch (error) { errors.loudness = errorText(error); loudness = { error: errors.loudness }; }
  }

  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    basic,
    checks: {
      blackFrames: { thresholdSeconds: n("blackMinSeconds"), ranges: blackFrames },
      freezes: { thresholdSeconds: n("freezeMinSeconds"), ranges: freezes },
      silences: audio ? { thresholdDb: n("silenceThresholdDb"), thresholdSeconds: n("silenceMinSeconds"), ranges: silences } : { skipped: "无音轨" },
      loudness,
    },
    summary: {
      blackFrameEvents: blackFrames.length,
      freezeEvents: freezes.length,
      silenceEvents: silences.length,
      errors: Object.keys(errors).length,
    },
    errors,
    limitations: [
      "本报告只做技术性检测（黑帧、静帧、静音、响度与基础参数），不做人脸/角色一致性、台词与口型、字幕错字、越轴或表演等审美与语义判断",
      "检测阈值可在工具参数中调整；命中项与时间码需人工复核",
      "响度采用 EBU R128 指标，平台标准不同以平台为准",
    ],
  };
  const path = job.file("成片质检报告.json");
  await workspace.write(path, JSON.stringify(report, null, 2));
  return [{ path, mimeType: "application/json", label: "成片质检报告" }];
}

export const runQc: MediaToolRunner = async (id, context) => {
  const job = await prepareJob(qcTools.find(item => item.id === id)!, context);
  if (id === "videoQualityReport") return qualityReport(job);
  if (id === "normalizeLoudness") {
    if (!job.audio) throw new Error("当前素材没有音轨");
    const target = job.n("lufs"), peak = job.n("truePeak"), range = job.n("lra");
    return job.mp4(job.command().audioFilters(`loudnorm=I=${target}:TP=${peak}:LRA=${range}`));
  }
  throw new Error("未知的成片质检工具");
};
