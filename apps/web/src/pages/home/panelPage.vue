<template>
  <div v-if="component" v-show="active">
    <component :is="component" />
  </div>
  <teleport v-if="workspaceTarget" :to="workspaceTarget">
    <main v-for="tab in tabs" v-show="activePanelTab === tab" :key="tab.key" class="panelWorkspace" :aria-label="tab.title">
      <panelScope :workspace="tab.workspace">
        <component :is="tab.component" :ref="(instance: vue.ComponentPublicInstance | Element | null) => bindClose(tab, instance)" v-bind="tab.props"
          :active="activePanelTab === tab" @back="closePanelTab(tab)" />
      </panelScope>
    </main>
  </teleport>
  <workspacePicker ref="picker" hideTrigger />
</template>

<script setup lang="ts">
import * as vue from "vue";
import * as elementPlus from "element-plus";
import "element-plus/theme-chalk/index.css";
import axios from "axios";
import { Zip, ZipPassThrough } from "fflate";
import { panelContextKey, type PanelDirectory, type PanelFiles, type PanelProjectCardProps } from "@toonflow/panel-scaffold/runtime";
import { findNodeModel, useNodeAi, type NodeMediaPrice } from "@toonflow/nodes-scaffold/nodeAi";
import type { ConfirmMediaCost } from "@toonflow/node-shared/useNodeGeneration";
import { getNodeProviderLabel } from "@toonflow/node-shared/groupNodeModels";
import { sumMediaPrices } from "@toonflow/node-shared/useMediaPrice";
import { getQuoteTotal, getVideoRatios } from "@toonflow/providers";
import { pcmToWav } from "@toonflow/node-shared/pcmPreview";
import { createBrowserFfmpeg } from "@toonflow/ffmpeg/browser";
import { runCommand } from "@toonflow/node-shared/mediaCommands";
import { composeVideo, validCompositionPaths } from "@toonflow/node-video/videoCompose";
import { analyzeVideo as runFrameAnalysis } from "@toonflow/node-frame-analysis/videoAnalysis";
import { translate } from "@toonflow/i18n/vue";
import videoPlayer from "@/components/videoPlayer.vue";
import saveFile from "@/lib/saveFile";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { createPluginDB } from "@/lib/pluginDB";
import { currentUser, publicWeb } from "@/stores/multiTenant";
import { usePanelWorkspaces, type PanelTab } from "@/stores/panelWorkspaces";
import { provideWorkspaceProject, type Project } from "@/stores/workspace";
import workspacePicker from "./workspacePicker.vue";
import panelModelPicker from "./panelModelPicker.vue";
import panelPromptInput from "./panelPromptInput.vue";
import type { HomePanel } from "./panels";

const props = defineProps<{ panel: HomePanel; active: boolean; workspaceTarget?: HTMLElement }>();
const emit = defineEmits<{ close: []; back: [] }>();
const { tabs, activePanelTab, openWorkspace, closePanelTab, disposeWorkspaces } = usePanelWorkspaces(props.panel.id, () => emit("back"), boundProject);
const component = vue.shallowRef<vue.Component>();
const { name, revision } = props.panel;
const host = window as typeof window & { toonflowPanels?: Record<string, vue.Component> };
const controller = new AbortController();
const script = document.createElement("script");

const picker = vue.ref<InstanceType<typeof workspacePicker>>();
const owner = currentUser.value?.id;
const db = createPluginDB("panel", name, () => !controller.signal.aborted);
// 只接受本次面板实例签发的对象。插件传回的路径、复制的对象均不能替代已校验的项目。
const projects = new WeakMap<PanelDirectory, Project>();

function checkActive() {
  controller.signal.throwIfAborted();
  if (owner !== currentUser.value?.id) throw new Error("当前账号已变更，请重新打开面板");
}

function boundProject(workspace: PanelDirectory) {
  checkActive();
  const project = projects.get(workspace);
  if (!project) throw new Error("工作目录绑定无效，请在当前面板中重新绑定");
  return project;
}

function exportName(name: string) {
  if (typeof name !== "string" || !name.trim() || /[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|[. ]$/.test(name)
    || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) || new TextEncoder().encode(name).length > 255) {
    throw new Error("请提供有效的导出文件名");
  }
  return name;
}

