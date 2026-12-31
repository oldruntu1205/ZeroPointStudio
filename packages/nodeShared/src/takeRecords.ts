import type { WorkspaceFiles } from "@toonflow/nodes-scaffold/workspaceFiles";

/** ACT: take 元数据 sidecar（assets/<节点ID>/takes/<媒体文件名>.json）。只记生成可得的提示词/模型/参数/参考路径，不记凭据。 */
export type TakeRecordInput = {
  mediaType: "image" | "video" | "audio";
  outputPath: string;
  prompt?: string;
  providerId?: string;
  modelId?: string;
  settings?: Record<string, unknown>;
  referencePaths?: string[];
  /** mediaTake.ts 新版 sidecar 的兼容字段。 */
  params?: Record<string, unknown>;
  references?: string[];
};

export type TakeRecord = TakeRecordInput & { schemaVersion: 1; createdAt: string };

export function takeRecordPath(nodeId: string, outputPath: string) {
  const name = outputPath.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") || "take";
  return `assets/${nodeId}/takes/${name}.json`;
}

const sensitiveKey = /api[-_]?key|token|secret|password|credential|authorization/i;
function cleanValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cleanValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => !sensitiveKey.test(key)).map(([key, item]) => [key, cleanValue(item)]));
  }
  return value;
}

/** 写元数据失败不阻断生成：元数据非必需，已生成结果照常交付。 */
export async function writeTakeRecord(files: WorkspaceFiles, nodeId: string, input: TakeRecordInput) {
  try {
    const directory = `assets/${nodeId}/takes`;
    await files.mkdir(directory).catch((error: { response?: { data?: { data?: { code?: string } } } }) => {
      if (error.response?.data?.data?.code !== "EEXIST") throw error;
    });
    const prompt = input.prompt?.trim().slice(0, 20000);
    const record: TakeRecord = {
      schemaVersion: 1,
      mediaType: input.mediaType,
      outputPath: input.outputPath.replaceAll("\\", "/"),
      ...(prompt ? { prompt } : {}),
      ...(input.providerId ? { providerId: input.providerId } : {}),
      ...(input.modelId ? { modelId: input.modelId } : {}),
      ...(input.settings ? { settings: cleanValue(input.settings) as Record<string, unknown> } : {}),
      ...(input.referencePaths?.length ? { referencePaths: input.referencePaths.slice(0, 64) } : {}),
      createdAt: new Date().toISOString(),
    };
    await files.writeJson(takeRecordPath(nodeId, input.outputPath), record, true);
  } catch { /* 元数据非必需，写失败不影响已生成结果 */ }
}
