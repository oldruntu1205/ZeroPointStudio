// Explicitly local. Never send a depth map to a generic image endpoint.
const origin = "http://127.0.0.1:8188";
const required = ["CheckpointLoaderSimple", "CLIPTextEncode", "LoadImage", "ControlNetLoader",
  "ControlNetApplyAdvanced", "EmptyLatentImage", "KSampler", "VAEDecode", "SaveImage"];
type Info = Record<string, { input?: { required?: Record<string, unknown[]> } }>;
export type DepthJob = {
  checkpoint: string; control: string; prompt: string; strength: number; seed: number;
  width: number; height: number; depth: Blob;
};

export function capabilities(info: Info) {
  const missing = required.filter(key => !info?.[key]?.input?.required);
  if (missing.length) throw Error("ComfyUI 缺少节点 " + missing.join(", "));
  function choices(node: string, key: string): string[] {
    const entry = info[node]?.input?.required?.[key];
    const values = entry?.[0] === "COMBO" ? (entry[1] as { options?: unknown })?.options : entry?.[0];
    return Array.isArray(values) ? values.filter((s): s is string => typeof s === "string" && !!s) : [];
  }
  const checkpoints = choices("CheckpointLoaderSimple","ckpt_name");
  const controls = choices("ControlNetLoader","control_net_name").filter(s => /depth|深度|midas|zoe/i.test(s.split(/[\\/]/).pop() ?? ""));
  if (!checkpoints.length || !controls.length) throw Error("未发现基础模型或名称可识别的 Depth ControlNet，不能启用深度生图");
  if (!choices("KSampler","sampler_name").includes("euler") || !choices("KSampler","scheduler").includes("normal"))
    throw Error("当前 KSampler 不支持 euler / normal");
  return { checkpoints, controls };
}

export function depthGraph(job: DepthJob, image: string) {
  const { checkpoint, control, width, height, seed, prompt, strength } = job;
  return {
    1: { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: checkpoint } },
    2: { class_type: "LoadImage", inputs: { image } },
    3: { class_type: "ControlNetLoader", inputs: { control_net_name: control } },
    4: { class_type: "CLIPTextEncode", inputs: { clip: ["1",1], text: prompt } },
    5: { class_type: "CLIPTextEncode", inputs: { clip: ["1",1], text: "" } },
    6: { class_type: "ControlNetApplyAdvanced", inputs: { positive: ["4",0], negative: ["5",0],
      control_net: ["3",0], image: ["2",0], vae: ["1",2], strength, start_percent: 0, end_percent: 1 } },
    7: { class_type: "EmptyLatentImage", inputs: { width, height, batch_size: 1 } },
    8: { class_type: "KSampler", inputs: { model: ["1",0], positive: ["6",0], negative: ["6",1], latent_image: ["7",0],
      seed, steps: 24, cfg: 6, sampler_name: "euler", scheduler: "normal", denoise: 1 } },
    9: { class_type: "VAEDecode", inputs: { samples: ["8",0], vae: ["1",2] } },
    10: { class_type: "SaveImage", inputs: { images: ["9",0], filename_prefix: "ZeroPointDepth" } },
  };
}

async function request(path: string, signal: AbortSignal, init: RequestInit = {}) {
  signal.throwIfAborted();
  const response = await fetch(origin + path, { ...init, signal, credentials: "omit", redirect: "error", cache: "no-store" });
  if (!response.ok) throw Error("ComfyUI " + path.split("?")[0] + " HTTP " + response.status);
  return response;
}
export async function inspectLocal(signal: AbortSignal) {
  return capabilities(await (await request("/object_info", AbortSignal.any([signal,AbortSignal.timeout(15000)]))).json());
}
function wait(signal: AbortSignal) {
  return new Promise<void>((resolve,reject) => {
    signal.throwIfAborted();
    const cancel = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort",cancel); resolve(); }, 1500);
    signal.addEventListener("abort",cancel,{ once:true });
  });
}

async function checkPNG(blob: Blob) {
  const header = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
  if (blob.type !== "image/png" || header.length !== 24 ||
      ![137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((value,i) => header[i] === value))
    throw Error("无效 PNG 文件");
  const view = new DataView(header.buffer);
  return [view.getUint32(16),view.getUint32(20)] as const;
}

export async function generateLocal(job: DepthJob, parent: AbortSignal, queued: (id: string) => void) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(600000)]);
  if (!job.prompt.trim() || !Number.isSafeInteger(job.seed) || job.seed < 0 || !(job.strength > 0 && job.strength <= 1.5)
    || ![job.width, job.height].every(n => Number.isInteger(n) && n >= 64 && n <= 1920 && n % 8 === 0)
    || job.depth.type !== "image/png" || !job.depth.size) throw Error("请检查提示词、种子、强度、尺寸及深度图");
  const [width,height] = await checkPNG(job.depth);
  if (Math.round(width/8)*8 !== job.width || Math.round(height/8)*8 !== job.height) throw Error("深度图与目标尺寸不匹配");
  const caps = await inspectLocal(signal);
  if (!caps.checkpoints.includes(job.checkpoint) || !caps.controls.includes(job.control)) throw Error("模型列表有变化，请重新检测");
  const data = new FormData();
  const name = "depth-" + crypto.randomUUID() + ".png";
  data.append("image", job.depth, name);
  data.append("type","input");
  const file = await (await request("/upload/image",signal,{ method:"POST", body:data })).json();
  if (file.name !== name || file.subfolder || file.type !== "input") throw Error("深度图上传回执不匹配");
  const ack = await (await request("/prompt",signal,{ method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({ prompt:depthGraph(job,name) }) })).json();
  const id = ack.prompt_id;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw Error("未收到有效任务编号，请先检查本地队列");
  queued(id);
  while (true) {
    const entry = (await (await request("/history/"+id,signal)).json())[id];
    if (entry?.status?.status_str === "error") throw Error("ComfyUI 执行失败，请检查基础模型和深度模型是否配套");
    const image = entry?.outputs?.["10"]?.images?.[0];
    if (image) {
      if (image.type !== "output" || image.subfolder || !/^[\w.-]+\.png$/i.test(image.filename)) throw Error("生成结果文件异常");
      const blob = await (await request("/view?" + new URLSearchParams({filename:image.filename,type:"output"}),signal)).blob();
      const [w,h] = await checkPNG(blob);
      if (w !== job.width || h !== job.height) throw Error("成图尺寸不符合请求");
      return blob;
    }
    if (entry?.status?.completed) throw Error("任务结束但没有输出图");
    await wait(signal);
  }
}
