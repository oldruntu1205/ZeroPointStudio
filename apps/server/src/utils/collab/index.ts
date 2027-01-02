import { randomUUID, timingSafeEqual } from "node:crypto";
import { hostname, userInfo } from "node:os";
import type { Request } from "express";
import * as pageEvents from "@/utils/pageEvents";
import { isEnabled } from "@/utils/multiTenant/mode";
import { isLocalWorkspaceRequest, resolveWorkspace } from "@/utils/workspace";
import { commitCanvas } from "@/utils/workspace/canvasWrites";
import { applyDelta, type CanvasDelta } from "./delta";

export { canvasDelta } from "./delta";

// ACT: 本机协作只经同一服务进程内的页面事件流（SSE）与本地接口收发：不监听跨机端口、不写协作名片、不主动发现或拨号对端。
type Stream = { page: pageEvents.PageStream; clients: Set<string> };
type Subscriber = { stream: Stream; key: string; token: string };
type Room = { directory: string; clients: Map<string, Subscriber>; idle?: ReturnType<typeof setTimeout> };

const peerName = (() => {
  try { return userInfo().username || hostname(); } catch { return hostname(); }
})();
const rooms = new Map<string, Room>();
const clients = new Map<string, Room>();
const streams = new Map<string, Stream>();
const commits = new Map<string, ReturnType<typeof commitCanvas>>();

function write({ stream, key }: Subscriber, event: object) {
  stream.page.send("collab", { ...event, key });
}

function emit(room: Room, event: object, except?: string) {
  for (const [id, subscriber] of room.clients) if (id !== except) write(subscriber, event);
}

