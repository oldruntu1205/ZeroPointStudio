import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { lstat, mkdir, readFile, readdir, withFileAccess, writeAtomic } from "@toonflow/file";
import { panelNameSchema } from "@toonflow/panel-scaffold/metadata";
import { bindPluginDB, parsePluginData, type PluginDB, type PluginDBKind, type PluginDBTransport, type PluginSnapshot } from "@toonflow/plugin-server/pluginDB";
import conf from "@/utils/conf";

function denied(): never {
  throw Object.assign(new Error("无法访问此插件数据"), { status: 403 });
}

function conflict(): never {
  throw Object.assign(new Error("插件数据已更改，请重新读取后再保存"), { status: 409 });
}

function missing(cause: NodeJS.ErrnoException) {
  if (cause.code !== "ENOENT") throw cause;
}

const revision = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

async function prepareDirectory(root: string, parts: string[]) {
  let path = root;
  for (const part of parts) {
    path = resolve(path, part);
    let info = await lstat(path).catch(missing);
    if (!info) {
      await mkdir(path, { mode: 0o700 }).catch((cause: NodeJS.ErrnoException) => {
        if (cause.code !== "EEXIST") throw cause;
      });
      info = await lstat(path);
    }
    if (!info.isDirectory() || info.isSymbolicLink()) denied();
  }
  return path;
}

export async function preparePluginDB() {
  await prepareDirectory(dirname(conf.path), ["pluginDB"]);
}

// ACT: 阶段①只做单机个人模式，按 data/pluginDB/{kind}/{id}.json 存储；多租户按成员隔离归入 P2-B。
export function pluginDBTransport(kind: PluginDBKind, id: string): PluginDBTransport {
  if (!["node", "panel", "tool", "ext"].includes(kind) || typeof id !== "string" || id.length > 96) denied();
  const pattern = kind === "ext" ? /^ext-[a-z][a-zA-Z0-9]*$/ : /^[a-z][a-zA-Z0-9]*$/;
  if (!pattern.test(id) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(id)) denied();
  if (kind === "panel" && !panelNameSchema.safeParse(id).success) denied();

  const directory = resolve(dirname(conf.path), "pluginDB", kind);
  const file = id + ".json";
  const path = resolve(directory, file);
  const lock = resolve(directory, file.toLowerCase() + ".lock");

  async function snapshot(): Promise<PluginSnapshot> {
    const info = await lstat(path).catch(missing);
    const names = await readdir(directory).catch(missing);
    if (names?.some(name => name !== file && name.toLowerCase() === file.toLowerCase())) denied();
    if (!info) return { value: {}, revision: "" };
    if (!names?.includes(file) || !info.isFile() || info.nlink > 1) denied();
    const bytes = await readFile(path);
    try {
      const value = parsePluginData(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
      return { value, revision: revision(bytes) };
    } catch (cause) {
      throw Object.assign(new Error("插件数据文件内容无效，已停止读写", { cause }), { status: 409 });
    }
  }

  return {
    read() {
      return withFileAccess([lock], "read", async () => snapshot());
    },
    async write(value, expectedRevision) {
      const data = JSON.stringify(parsePluginData(value));
      const save = async () => {
        const current = await snapshot();
        if (expectedRevision !== undefined && current.revision !== expectedRevision) conflict();
        await writeAtomic(path, data, { exclusive: !current.revision }).catch((cause: NodeJS.ErrnoException) => {
          if (cause.code === "EEXIST") conflict();
          throw cause;
        });
      };
      await withFileAccess([lock], "write", async () => {
        await prepareDirectory(dirname(conf.path), ["pluginDB", kind]);
        await save();
      });
      return revision(data);
    },
  };
}

export function createPluginDB(kind: PluginDBKind, id: string): PluginDB {
  return bindPluginDB(pluginDBTransport(kind, id));
}