async function bindDirectory(path: string): Promise<PanelDirectory> {
  checkActive();
  if (typeof path !== "string" || !path.trim()) throw new Error("请提供工作目录");
  const { data } = await axios.get<{ code: number; data?: { directory: string }; message?: string }>("/api/workspaces/check", {
    params: { directory: path }, headers: { "x-toonflow-workspace": "1" }, signal: controller.signal,
  });
  checkActive();
  if (data.code !== 200 || !data.data?.directory) throw new Error(data.message || "工作目录校验失败");
  const directory = data.data.directory;
  const directoryLabel = directory.split(/[\\/]/).filter(Boolean).at(-1) || directory;
  const { list, read, readText, readJson, readTextSnapshot: readSnapshot, write, writeJson, writeTextSnapshot: writeSnapshot, mkdir, acquireUrl } = useWorkspaceFiles(() => {
    checkActive();
    return directory;
  });
  async function readExport(path: string, signal?: AbortSignal) {
    signal?.throwIfAborted();
    const bytes = await read(path);
    checkActive();
    signal?.throwIfAborted();
    return bytes;
  }
  const files = Object.freeze<PanelFiles>({
    list, read, readText, readJson, write, writeJson, mkdir, acquireUrl,
    async readTextSnapshot(path) {
      const snapshot = await readSnapshot(path);
      return { ...snapshot, identity: snapshot.identity ?? snapshot.revision };
    },
    async writeTextSnapshot(path, text, snapshot) {
      return writeSnapshot(path, text, { revision: snapshot.revision, encoding: snapshot.encoding, identity: snapshot.identity });
    },
    saveAs(path, fileName, signal) {
      checkActive();
      signal?.throwIfAborted();
      return saveFile(async () => new Blob([await readExport(path, signal)]), exportName(fileName));
    },
    saveZip(entries, fileName, signal) {
      checkActive();
      signal?.throwIfAborted();
      if (!Array.isArray(entries) || !entries.length || entries.length > 65535) throw new Error("单个 ZIP 需要包含 1 至 65535 个文件");
      const items = entries.map(({ path, name }) => ({ path, name: exportName(name) }));
      if (new Set(items.map(item => item.name.normalize().toLowerCase())).size !== items.length) throw new Error("ZIP 中的文件名不能重复");
      return saveFile(async () => {
        // ACT: 保存接口接收完整 Blob，逐个读取并原样打包，超过 512 MB 需改为流式保存。
        const chunks: Blob[] = [];
        let size = 0;
        const archive = new Zip((error, bytes) => {
          if (error) throw error;
          size += bytes.byteLength;
          if (size > 512 * 1024 * 1024) throw new Error("打包文件超过 512 MB，请分批下载");
          chunks.push(new Blob([bytes]));
        });
        for (const item of items) {
          const bytes = await readExport(item.path, signal);
          const entry = new ZipPassThrough(item.name);
          archive.add(entry);
          entry.push(new Uint8Array(bytes), true);
        }
        archive.end();
        return new Blob(chunks, { type: "application/zip" });
      }, exportName(fileName));
    },
    async writeWav(path, audio, frameCount) {
      checkActive();
      if (!Number.isSafeInteger(frameCount) || frameCount < 1 || frameCount > audio.length) throw new Error("音频截取范围无效");
      const channels = audio.numberOfChannels;
      const samples = new Float32Array(frameCount * channels);
      for (let channel = 0; channel < channels; channel++) {
        const data = audio.getChannelData(channel);
        for (let i = 0; i < frameCount; i++) samples[i * channels + channel] = data[i]!;
      }
      await write(path, pcmToWav(samples.buffer, { sampleRate: audio.sampleRate, channels, format: "f32le" }), true);
    },
  });
  const workspace = Object.freeze({ directory, directoryLabel, files });
  projects.set(workspace, { directory, name: directoryLabel, lastOpenedAt: Date.now() });
  return workspace;
}

const agent = vue.defineAsyncComponent(() => import("@/components/agent/index.vue"));

// ACT: 目标 projectCard/projectLaunchCard 尚未面板化，先用最小内联卡片补齐导出/打开/移除；焦点恢复仍由工作区标签统一处理。
const projectLaunchCard: vue.FunctionalComponent<{ disabled?: boolean; loading?: boolean; createOnly?: boolean; onCreate?: (trigger: HTMLElement) => void; onChoose?: (trigger: HTMLElement) => void }> = props => vue.h("button", {
  type: "button",
  class: "panelLaunchCard",
  disabled: props.disabled || props.loading,
  onClick: (event: MouseEvent) => props.onCreate?.(event.currentTarget as HTMLElement),
}, props.createOnly ? "新建项目" : "新建项目 / 打开已有项目");

