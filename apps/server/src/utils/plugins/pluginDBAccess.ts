import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import type { PluginDBKind } from "@toonflow/plugin-server/pluginDB";
import { assertAppRequest, getAppOrigin } from "@/utils/mcp/control";
import { isMobileLinkRequest } from "@/utils/mobileLink";
import { readPanelPackage } from "./panels";
import { pluginDBTransport } from "./pluginDB";

// 单机凭据只在本次服务运行期间有效；多实例部署的共享密钥归入 P2-B。
const secret = randomBytes(32);

function sign(...fields: string[]) {
  return createHmac("sha256", secret).update(JSON.stringify(["toonflow:pluginDB:v1", ...fields])).digest("base64url");
}

function denied(): never {
  throw Object.assign(new Error("插件数据访问凭据无效或插件已停用，请重新打开页面"), { status: 403 });
}

function verify(value: string | undefined, signature: string) {
  if (!value || Buffer.byteLength(value) !== signature.length || !timingSafeEqual(Buffer.from(value), Buffer.from(signature))) denied();
}

export function pageKey() {
  const nonce = randomBytes(24).toString("base64url");
  return nonce + "." + sign("page", nonce);
}

function identity(req: Request) {
  assertAppRequest(req);
  const device = isMobileLinkRequest(req) ? createHash("sha256").update(req.get("x-toonflow-device-token") ?? "").digest("hex") : "";
  return { scope: [getAppOrigin(req), device] };
}

async function enabledRevision(kind: PluginDBKind, id: string) {
  // ACT: 阶段①仅面板接入插件数据；节点、工具、文件扩展的启用校验随对应宿主接入补充。
  if (kind !== "panel") denied();
  return (await readPanelPackage(id))?.details.revision;
}

async function verifiedPlugin(req: Request, kind: PluginDBKind, id: string) {
  const { scope } = identity(req);
  const transport = pluginDBTransport(kind, id);
  const revision = await enabledRevision(kind, id).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code !== "ENOENT") throw cause;
  });
  if (!revision) denied();
  return { transport, signature: sign("plugin", ...scope, kind, id, revision) };
}

export async function issue(req: Request, kind: PluginDBKind, id: string) {
  const [nonce, proof, extra] = (req.get("x-toonflow-plugin-host") ?? "").split(".");
  if (!nonce || extra !== undefined) denied();
  verify(proof, sign("page", nonce));
  const { signature } = await verifiedPlugin(req, kind, id);
  return [kind, id, signature].join(".");
}

export async function access(req: Request) {
  const [kind, id, proof, extra] = (req.get("x-toonflow-plugin-db") ?? "").split(".");
  if (!kind || !id || !proof || extra !== undefined || Object.keys(req.query).length) denied();
  const plugin = await verifiedPlugin(req, kind as PluginDBKind, id);
  verify(proof, plugin.signature);
  return plugin.transport;
}
