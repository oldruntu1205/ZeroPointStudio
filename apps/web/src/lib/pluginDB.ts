import { bindPluginDB, type PluginDBKind, type PluginDBTransport, type PluginSnapshot } from "@toonflow/plugin-server/pluginDB";
import { currentUser } from "@/stores/multiTenant";
import http from "./http";

const meta = document.querySelector<HTMLMetaElement>('meta[name="toonflowPluginHost"]');
const hostKey = meta?.content;
meta?.remove();

// 单机与多租户网页共用服务端传输；单网页 IndexedDB 版本随 P2-B 一并接入。
function serverPluginDB(kind: PluginDBKind, id: string): PluginDBTransport {
  let token: string | undefined;
  async function headers() {
    if (!hostKey) throw new Error("无法确认插件宿主，请重新打开页面");
    token ??= await http<string>({
      method: "POST", url: "/api/pluginDB/bind", data: { kind, id }, headers: { "x-toonflow-plugin-host": hostKey },
    });
    return { "x-toonflow-plugin-db": token };
  }
  return {
    async read() {
      return http<PluginSnapshot>({ method: "GET", url: "/api/pluginDB/read", headers: await headers() });
    },
    async write(value, expectedRevision) {
      return http<string>({ method: "PUT", url: "/api/pluginDB/write", data: { value, expectedRevision }, headers: await headers() });
    },
  };
}

export function createPluginDB(kind: PluginDBKind, id: string, active?: () => boolean) {
  const userId = currentUser.value?.id;
  const transport = serverPluginDB(kind, id);
  function checkActive() {
    if (userId !== currentUser.value?.id || (active && !active())) throw new Error("插件已关闭或当前账号已变更");
  }
  return bindPluginDB({
    async read() {
      checkActive();
      const snapshot = await transport.read();
      checkActive();
      return snapshot;
    },
    write(value, expectedRevision) {
      checkActive();
      return transport.write(value, expectedRevision);
    },
  });
}
