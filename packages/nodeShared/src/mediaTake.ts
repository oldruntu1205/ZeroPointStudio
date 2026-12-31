import type { NodeAudioRequest, NodeImageRequest, NodeVideoRequest } from "@toonflow/nodes-scaffold/nodeAi";
import type { WorkspaceFiles } from "@toonflow/nodes-scaffold/workspaceFiles";
import { takeRecordPath } from "./takeRecords";

export const mediaTakeSchemaVersion = 1;

export type MediaTake = {
  schemaVersion: number;
  outputPath: string;
  mediaType: "image" | "video" | "audio";
  createdAt: string;
  prompt?: string;
  providerId?: string;
  modelId?: string;
  params?: Record<string, unknown>;
  references?: string[];
  nodeId?: string;
  nodeLabel?: string;
  nodeType?: string;
  taskId?: string;
  taskIds?: string[];
};

/** 持久化在生成任务上的最小生成信息，恢复任务时据此补写 sidecar。 */
export type MediaTakeDraft = Pick<MediaTake, "prompt" | "params" | "references">;

type MediaRequest = NodeImageRequest | NodeVideoRequest | NodeAudioRequest;

const paramKeys: Record<MediaTake["mediaType"], readonly string[]> = {
  image: ["size", "ratio"],
  video: ["duration", "resolution", "ratio", "mode", "generateAudio"],
  audio: ["voice", "speed", "volume", "pitch", "language", "format", "sampleRate"],
};
const sensitiveKey = /api[-_]?key|token|secret|password|credential|authorization/i;
const referenceLimit = 64;

function withoutSensitiveFields(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const entries = Object.entries(value).filter(([key]) => !sensitiveKey.test(key));
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function getReferencePath(item: unknown) {
  if (!item || typeof item !== "object" || !("path" in item) || typeof item.path !== "string") return "";
  return item.path.replaceAll("\\", "/");
}

/** 只从本次实际提交的请求提取元数据，不包含密钥、供应商配置或对话内容。 */
export function createMediaTakeDraft(input: MediaRequest, mediaType: MediaTake["mediaType"]): MediaTakeDraft {
  const record = input as unknown as Record<string, unknown>;
  const prompt = typeof record.prompt === "string" && record.prompt.trim() ? record.prompt : undefined;
  const params: Record<string, unknown> = {};
  for (const key of paramKeys[mediaType]) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== "") params[key] = value;
  }
  const other = withoutSensitiveFields(record.other);
  if (other) params.other = other;
  const references = [...new Set([
    ...["images", "videos", "audios"].flatMap(key => (Array.isArray(record[key]) ? (record[key] as unknown[]) : []).map(getReferencePath)),
    ...["firstFrame", "lastFrame"].map(key => getReferencePath(record[key])),
  ].filter(Boolean))].slice(0, referenceLimit);
  return {
    ...(prompt === undefined ? {} : { prompt }),
    ...(Object.keys(params).length ? { params } : {}),
    ...(references.length ? { references } : {}),
  };
}

export function createMediaTake(input: {
  outputPath: string;
  mediaType: MediaTake["mediaType"];
  tasks: readonly { taskId: string; providerId?: string; modelId?: string; take?: MediaTakeDraft }[];
  nodeId?: string;
  nodeLabel?: string;
  nodeType?: string;
}): MediaTake {
  const drafts = input.tasks.map(task => task.take).filter((draft): draft is MediaTakeDraft => !!draft);
  const prompts = [...new Set(drafts.flatMap(draft => (draft.prompt ? [draft.prompt] : [])))];
  const params = drafts.find(draft => draft.params && Object.keys(draft.params).length)?.params;
  const references = [...new Set(drafts.flatMap(draft => draft.references ?? []))];
  const providerId = input.tasks.find(task => task.providerId)?.providerId;
  const modelId = input.tasks.find(task => task.modelId)?.modelId;
  const taskIds = [...new Set(input.tasks.map(task => task.taskId).filter(Boolean))];
  return {
    schemaVersion: mediaTakeSchemaVersion,
    outputPath: input.outputPath.replaceAll("\\", "/"),
    mediaType: input.mediaType,
    createdAt: new Date().toISOString(),
    ...(prompts.length ? { prompt: prompts.join("\n\n") } : {}),
    ...(providerId ? { providerId } : {}),
    ...(modelId ? { modelId } : {}),
    ...(params ? { params } : {}),
    ...(references.length ? { references } : {}),
    ...(input.nodeId ? { nodeId: input.nodeId } : {}),
    ...(input.nodeLabel ? { nodeLabel: input.nodeLabel } : {}),
    ...(input.nodeType ? { nodeType: input.nodeType } : {}),
    ...(taskIds.length === 1 ? { taskId: taskIds[0] } : taskIds.length ? { taskIds } : {}),
  };
}

function getErrorCode(error: unknown) {
  return (error as { response?: { data?: { data?: { code?: string } } } } | null)?.response?.data?.data?.code;
}

/** sidecar 只是历史台账的附加信息，任何失败都静默忽略，不能影响已成功的生成结果。 */
export async function saveMediaTake(files: WorkspaceFiles, nodeId: string, take: MediaTake) {
  try {
    const directory = `assets/${nodeId}/takes`;
    await files.mkdir(directory).catch(error => {
      if (getErrorCode(error) !== "EEXIST") throw error;
    });
    // 节点在生成成功时已写过更完整的记录；恢复补写只新建，不覆盖已有 sidecar。
    await files.writeJson(takeRecordPath(nodeId, take.outputPath), take, true);
  } catch {
    // ACT: 历史 sidecar 失败不重试也不提示；下次生成成功时会重新写入对应文件。
  }
}

const paramLabels: Record<string, string> = {
  size: "尺寸", ratio: "比例", duration: "时长", resolution: "分辨率", mode: "模式", generateAudio: "生成声音",
  voice: "声音", speed: "速度", volume: "音量", pitch: "音调", language: "语言", format: "格式", sampleRate: "采样率",
};

function formatParamValue(value: unknown): string {
  if (typeof value === "boolean") return value ? "是" : "否";
  if (Array.isArray(value)) return value.map(formatParamValue).join("、");
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function getTakeModelText(take: MediaTake) {
  return [take.providerId, take.modelId].filter(Boolean).join(" / ");
}

export function getTakeParamsText(take: MediaTake) {
  return Object.entries(take.params ?? {}).flatMap(([key, value]) => {
    if (key === "other") {
      if (!value || typeof value !== "object" || Array.isArray(value)) return [];
      return Object.entries(value).map(([name, item]) => `${name}: ${formatParamValue(item)}`);
    }
    return [`${paramLabels[key] ?? key}: ${formatParamValue(value)}`];
  }).join(" · ");
}

/** 历史列表用的一行摘要，优先提示词。 */
export function getTakeSummary(take: MediaTake) {
  const prompt = take.prompt?.replace(/\s+/g, " ").trim();
  return prompt || [getTakeModelText(take), getTakeParamsText(take)].filter(Boolean).join(" · ");
}
