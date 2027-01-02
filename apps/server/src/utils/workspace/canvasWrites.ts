import { lstat, readFile } from "@toonflow/file";
import type { Request } from "express";
import { createHash } from "node:crypto";
import { relative, sep } from "node:path";
import { resolveWorkspace } from "@/utils/workspace";
import { lockWorkspaceFiles, resolveWorkspacePath, writeWorkspaceFile } from "./files";

const hash = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex");

// ACT: 单机个人模式的画布协作提交。多租户的 SQL 回执/跨实例合并随多租户开放后再补（目标缺 multi-tenant-scaffold）。
export async function commitCanvas(req: Request, project: string, canvas: string, _operationId: string, _identity: string, delta: unknown,
  apply: (document: unknown) => unknown): Promise<{ before: string; revision: string; duplicate: boolean }> {
  const directory = await resolveWorkspace(req, project);
  const { path } = await resolveWorkspacePath(directory, canvas);
  const file = relative(directory, path).split(sep).join("/");
  if (file !== canvas || file.includes("\\") || !/\.json$/i.test(file) || !(await lstat(path)).isFile()) {
    throw Object.assign(new Error("请选择项目中的画布文件"), { status: 400 });
  }
  const release = lockWorkspaceFiles([path]);
  try {
    const current = await readFile(path);
    const before = hash(current);
    let document: unknown;
    try { document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(current)); }
    catch { throw Object.assign(new Error("画布文件格式无效，未覆盖原文件"), { status: 409, code: "ECANVAS" }); }
    const content = Buffer.from(`${JSON.stringify(apply(document), null, 2)}\n`);
    const revision = hash(content);
    if (revision !== before) await writeWorkspaceFile(path, content);
    return { before, revision, duplicate: false };
  } finally { release(); }
}