const panelProjectCard: vue.FunctionalComponent<PanelProjectCardProps> = card => {
  const directory = card.project.directory;
  const name = (card.project.name || "project").replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f]/g, "_").slice(0, 120) || "project";
  async function exportZip() {
    if (card.disabled) return;
    try {
      await card.beforeExport?.();
      const files = useWorkspaceFiles(directory);
      await saveFile(() => files.exportZip(), `${name}.zip`);
    } catch (error) {
      if (!(error instanceof Error && error.name === "CanceledError")) elementPlus.ElMessage.error(error instanceof Error ? error.message : "导出项目失败");
    }
  }
  async function openFolder() {
    try {
      await useWorkspaceFiles(directory).reveal("");
    } catch (error) {
      elementPlus.ElMessage.error(error instanceof Error ? error.message : "无法打开项目文件夹");
    }
  }
  return vue.h("div", { class: "panelProjectCard" }, [
    vue.h("button", {
      type: "button",
      class: "panelProjectEntry",
      disabled: card.disabled,
      onClick: (event: MouseEvent) => card.onSelect?.(event.currentTarget as HTMLElement),
    }, [card.icon ? vue.h(card.icon) : null, vue.h("span", card.project.name)]),
    vue.h("button", { type: "button", class: "panelProjectAction", disabled: card.disabled, onClick: exportZip }, "导出 ZIP"),
    vue.h("button", { type: "button", class: "panelProjectAction", disabled: card.disabled, onClick: openFolder }, "打开文件夹"),
    vue.h("button", { type: "button", class: "panelProjectAction", disabled: card.disabled, onClick: () => card.onRemove?.() }, "移除"),
  ]);
};
panelProjectCard.inheritAttrs = false;

function bindClose(tab: PanelTab, instance: vue.ComponentPublicInstance | Element | null) {
  const guard = (instance as Pick<PanelTab, "beforeClose"> | null)?.beforeClose;
  tab.beforeClose = typeof guard === "function" ? guard : undefined;
}

async function closeWorkspace(id: string) {
  checkActive();
  const tab = tabs.value.find(item => item.id === id);
  if (tab && !await closePanelTab(tab)) throw new Error("项目未关闭，已保留在列表中");
}

function mediaTotal(prices: readonly (NodeMediaPrice | null)[]) {
  const units = new Set<string>();
  for (const item of prices) {
    if (!item) return;
    const amount = item.totalAmount ?? getQuoteTotal(item.price, item.tips);
    // 供应商可能展示单价或区间，不能把其中第一个数字替换成批次总额。
    if (amount === undefined || getQuoteTotal(item.price) !== amount) return;
    // ACT: 共享合计按十进制小数位数取整，科学计数法的金额只展示明细，避免被舍入为零。
    if (prices.length > 1 && String(amount).includes("e-")) return;
    units.add(item.price.replace(/\d[\d,]*(?:\.\d+)?/, "").trim());
  }
  if (units.size !== 1) return;
  const total = sumMediaPrices(prices);
  if (total && getQuoteTotal(total.price) !== undefined) return total;
}

