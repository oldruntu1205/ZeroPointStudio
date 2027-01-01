<template>
  <section class="review" aria-label="构图复核">
    <strong>{{ phase }} · 轮廓匹配 {{ metric(report?.score) }}</strong>
    <span v-if="report">{{ ["前景","中景","背景"].map((name,i)=>name+" "+metric(report?.layers[i])).join("　") }}</span>
    <small>分数表示深度边缘在成图同位置的匹配率。分层沿用白模深度，纹理或光影会影响得分。缺少证据时显示“待核”。</small>
    <p v-if="error">{{ error }}</p>
    <ul v-if="warnings.length"><li v-for="item in warnings" :key="item">{{ item }}</li></ul>
    <span>在两图上各拖框一次，框住同一主体的可见范围。可重新拖框修正。</span>
    <div class="pair">
      <figure v-for="(url,i) in pictures" :key="url">
        <div class="mark" @pointerdown="begin($event,i)" @pointermove="move($event,i)" @pointerup="end($event,i)" @pointercancel="cancel">
          <img :src="url" :alt="i?'成图':'白模'" draggable="false"/>
          <div v-if="boxes[i]" class="box" :style="styleOf(boxes[i])"></div>
        </div>
        <figcaption>{{ i ? "成图" : "白模" }} · {{ boxes[i] ? pct(boxes[i]?.h ?? 0) : "未框选" }}</figcaption>
      </figure>
    </div>
    <span v-if="measurement">主体中心偏移　向右 {{ pct(measurement.dx) }}　向下 {{ pct(measurement.dy) }}</span>
    <label><input v-model="skip" type="checkbox" @change="clearBoxes"/> 无可比主体或无法框选（需备注）</label>
    <label>白模机位 {{ angle }} · 成图机位
      <select v-model="observed"><option value="">请人工判读</option><option v-for="a in ['平视','仰拍','俯拍','顶拍','不确定']" :key="a">{{ a }}</option></select>
    </label>
    <label>纵深关系
      <select v-model="layers"><option value="">请人工判读</option><option>保留</option><option>明显改变</option><option>不确定</option></select>
    </label>
    <textarea v-model="note" rows="2" maxlength="500" placeholder="异常、缺少证据或跳过框选时，请说明判断依据"></textarea>
    <div class="actions">
      <button type="button" @click="decision='退回'">退回复核</button>
      <button type="button" :disabled="!ready" @click="decision='通过'">人工通过</button>
      <button type="button" :disabled="!decision" @click="download">下载审片记录</button>
      <strong role="status">{{ decision || "待审核" }}</strong>
    </div>
    <small v-if="!ready">请完成框选或勾选跳过，判读机位和纵深。有异常或证据不足时请补充备注。</small>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, shallowRef, watch, onMounted } from "vue";
import { compareSubject, reviewImages, type Box } from "./frameReview";
const props=defineProps<{ pictures:string[]; depth:Blob; image:Blob; wide:boolean; phase:string; angle:string; task:string; shot:number }>();
const emit=defineEmits<{ approved:[value:boolean] }>();
const boxes=ref<(Box|null)[]>([null,null]), skip=ref(false);
const observed=ref(""), layers=ref(""), note=ref(""), decision=ref(""), error=ref("");
const report=shallowRef<Awaited<ReturnType<typeof reviewImages>>>();
const pct=(n:number)=>(100*n).toFixed(1)+"%";
const metric=(n?:number|null)=>n==null?"待核":n+"%";
const styleOf=(b?:Box|null)=>b ? {left:pct(b.x),top:pct(b.y),width:pct(b.w),height:pct(b.h)} : {};
let drag:{id:number;i:number;x:number;y:number}|undefined;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function point(e:PointerEvent) {
  const r=(e.currentTarget as HTMLElement).getBoundingClientRect();
  return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)};
}
function begin(e:PointerEvent,i:number) {
  if(e.button!==0 || drag) return;
  skip.value=false;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  drag={id:e.pointerId,i,...point(e)}; boxes.value[i]=null; decision.value="";
}
function move(e:PointerEvent,i:number) {
  if(!drag || drag.id!==e.pointerId || i!==drag.i) return;
  const p=point(e), w=Math.abs(p.x-drag.x),h=Math.abs(p.y-drag.y);
  boxes.value[i]=w>=0.01 && h>=0.01 ? {x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w,h}:null;
}
function end(e:PointerEvent,i:number) { if(drag?.id===e.pointerId){ move(e,i); drag=undefined; } }
function cancel() { if(drag) boxes.value[drag.i]=null; drag=undefined; }
function clearBoxes() { boxes.value=[null,null]; }
const measurement=computed(()=> {
  const [a,b]=boxes.value;
  return a && b && !skip.value ? compareSubject(a,b,props.wide) : null;
});
const warnings=computed(()=>{
  const out=[...(report.value?.warnings??[]),...(measurement.value?.warnings??[])];
  if(observed.value && observed.value!==props.angle.split("·")[0]) out.push("机位与白模不一致或无法确认，请核对视平线。");
  if(layers.value && layers.value!=="保留") out.push("请检查前景遮挡和背景纵深关系。");
  return out;
});
const ready=computed(()=>!!((report.value || error.value) && observed.value && layers.value && (measurement.value || skip.value)
  && (!(skip.value || warnings.value.length || error.value || report.value?.layers.includes(null)) || note.value.trim())));
watch([boxes,skip,observed,layers,note,report,error],()=>{ decision.value=""; },{deep:true,flush:"sync"});
watch(decision,v=>emit("approved",v==="通过" && ready.value),{flush:"sync"});
onMounted(async()=>{
  try { report.value=await reviewImages(props.depth,props.image); }
  catch(e) { error.value=e instanceof Error?e.message:"无法自动对照，请人工复核"; }
});
function download() {
  const data={version:1,task:props.task,shot:props.shot,phase:props.phase,exportedAt:new Date().toISOString(),
    referenceAngle:props.angle,observedAngle:observed.value,depthReview:layers.value,edgeReview:report.value,error:error.value,
    boxes:boxes.value,skipped:skip.value,measurement:measurement.value,warnings:warnings.value,note:note.value,decision:decision.value};
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  a.download="review-"+props.shot+"-"+props.task+".json"; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
</script>
<style scoped>
.review{display:grid;gap:9px;padding:12px;border:1px solid var(--el-border-color);border-radius:8px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:center}
figure,ul,p{margin:0}
.mark{position:relative;cursor:crosshair;touch-action:none;user-select:none}
img{width:100%;display:block;pointer-events:none}
.box{position:absolute;box-shadow:inset 0 0 0 2px #20e8cf;pointer-events:none;background:#20e8cf23}
.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
button,select,textarea{color:inherit;background:var(--el-fill-color-light);padding:6px;border:1px solid var(--el-border-color);border-radius:5px}
button:disabled{opacity:.45}button:enabled{cursor:pointer}
ul,p{color:var(--el-color-warning)}
</style>
