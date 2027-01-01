<template>
  <el-dialog v-model="visible" title="深度生图 · 本机 ComfyUI" width="min(900px, 95vw)" append-to-body
    :close-on-click-modal="false" :before-close="close" @closed="reset">
    <div class="depthForm" @keydown.stop>
      <div class="depthLine">
        <label>镜号 <input type="number" min="1" :max="count" v-model.number="shot" :disabled="pending" @input="reset" /></label>
        <select style="width:auto" aria-label="采样位置" v-model="phase" :disabled="pending" @change="reset"><option>首帧</option><option>中点</option></select>
        <el-button :disabled="pending" @click="prepare(true)">取景并检测模型</el-button>
        <el-button :disabled="pending" @click="prepare(false)">仅取景审片</el-button>
        <small>127.0.0.1:8188</small>
      </div>
      <template v-if="sample">
        <label>导入同镜成图审片（本地 PNG，不上传）<input style="width:100%" type="file" accept="image/png" :disabled="pending" @change="importImage" /></label>
        <div class="depthLine">
          <figure v-for="(url,index) in urls" :key="url"><img :src="url" :alt="titles[index]" /><figcaption>{{ titles[index] }}</figcaption></figure>
        </div>
        <label v-if="sample.motion">视频运镜提示（通过后可随首帧添加到画布，或复制使用）
          <textarea readonly rows="3" :value="sample.motion" />
        </label>
        <FrameReview v-if="result" :key="jobId" :pictures="urls.filter((_, i) => i !== 1)" :depth="sample.depth" :image="result" :wide="sample.wide" :angle="sample.angle" :phase="phase" :task="jobId" :shot="shot" @approved="approved = $event" />
      </template>
      <template v-if="sample && models">
        <label>基础模型<select v-model="checkpoint" :disabled="pending"><option value="">请选择 SD 1.5 或 SDXL</option><option v-for="m in models.checkpoints" :key="m">{{ m }}</option></select></label>
        <label>深度模型<select v-model="control" :disabled="pending"><option value="">请选择匹配的 ControlNet</option><option v-for="m in models.controls" :key="m">{{ m }}</option></select></label>
        <label>提示词<textarea rows="3" v-model="prompt" :disabled="pending" /></label>
        <div class="depthLine">
          <label>强度 <input type="number" min="0.1" max="1.5" step="0.1" v-model.number="strength" :disabled="pending" /></label>
          <label>种子 <input type="number" min="0" v-model.number="seed" :disabled="pending" /></label>
          <span>{{ sample.width }} × {{ sample.height }}</span>
        </div>
        <small>候选模型按文件名筛选，请确认两者配套。确认后仅向本机上传深度图、提示词和参数，生成一张并保存在 ComfyUI。</small>
      </template>
      <div role="status">{{ message }} <span v-if="jobId">任务 {{ jobId }}</span></div>
      <div class="depthLine">
        <el-button v-if="pending" @click="active?.abort()">停止等待</el-button>
        <el-button v-else-if="sample && models" type="primary" :disabled="!checkpoint || !control || !prompt.trim()" @click="generate">确认生成一张</el-button>
        <el-button v-if="result && !pending" :disabled="!approved" @click="save">{{ canvas ? "添加到画布" : "保存成图" }}</el-button>
      </div>
    </div>
  </el-dialog>