function providePanel(fixed?: PanelDirectory) {
  const workspace = vue.shallowRef(fixed);
  const ai = useNodeAi();
  const lifetime = new AbortController();
  vue.onScopeDispose(() => lifetime.abort());
  const confirmCost = vue.inject<ConfirmMediaCost | undefined>("confirmMediaCost", undefined);
  const directory = vue.computed(() => workspace.value?.directory);
  const directoryLabel = vue.computed(() => workspace.value?.directoryLabel);
  provideWorkspaceProject(vue.computed(() => workspace.value ? boundProject(workspace.value) : null));
  let selecting = false;

  async function chooseDirectory() {
    if (fixed) throw new Error("当前标签已绑定工作目录，请返回面板选择其他目录");
    if (selecting || controller.signal.aborted) return null;
    selecting = true;
    try {
      const selected = await picker.value?.chooseDirectory();
      if (!selected || controller.signal.aborted) return null;
      workspace.value = await bindDirectory(selected);
      return workspace.value.directory;
    } finally {
      selecting = false;
    }
  }

  function getWorkspaceFiles() {
    checkActive();
    if (!workspace.value) throw new Error("请先选择工作目录");
    return workspace.value.files;
  }

  const conversation = vue.computed(() => {
    if (!directory.value) return;
    if (publicWeb.value && currentUser.value?.role === "user") return;
    return agent;
  });
  vue.provide(panelContextKey, {
    db, openWorkspace, closeWorkspace,
    files: { directory, directoryLabel, chooseDirectory, bindDirectory, getWorkspaceFiles, createDirectory: undefined },
    media: {
      maxSourceBytes: 100 * 1024 * 1024,
      maxComposeClips: 64,
      async analyzeVideo({ source, signal, onProgress }) {
        checkActive();
        if (!source || source.split(/[\\/]/).includes("..") || /^([a-z]:[\\/]|[\\/])/i.test(source)) throw new Error("源视频路径无效");
        const current = workspace.value;
        if (!current) throw new Error("请先选择工作目录");
        const directory = current.directory;
        const outputDir = "assets/frameAnalysis";
        const files = useWorkspaceFiles(directory);
        for (const parent of ["assets", outputDir]) {
          await files.mkdir(parent).catch(error => {
            if ((error as { response?: { data?: { data?: { code?: string } } } })?.response?.data?.data?.code !== "EEXIST") throw error;
          });
        }
        signal.throwIfAborted();
        const ffmpeg = await createBrowserFfmpeg(directory, signal);
        const result = await runFrameAnalysis({
          ffmpeg, workspace: files, source, directory: outputDir,
          method: "adaptive", threshold: 3, minSceneSeconds: 0.6,
          frames: true, clips: false, audio: false,
          signal,
          onProgress: (percent, label) => onProgress?.(percent, label),
        });
        checkActive();
        onProgress?.(100, "拆镜完成");
        return {
          duration: result.duration, width: result.width, height: result.height,
          sourceVideoOffset: result.sourceVideoOffset,
          scenes: result.scenes.map(scene => ({
            index: scene.index, start: scene.start, end: scene.end,
            image: scene.image ?? "",
            samples: scene.image ? [{ path: scene.image, time: scene.start }] : [],
          })),
        };
      },
      async clipVideo({ source, start, end, signal }) {
        checkActive();
        if (!source || source.split(/[\\/]/).includes("..") || /^([a-z]:[\\/]|[\\/])/i.test(source)) throw new Error("源视频路径无效");
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) throw new Error("截取区间无效");
        const current = workspace.value;
        if (!current) throw new Error("请先选择工作目录");
        const directory = current.directory;
        const output = `assets/clips/${crypto.randomUUID()}.mp4`;
        const files = useWorkspaceFiles(directory);
        for (const parent of ["assets", "assets/clips"]) {
          await files.mkdir(parent).catch(error => {
            if ((error as { response?: { data?: { data?: { code?: string } } } })?.response?.data?.data?.code !== "EEXIST") throw error;
          });
        }
        signal.throwIfAborted();
        const ffmpeg = await createBrowserFfmpeg(directory, signal);
        // ACT: 按源时间戳划分半开区间 [start, end)，截取静音参考片段；不足一秒的镜头未做放慢（回报说明）。
        const command = ffmpeg(source)
          .seekInput(start)
          .inputOptions("-copyts", "-start_at_zero")
          .noAudio()
          .outputOptions("-t", String(end - start), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart")
          .output(output);
        await runCommand(command, signal);
        checkActive();
        return { path: output, mimeType: "video/mp4" };
      },
      async composeVideo({ clips, signal, onProgress }) {
        checkActive();
        if (!workspace.value) throw new Error("请先选择工作目录");
        const directory = workspace.value.directory;
        const output = `assets/exports/${crypto.randomUUID()}.mp4`;
        const paths = clips.map(clip => clip?.path);
        if (!validCompositionPaths(paths, output)) throw new Error("请选择当前项目生成的视频片段");
        const files = useWorkspaceFiles(directory);
        for (const parent of ["assets", "assets/exports"]) {
          await files.mkdir(parent).catch(error => {
            if ((error as { response?: { data?: { data?: { code?: string } } } })?.response?.data?.data?.code !== "EEXIST") throw error;
          });
        }
        signal.throwIfAborted();
        const ffmpeg = await createBrowserFfmpeg(directory, signal);
        onProgress?.(0, "检查片段");
        await composeVideo(clips, output, ffmpeg, signal);
        checkActive();
        onProgress?.(100, "合成完成");
        return { path: output, mimeType: "video/mp4" };
      },
    },
    ai: {
      ...ai, getVideoRatios,
      getMediaPriceTotal: prices => mediaTotal(prices)?.price,
      async confirmMediaCost(request, signal, reviewed) {
        checkActive();
        if (!confirmCost) throw new Error("费用提醒尚未就绪，请重新加载页面后再生成");
        const batch = Array.isArray(request) ? request : [request];
        const input = batch[0];
        if (!input || (reviewed && reviewed.length !== batch.length)) throw new Error("生成数量已变更，请重新确认");
        if (batch.some(item => item.directory !== directory.value)) throw new Error("工作目录已变更，请重新确认");
        if (batch.some(item => item.providerId !== input.providerId || item.modelId !== input.modelId ||
          item.mediaType !== input.mediaType)) throw new Error("请分别确认不同模型的生成费用");
        const model = findNodeModel(await ai.getMediaModels(signal), input);
        if (!model || model.type !== input.mediaType) throw new Error("所选模型不可用，请重新选择");
        async function quote(quoteSignal: AbortSignal) {
          const prices: (NodeMediaPrice | null)[] = [];
          for (const [index, item] of batch.entries()) {
            quoteSignal.throwIfAborted();
            const price = model?.supportsPrice ? await ai.getMediaPrice(item, quoteSignal, true) : null;
            const previous = reviewed?.[index];
            if (reviewed && (price?.price !== previous?.price || price?.tips !== previous?.tips ||
              price?.totalAmount !== previous?.totalAmount)) throw new Error("模型报价已变化，请重新询价并确认");
            prices.push(price);
          }
          return prices.length === 1 ? prices[0]! : mediaTotal(prices) ?? null;
        }
        // 用户关闭高额提醒后，仍要核对面板中已确认的报价。整批合并为一次宿主提醒。
        const checked = reviewed ? await quote(signal) : undefined;
        const confirmed = await confirmCost(
          { providerId: input.providerId, providerLabel: getNodeProviderLabel(model) || input.providerId, mediaType: input.mediaType },
          checked === undefined ? quote : () => Promise.resolve(checked),
          signal,
        );
        checkActive();
        return confirmed && !signal.aborted && input.directory === directory.value;
      },
    },
    components: {
      conversation, projectLaunchCard, projectCard: panelProjectCard, videoPlayer,
      modelPicker: panelModelPicker, promptInput: panelPromptInput,
    },
  });
}

