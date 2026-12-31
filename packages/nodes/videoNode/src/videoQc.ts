import { markMessages } from "@toonflow/i18n/vue";
import { IconCheck, IconVolume } from "@tabler/icons-vue";
import type { MediaToolResult } from "@toonflow/node-shared/mediaTools";
import { numeric, tool, videoFrameRate, type VideoJob, type VideoRunner } from "./videoToolJob";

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

type Range = { start: number; end: number; duration: number };
const round = (value: number) => Math.round(value * 1000) / 1000;
const errorText = (error: unknown) => error instanceof Error ? error.message : "检测失败";

function timecode(seconds: number) {
  const total = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(total / 3600000), minutes = Math.floor(total % 3600000 / 60000);
  const rest = total % 60000, second = Math.floor(rest / 1000), millisecond = rest % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(second).padStart(2, "0")}.${String(millisecond).padStart(3, "0")}`;
}

function parseRanges(lines: string[], label: "freeze" | "silence", duration: number): Range[] {
  const ranges: Range[] = [];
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

function parseBlack(lines: string[]): Range[] {
  const ranges: Range[] = [];
  for (const line of lines) {
    const match = line.match(/black_start:\s*([0-9.]+)\s+black_end:\s*([0-9.]+)\s+black_duration:\s*([0-9.]+)/);
    if (match) ranges.push({ start: round(Number(match[1])), end: round(Number(match[2])), duration: round(Number(match[3])) });
  }
  return ranges;
}

function lastMatch(text: string, pattern: RegExp) {
  return [...text.matchAll(pattern)].at(-1)?.[1];
}

function parseLoudness(lines: string[]) {
  const text = lines.join("\n");
  const number = "(-?(?:[0-9.]+|inf))";
  // 数字或 -inf 原样保留，避免把无法测得或全静音的响度误报成正常值。
  const metric = (raw?: string) => raw === undefined ? undefined : /inf/i.test(raw) ? raw.toLowerCase() : Number(raw);
  const integrated = metric(text.match(new RegExp(`Integrated loudness:\\s*I:\\s*${number}\\s*LUFS`, "i"))?.[1]
    ?? lastMatch(text, new RegExp(`I:\\s*${number}\\s*LUFS`, "gi")));
  const truePeak = metric(text.match(new RegExp(`True peak:\\s*Peak:\\s*${number}\\s*dBFS`, "i"))?.[1]
    ?? lastMatch(text, new RegExp(`Peak:\\s*${number}\\s*dBFS`, "gi")));
  const lra = metric(text.match(new RegExp(`Loudness range:\\s*LRA:\\s*${number}\\s*LU`, "i"))?.[1]
    ?? lastMatch(text, new RegExp(`LRA:\\s*${number}\\s*LU`, "gi")));
  return {
    ...(integrated !== undefined ? { integratedLufs: integrated } : {}),
    ...(truePeak !== undefined ? { truePeakDbfs: truePeak } : {}),
    ...(lra !== undefined ? { loudnessRangeLu: lra } : {}),
  };
}

async function qualityReport(job: VideoJob): Promise<MediaToolResult[]> {
  const { command, duration, workspace, audio, video, width, height, probe, source, n } = job;
  const media = await probe(source);
  const format = media.format as { bit_rate?: string; size?: string; format_name?: string } | undefined;
  const fps = videoFrameRate(video as { avg_frame_rate?: string; r_frame_rate?: string } | undefined)?.fps;
  const basic = {
    source,
    duration: round(duration),
    format: format?.format_name ?? "",
    bitRate: Number(format?.bit_rate) || undefined,
    sizeBytes: Number(format?.size) || undefined,
    video: video ? {
      codec: (video as { codec_name?: string }).codec_name ?? "",
      profile: (video as { profile?: string }).profile ?? "",
      width,
      height,
      aspectRatio: width && height ? Number((width / height).toFixed(4)) : undefined,
      fps: fps !== undefined ? round(fps) : undefined,
      pixelFormat: (video as { pix_fmt?: string }).pix_fmt ?? "",
      bitRate: Number((video as { bit_rate?: string }).bit_rate) || undefined,
    } : null,
    audio: audio ? {
      codec: (audio as { codec_name?: string }).codec_name ?? "",
      sampleRate: Number((audio as { sample_rate?: string }).sample_rate) || undefined,
      channels: (audio as { channels?: number }).channels ?? undefined,
      bitRate: Number((audio as { bit_rate?: string }).bit_rate) || undefined,
    } : null,
  };

  const errors: Record<string, string> = {};
  const skipped: Record<string, string> = {};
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
  const silences: Range[] = [];
  let loudness: Record<string, number | string> = {};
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
      if (!Object.keys(loudness).length) errors.loudness = "未能从 FFmpeg 输出读取响度，可能当前构建不支持 ebur128";
    } catch (error) { errors.loudness = errorText(error); }
  } else {
    skipped.silences = "无音轨";
    skipped.loudness = "无音轨";
  }

  const checks = {
    blackFrames: { status: errors.blackFrames ? "failed" : "checked", thresholdSeconds: n("blackMinSeconds"), ranges: blackFrames,
      ...(errors.blackFrames ? { error: errors.blackFrames } : {}) },
    freezes: { status: errors.freezes ? "failed" : "checked", thresholdSeconds: n("freezeMinSeconds"), ranges: freezes,
      ...(errors.freezes ? { error: errors.freezes } : {}) },
    silences: { status: errors.silences ? "failed" : skipped.silences ? "skipped" : "checked",
      thresholdDb: n("silenceThresholdDb"), thresholdSeconds: n("silenceMinSeconds"), ranges: silences,
      ...(errors.silences ? { error: errors.silences } : {}), ...(skipped.silences ? { reason: skipped.silences } : {}) },
    loudness: { status: errors.loudness ? "failed" : skipped.loudness ? "skipped" : "checked", ...loudness,
      ...(errors.loudness ? { error: errors.loudness } : {}), ...(skipped.loudness ? { reason: skipped.loudness } : {}) },
  };
  const issues = [
    ...blackFrames.map(range => ({ type: "black", label: "黑帧", ...range })),
    ...freezes.map(range => ({ type: "freeze", label: "静帧", ...range })),
    ...silences.map(range => ({ type: "silence", label: "静音", ...range })),
  ].sort((left, right) => left.start - right.start).map(issue => ({
    ...issue, startTimecode: timecode(issue.start), endTimecode: timecode(issue.end),
  }));
  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    basic,
    checks,
    issues,
    summary: {
      blackFrameEvents: blackFrames.length,
      freezeEvents: freezes.length,
      silenceEvents: silences.length,
      issueCount: issues.length,
      failedChecks: Object.keys(errors).length,
      skippedChecks: Object.keys(skipped).length,
    },
    errors,
    skipped,
    limitations: [
      "本报告只做技术性检测（黑帧、静帧、静音、响度与基础参数），不做人脸/角色一致性、台词与口型、字幕错字、越轴或表演等审美与语义判断",
      "检测阈值可在工具参数中调整；命中项与时间码需人工复核",
      "响度采用 EBU R128 指标，平台标准不同以平台为准",
    ],
  };
  const path = job.file("成片质检报告.json");
  await workspace.write(path, JSON.stringify(report, null, 2), true);
  return [{ path, mimeType: "application/json", label: "成片质检报告" }];
}

export const runQc: VideoRunner = async (id, job) => {
  if (id === "videoQualityReport") return qualityReport(job);
  if (id === "normalizeLoudness") {
    if (!job.audio) throw new Error("当前素材没有音轨，无法做响度归一化");
    if (!job.video) throw new Error("当前素材没有视频画面，无法做响度归一化");
    const target = job.n("lufs"), peak = job.n("truePeak"), range = job.n("lra");
    // ACT: 视频流直接复制，只重编码音轨；单遍 loudnorm 为动态归一化，不保证逐样本贴合目标值。
    const cmd = job.command()
      .audioFilters(`loudnorm=I=${target}:TP=${peak}:LRA=${range},aresample=48000`)
      .outputOptions("-map", `0:${job.video.index}`, "-c:v", "copy")
      .outputOptions("-map", `0:${job.audio.index}`, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart");
    return job.output(cmd, "result.mp4", "video/mp4");
  }
  throw new Error("未知的成片质检工具");
};
