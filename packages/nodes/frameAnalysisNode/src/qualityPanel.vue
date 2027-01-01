<template>
  <section class="quality">
    <div class="controls">
      <strong>已复核 {{ reviewed }}/{{ rows.length }} · 提醒 {{ flagged }} · 退回 {{ rejected }}</strong>
      <label><input type="checkbox" v-model="onlyFlags" /> 仅看提醒</label>
      <label class="pick">导入白模镜头表<input type="file" accept=".json" :disabled="reading" @change="load" /></label>
      <button v-if="plan.length" type="button" :disabled="reading" @click="clearPlan">移除计划</button>
      <button type="button" :disabled="reading" @click="download">下载复核 JSON</button>
    </div>
    <small>运动量来自缩小画面的匹配块。整体运动一致也可能是有意摇移；局部差异可能来自演员动作。请回看后判定。更换计划会重置审核，请在关闭报告前下载记录。</small>
    <p role="status" v-if="error">{{ error }}</p>
    <p v-if="plan.length">{{ filename }} · {{ plan.length === rows.length ? "按镜号对照，请确认剪辑顺序一致" : "镜头数量不符，已停用逐镜计划对照" }}</p>
    <div class="list">
      <article v-for="row in shown" :key="row.index">
        <header>
          <button type="button" @click="emit('inspect',row.index)">回看 S{{ row.index }}</button>
          <span>{{ row.start.toFixed(2) }}–{{ row.end.toFixed(2) }} 秒</span>
          <b>{{ row.motion?.kind }}</b>
          <span v-if="row.target">计划 {{ row.target.size }} {{ row.target.direction ? '向'+row.target.direction+'横移' : '' }} · 时长差 {{ row.delta }} 秒</span>
          <span v-if="row.annotation">AI 景别 {{ row.annotation.shotSize }}</span>
        </header>
        <div v-if="row.motion" class="metrics">
          有效采样 {{ row.motion.valid }}/{{ row.motion.samples }} · 时间覆盖 {{ Math.round(row.motion.coverage*100) }}%
          <span v-if="row.motion.scale !== null"> · 画面位移 X {{ row.motion.dx }}% / Y {{ row.motion.dy }}% · 尺度 {{ row.motion.scale }}× · 残差 {{ row.motion.residual }} px</span>
        </div>
        <div v-if="row.motion && row.motion.windows.length>1" class="metrics">镜内分段 · {{ row.motion.windows.map(w=>w.start+"–"+w.end+" 秒 "+w.kind).join(" ｜ ") }}</div>
        <p v-if="row.warnings.length">{{ row.warnings.join("。") }}</p>
        <div class="actions">
          <input type="text" :aria-label="'镜头 '+row.index+' 复核备注'" maxlength="400" placeholder="有提醒或退回时请先填写依据" :value="notes[row.index] || ''" @input="edit(row.index,$event)" />
          <button type="button" :disabled="reading || (!!row.warnings.length && !notes[row.index]?.trim())" @click="decisions[row.index]='通过'">通过</button>
          <button type="button" :disabled="reading || !notes[row.index]?.trim()" @click="decisions[row.index]='退回'">退回</button>
          <strong>{{ decisions[row.index] || '待审' }}</strong>
        </div>
      </article>
      <span v-if="!shown.length">当前筛选无匹配镜头。</span>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from "vue";
import { readPlan, reviewScenes, type PlanShot } from "./motionQuality";
import type { AnalysisResult } from "./videoAnalysis";
const props=defineProps<{result:AnalysisResult}>();
const emit=defineEmits<{inspect:[index:number]}>();
const onlyFlags=ref(false),reading=ref(false),error=ref(""),filename=ref("");
const plan=ref<PlanShot[]>([]);
const notes=ref<Record<number,string>>({}),decisions=ref<Record<number,string>>({});
const rows=computed(()=>{
  const checks=reviewScenes(props.result.scenes,plan.value);
  return props.result.scenes.map((s,i)=>({...s,...checks[i]!}));
});
const shown=computed(()=>onlyFlags.value?rows.value.filter(r=>r.warnings.length):rows.value);
const flagged=computed(()=>rows.value.filter(r=>r.warnings.length).length);
const reviewed=computed(()=>Object.keys(decisions.value).length);
const rejected=computed(()=>Object.values(decisions.value).filter(v=>v==="退回").length);
function edit(i:number,event:Event) {
  notes.value[i]=(event.target as HTMLInputElement).value;
  delete decisions.value[i];
}
function clearPlan() {
  plan.value=[];filename.value="";error.value="";notes.value={};decisions.value={};
}
async function load(event:Event) {
  const input=event.target as HTMLInputElement;
  const file=input.files?.[0];input.value="";
  if(!file || reading.value) return;
  reading.value=true;
  try {
    if(file.size>8*1024*1024) throw Error("镜头表超过 8 MB");
    const parsed=readPlan(JSON.parse(await file.text()));
    clearPlan(); plan.value=parsed; filename.value=file.name;
  } catch(e) { error.value="导入失败，原设置未变。"+(e instanceof Error?e.message:"请检查镜头表"); }
  finally { reading.value=false; }
}
function download() {
  const report={version:1,exportedAt:new Date().toISOString(),manifest:props.result.manifest,
    plan:filename.value,planCount:plan.value.length,reviewed:reviewed.value,rejected:rejected.value,
    scenes:rows.value.map(({index,start,end,motion,target,delta,warnings,annotation})=>({
      index,start,end,motion,target,delta,warnings,shotSize:annotation?.shotSize,
      decision:decisions.value[index]??"待审",note:notes.value[index]??"",
    }))};
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
  a.download="film-review.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
</script>
<style scoped>
.quality{display:grid;gap:10px;overflow-wrap:anywhere}
.controls,header,.actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.controls strong{margin-right:auto}
.list{max-height:44vh;overflow:auto}
article{padding:12px 4px;border-top:1px solid var(--el-border-color)}
p{color:var(--el-color-warning);margin:5px 0}
.metrics,small{color:var(--el-text-color-secondary);font-size:13px;margin:6px 0}
button,.pick,input[type=text]{border:1px solid var(--el-border-color);background:var(--el-fill-color-light);color:inherit;border-radius:6px;padding:5px 9px}
.pick,button:enabled{cursor:pointer}
.pick input{width:1px;opacity:0}
button:disabled{opacity:.5}
.actions input{flex:1;min-width:140px}
</style>