providePanel();
// 有绑定的标签各自提供文件、对话和模型生命周期，其他标签继续继承面板入口。
const panelScope = vue.defineComponent({
  props: { workspace: Object as vue.PropType<PanelDirectory> },
  setup(props, { slots }) {
    if (props.workspace) providePanel(props.workspace);
    return () => slots.default?.();
  },
});

function fail(error: unknown) {
  if (controller.signal.aborted) return;
  disposeWorkspaces();
  elementPlus.ElMessage.error(error instanceof Error ? error.message : "无法打开面板");
  emit("close");
}

vue.onErrorCaptured(error => {
  fail(error);
  return false;
});

vue.onMounted(async () => {
  try {
    const response = await fetch(`/api/panels/files?name=${name}&revision=${revision}`, { signal: controller.signal, redirect: "error" });
    if (!response.ok) throw new Error("面板已更新或不可用，请重新打开");
    const bytes = await response.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (Array.from(digest, value => value.toString(16).padStart(2, "0")).join("") !== revision) throw new Error("面板脚本完整性校验失败");
    if (controller.signal.aborted) return;
    Object.assign(host, { toonflowPanelHost: { vue, elementPlus } });
    // 使用刚刚校验过的字节，避免再次请求时版本改变，也适用于单文件网页。
    script.src = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
    script.onload = () => {
      if (controller.signal.aborted) return;
      const panel = host.toonflowPanels?.[name];
      if (!panel || !Object.hasOwn(host.toonflowPanels!, name) || !["object", "function"].includes(typeof panel)) {
        return fail(new Error("面板脚本未导出对应的组件"));
      }
      component.value = panel;
    };
    script.onerror = () => fail(new Error("面板脚本加载失败"));
    document.head.append(script);
  } catch (error) { fail(error); }
});

vue.onUnmounted(() => {
  controller.abort();
  script.remove();
  if (script.src) URL.revokeObjectURL(script.src);
  document.getElementById("toonflowPanel-" + name)?.remove();
  delete host.toonflowPanels?.[name];
});
</script>

<style scoped lang="scss">
.panelWorkspace {
  position: relative;
  height: var(--appContentHeight);
  overflow: auto;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
}
</style>