</template>
<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from "vue";
import { ElButton, ElDialog } from "element-plus";
import FrameReview from "./frameReview.vue";
import { generateLocal, inspectLocal } from "./comfyDepth";
type Sample = { motion?: string; angle: string; wide: boolean; frame: Blob; depth: Blob; prompt: string; width: number; height: number };
const props = defineProps<{
  count: number; canvas: boolean;
  capture: (shot: number, firstFrame: boolean) => Promise<Sample>;
  deliver: (file: File, shot: number, signal: AbortSignal, motion?: string) => Promise<void>;
}>();
const phase = ref("首帧"), approved = ref(false);
const visible = ref(false), shot = ref(1), seed = ref(42), strength = ref(0.8);
const prompt = ref(""), control = ref(""), checkpoint = ref(""), message = ref(""), jobId = ref("");
const models = shallowRef<Awaited<ReturnType<typeof inspectLocal>>>();
const sample = shallowRef<Sample>(), result = shallowRef<Blob>(), active = shallowRef<AbortController>();
const pending = ref(false), urls = ref<string[]>([]);
const titles = ["白模", "深度图", "生成结果"];
function reset() {
  approved.value = false;
  for (const url of urls.value) URL.revokeObjectURL(url);
  urls.value = []; sample.value = undefined; result.value = undefined; models.value = undefined;
  prompt.value = checkpoint.value = control.value = jobId.value = message.value = "";
}
function close(done: () => void) { if (!pending.value) done(); }
async function run(task: (signal: AbortSignal) => Promise<void>) {
  if (pending.value) return;
  const controller = active.value = new AbortController();
  pending.value = true;
  try { await task(controller.signal); }
  catch (error) {
    message.value = controller.signal.aborted ? "已停止等待，已提交任务仍可能执行，请检查本机队列。" :
      error instanceof TypeError ? "无法连接本机 ComfyUI，请检查服务、端口和跨域设置。重试前请核对队列。" :
      error instanceof Error ? error.message : "深度生图失败";
  } finally { pending.value = false; active.value = undefined; }
}
function prepare(online: boolean) {
  return run(async signal => {
    reset();
    if (!Number.isInteger(shot.value) || shot.value < 1 || shot.value > props.count) throw Error("请选择有效镜号");
    message.value = "检查本机模型与节点…";
    const caps = online ? await inspectLocal(signal) : undefined;
    signal.throwIfAborted();
    const data = await props.capture(shot.value, phase.value === "首帧");
    signal.throwIfAborted();
    models.value = caps; sample.value = data; prompt.value = data.prompt;
    urls.value = [URL.createObjectURL(data.frame), URL.createObjectURL(data.depth)];
    message.value = online ? "请核对机位和模型。" : "请导入同一镜号与采样时刻的 PNG。";
  });
}
function clearResult() {
  approved.value = false;
  result.value = undefined;
  if (urls.value.length > 2) URL.revokeObjectURL(urls.value.pop()!);
  jobId.value = "";
}
function importImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || !sample.value) return;
  return run(async signal => {
    if (file.size > 32 * 1024 * 1024) throw Error("请选择 32 MB 以内的 PNG");
    const header = new DataView(await file.slice(0,24).arrayBuffer());
    if (header.byteLength < 24 || header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a ||
        header.getUint32(16) * header.getUint32(20) > 24000000) throw Error("请选择 2400 万像素以内的 PNG");
    const bitmap = await createImageBitmap(file);
    bitmap.close();
    signal.throwIfAborted();
    clearResult();
    jobId.value = "local-" + crypto.randomUUID();
    result.value = file;
    urls.value.push(URL.createObjectURL(file));
    message.value = "已导入 " + file.name + "，请核对构图。";
  });
}
function generate() {
  return run(async signal => {
    if (!sample.value) return;
    clearResult();
    message.value = "正在检查并提交…";
    const blob = await generateLocal({ ...sample.value, prompt: prompt.value, checkpoint: checkpoint.value,
      control: control.value, seed: seed.value, strength: strength.value }, signal, id => {
      jobId.value = id; message.value = "等待本地出图，停止等待不会取消队列。";
    });
    signal.throwIfAborted();
    const decoded = await createImageBitmap(blob);
    decoded.close();
    signal.throwIfAborted();
    result.value = blob; urls.value.push(URL.createObjectURL(blob)); message.value = "生成完成，请审片。";
  });
}
function save() {
  return run(async signal => {
    if (!result.value || !approved.value) return;
    await props.deliver(new File([result.value], "shot-" + shot.value + "-" + jobId.value + ".png", { type: "image/png" }), shot.value, signal, sample.value?.motion);
    message.value = props.canvas ? "已添加到画布" : "已导出";
  });
}
onBeforeUnmount(() => { active.value?.abort(); reset(); });
defineExpose({ open() { if (!pending.value) { shot.value = 1; phase.value = "首帧"; visible.value = true; } } });
</script>
<style scoped>
.depthForm { display:grid; gap:12px; overflow-wrap:anywhere; max-height:65vh; overflow:auto; }
.depthLine { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
figure { margin:0; flex:1; min-width:110px; text-align:center; }
img { width:100%; height:150px; object-fit:contain; background:#17191d; }
input,select,textarea { border:1px solid var(--el-border-color); background:var(--el-fill-color-light); color:inherit; border-radius:5px; padding:6px; box-sizing:border-box; }
select,textarea { display:block; width:100%; margin-top:4px; }
input { width:90px; }
</style>