function sameToken(expected: string, actual: string) {
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

function openRoom(directory: string) {
  const room: Room = { directory, clients: new Map() };
  rooms.set(directory, room);
  return room;
}

function closeRoom(room: Room) {
  if (rooms.get(room.directory) !== room) return;
  rooms.delete(room.directory);
  clearTimeout(room.idle);
  // 只有打开房间失败时，同时加入的页面还在里面；告诉它房间已关闭，由页面稍后重新加入。事件流是页面共用的，不能结束。
  for (const [client, subscriber] of room.clients) {
    subscriber.stream.clients.delete(client);
    write(subscriber, { type: "closed" });
  }
  room.clients.clear();
  for (const [client, value] of clients) if (value === room) clients.delete(client);
}

function removeClient(room: Room, client: string, immediate: boolean) {
  const subscriber = room.clients.get(client);
  if (!subscriber) return;
  room.clients.delete(client);
  subscriber.stream.clients.delete(client);
  // 窗口离开或断线后作废私有凭据，并清理公开编号的索引；其他窗口不能再用该编号或旧凭据代它操作。
  clients.delete(client);
  // 本机窗口以页面连接编号作为对端标识，离开后其他窗口据此清掉它的在线状态和光标。
  emit(room, { type: "leave", peer: client, client, graceful: true });
  if (!room.clients.size) {
    // ACT: 主动离开立即关闭房间；连接意外断开时保留 5 秒，等待页面重连。
    if (immediate) closeRoom(room);
    else room.idle = setTimeout(() => closeRoom(room), 5000);
  }
}

// 单机在第一次加入时登记。断开只清理这个页面的连接。
export function attachStream(id: string) {
  const existing = streams.get(id);
  if (existing) return existing;
  const stream: Stream = { page: pageEvents.get(id), clients: new Set() };
  streams.set(id, stream);
  stream.page.onClose(() => {
    streams.delete(id);
    for (const client of [...stream.clients]) {
      const room = clients.get(client);
      if (room) removeClient(room, client, false);
    }
  });
  return stream;
}

function assertAccess(req: Request) {
  // ACT: 多租户成员隔离依赖 SQL 回执（multi-tenant-scaffold），发布里门控「正在开发」尚未开放；
  // 开启多租户时暂不提供实时协作，待成员隔离落地后再接入。
  if (isEnabled()) throw Object.assign(new Error("多人协作需多租户开放后启用"), { status: 403 });
  if (!isLocalWorkspaceRequest(req)) throw Object.assign(new Error("多人协同仅支持本机打开的项目"), { status: 403 });
}

export async function joinRoom(req: Request, streamId: string, reference: string, key: string) {
  assertAccess(req);
  const stream = attachStream(streamId);
  const directory = await resolveWorkspace(req, reference);
  if (stream.page.closed) return;
  const room = rooms.get(directory) ?? openRoom(directory);
  if (rooms.get(directory) !== room) throw Object.assign(new Error("协同连接已断开，请等待重新连接"), { status: 409 });
  clearTimeout(room.idle);
  const client = randomUUID();
  // 公开的 client 编号用于在线状态与消息归属，私有 token 只发给加入的这个窗口，作为 send/commit/leave 的凭据。
  const token = randomUUID();
  const subscriber = { stream, key, token };
  room.clients.set(client, subscriber);
  clients.set(client, room);
  stream.clients.add(client);
  write(subscriber, { type: "hello", client, peer: client, name: peerName, token });
  // 本机同一项目下的其他窗口作为对端：新加入的窗口请求已有窗口的快照，已有窗口据此感知新窗口并补发未同步的修改。
  for (const [id, other] of room.clients) {
    if (id === client) continue;
    write(subscriber, { type: "join", peer: id, name: peerName, older: true });
    write(other, { type: "join", peer: client, name: peerName, older: false });
  }
  // 打开房间期间事件流已经断开，按断线处理。
  if (stream.page.closed) removeClient(room, client, false);
}

// 页面关闭或切换项目时调用，对方据此区分正常离开与断线。卸载页面的请求可能晚于事件流断开，
// 因此页面编号保留到房间关闭；房间已空时直接关闭，不再等待重连。
export function leaveRoom(req: Request, client: string, token: string) {
  assertAccess(req);
  const room = clients.get(client);
  const subscriber = room?.clients.get(client);
  if (!room || !subscriber) return;
  if (!sameToken(subscriber.token, token)) throw Object.assign(new Error("无法确认协作窗口身份"), { status: 403 });
  removeClient(room, client, true);
}

function roomClosed() {
  return Object.assign(new Error("协同连接已断开，请等待重新连接"), { status: 404, code: "EROOMCLOSED" });
}

function activeClient(req: Request, client: string, token: string) {
  assertAccess(req);
  const room = clients.get(client);
  const subscriber = room?.clients.get(client);
  if (!room || !subscriber) throw roomClosed();
  if (!sameToken(subscriber.token, token)) throw Object.assign(new Error("无法确认协作窗口身份"), { status: 403 });
  return { room, subscriber };
}

type Commit = { directory: string; client: string; token: string; canvas: string; operationId: string; identity: string; delta: CanvasDelta };

export async function commit(req: Request, { directory, client, token, canvas, operationId, identity, delta }: Commit) {
  const { room } = activeClient(req, client, token);
  if (room.directory !== directory) throw Object.assign(new Error("无法确认协作项目"), { status: 403 });
  // ACT: 个人模式无云存储，画布路径按本机文件系统大小写归一，避免同一画布因大小写差异并发写两份。
  const local = process.platform === "win32" || process.platform === "darwin";
  const key = JSON.stringify([directory, local ? canvas.normalize().toLowerCase() : canvas]);
  // 同一画布的落盘和广播一起排队，刷新重建房间也不能越过已开始的提交。
  const previous = commits.get(key) ?? Promise.resolve();
  const pending = previous.catch(() => {}).then(async () => {
    if (!room.clients.has(client)) throw roomClosed();
    const result = await commitCanvas(req, directory, canvas, operationId, identity, delta, document => applyDelta(document, delta));
    const current = rooms.get(directory);
    if (!result.duplicate && result.revision !== result.before && current) {
      emit(current, { type: "commit", canvas, client, operationId, identity, before: result.before, revision: result.revision, delta });
    }
    return result;
  });
  commits.set(key, pending);
  try { return await pending; }
  finally { if (commits.get(key) === pending) commits.delete(key); }
}

export async function sendMessages(req: Request, client: string, token: string, messages: unknown[]) {
  const { room } = activeClient(req, client, token);
  for (const payload of messages) {
    emit(room, { type: "message", peer: client, name: peerName, client, payload }, client);
  }
}
