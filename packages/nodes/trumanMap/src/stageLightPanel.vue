<template>
  <div class="lightPanel">
    <section class="editSection" aria-label="场景灯光">
      <div class="lightList" role="group" aria-label="灯光列表">
        <button v-for="light in lights" :key="light.id" type="button" :class="{ active: selectedId === light.id }" :disabled="disabled" :aria-pressed="selectedId === light.id" @click="select(light.id)">
          <span class="lightSwatch" :style="{ backgroundColor: light.enabled ? light.color : '#555' }" aria-hidden="true" />
          <span class="lightName">{{ light.name }}</span>
          <button type="button" class="miniButton" :disabled="disabled" :aria-label="light.enabled ? '关闭灯光' : '打开灯光'" @click.stop="toggleEnabled(light)">{{ light.enabled ? '开' : '关' }}</button>
          <button type="button" class="miniButton" :disabled="disabled" aria-label="删除灯光" @click.stop="remove(light.id)">删</button>
        </button>
      </div>
      <button type="button" class="addButton" :disabled="disabled || lights.length >= maxSceneLights" @click="add">添加灯光</button>
      <div class="comparisonRow" role="group" aria-label="灯光预览">
        <button v-for="mode in comparisonModes" :key="mode.value" type="button" class="miniButton" :class="{ active: comparison === mode.value }" :disabled="disabled" :aria-pressed="comparison === mode.value" @click="setComparison(mode.value)">{{ mode.label }}</button>
        <button type="button" class="miniButton" :disabled="disabled || !selected" title="按当前效果预览灯光" @click="audition">试播</button>
      </div>
    </section>

    <section v-if="selected" class="editSection" aria-label="灯光参数">
      <label class="fieldRow"><span>名称</span><input :value="selected.name" maxlength="60" :disabled="disabled" aria-label="灯光名称" @change="patch({ name: ($event.target as HTMLInputElement).value })" /></label>
      <label class="fieldRow"><span>类型</span><select :value="selected.kind" :disabled="disabled" aria-label="灯光类型" @change="changeKind(($event.target as HTMLSelectElement).value as SceneLight['kind'])">
        <option value="point">点光</option><option value="spot">聚光</option><option value="directional">平行光</option><option value="area">面光</option>
      </select></label>
      <label class="fieldRow"><span>启用</span><input type="checkbox" :checked="selected.enabled" :disabled="disabled" aria-label="启用灯光" @change="patch({ enabled: ($event.target as HTMLInputElement).checked })" /></label>
      <label class="fieldRow"><span>强度</span><input type="number" :value="selected.intensity" min="0" max="100" step="any" :disabled="disabled" aria-label="灯光强度" @change="patch({ intensity: Number(($event.target as HTMLInputElement).value) })" /></label>
      <label class="fieldRow"><span>颜色</span><input type="color" :value="selected.color" :disabled="disabled" aria-label="灯光颜色" @input="patch({ color: ($event.target as HTMLInputElement).value })" /></label>
      <div class="vectorRow" role="group" aria-label="灯光位置">
        <span>位置</span>
        <label>X<input type="number" :value="selected.position.x" step="any" :disabled="disabled" aria-label="位置X" @change="patchPosition('x', Number(($event.target as HTMLInputElement).value))" /></label>
        <label>Y<input type="number" :value="selected.position.y" step="any" :disabled="disabled" aria-label="位置Y" @change="patchPosition('y', Number(($event.target as HTMLInputElement).value))" /></label>
        <label>Z<input type="number" :value="selected.position.z" step="any" :disabled="disabled" aria-label="位置Z" @change="patchPosition('z', Number(($event.target as HTMLInputElement).value))" /></label>
      </div>
      <template v-if="selected.kind === 'point'">
        <label class="fieldRow"><span>距离</span><input type="number" :value="selected.distance" min="0" step="any" :disabled="disabled" aria-label="灯光距离" @change="patch({ distance: Number(($event.target as HTMLInputElement).value) })" /></label>
      </template>
      <template v-else-if="selected.kind === 'spot'">
        <label class="fieldRow"><span>距离</span><input type="number" :value="selected.distance" min="0" step="any" :disabled="disabled" aria-label="灯光距离" @change="patch({ distance: Number(($event.target as HTMLInputElement).value) })" /></label>
        <label class="fieldRow"><span>角度</span><input type="number" :value="selected.angle" min="1" max="180" step="any" :disabled="disabled" aria-label="光束角度" @change="patch({ angle: Number(($event.target as HTMLInputElement).value) })" /></label>
        <label class="fieldRow"><span>软边</span><input type="number" :value="selected.penumbra" min="0" max="1" step="any" :disabled="disabled" aria-label="光束软边" @change="patch({ penumbra: Number(($event.target as HTMLInputElement).value) })" /></label>
        <label class="fieldRow"><span>阴影</span><input type="checkbox" :checked="selected.shadow" :disabled="disabled" aria-label="投射阴影" @change="patch({ shadow: ($event.target as HTMLInputElement).checked })" /></label>
      </template>
      <template v-else-if="selected.kind === 'area'">
        <label class="fieldRow"><span>宽</span><input type="number" :value="selected.width" min="0.1" step="any" :disabled="disabled" aria-label="面光宽度" @change="patch({ width: Number(($event.target as HTMLInputElement).value) })" /></label>
        <label class="fieldRow"><span>高</span><input type="number" :value="selected.height" min="0.1" step="any" :disabled="disabled" aria-label="面光高度" @change="patch({ height: Number(($event.target as HTMLInputElement).value) })" /></label>
      </template>
      <div v-if="selected.kind !== 'point'" class="vectorRow" role="group" aria-label="灯光目标">
        <span>目标</span>
        <label>X<input type="number" :value="selected.target.x" step="any" :disabled="disabled" aria-label="目标X" @change="patchTarget('x', Number(($event.target as HTMLInputElement).value))" /></label>
        <label>Y<input type="number" :value="selected.target.y" step="any" :disabled="disabled" aria-label="目标Y" @change="patchTarget('y', Number(($event.target as HTMLInputElement).value))" /></label>
        <label>Z<input type="number" :value="selected.target.z" step="any" :disabled="disabled" aria-label="目标Z" @change="patchTarget('z', Number(($event.target as HTMLInputElement).value))" /></label>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { maxSceneLights, type SceneLight, type Vector3Value } from "./sceneDocument";

const props = defineProps<{ lights: SceneLight[]; disabled: boolean; selectedId?: string; comparison?: "all" | "solo" | "off" }>();
const emit = defineEmits<{ update: [lights: SceneLight[]]; select: [id: string]; comparison: [mode: "all" | "solo" | "off"]; audition: [] }>();
const comparisonModes: { value: "all" | "solo" | "off"; label: string }[] = [
  { value: "all", label: "全开" }, { value: "solo", label: "单灯" }, { value: "off", label: "全关" },
];

const selected = computed(() => props.lights.find(light => light.id === props.selectedId));

function select(id: string) { emit("select", id); }
function setComparison(mode: "all" | "solo" | "off") { emit("comparison", mode); }
function audition() { emit("audition"); }
function emitNext(next: SceneLight[]) { emit("update", next); }

function add() {
  const light: SceneLight = { id: crypto.randomUUID(), name: `灯光 ${props.lights.length + 1}`, enabled: true, color: "#fff4e6", intensity: 1, position: { x: 0, y: 2, z: 2 }, kind: "point", distance: 8 };
  emitNext([...props.lights, light]);
  emit("select", light.id);
}
function remove(id: string) {
  emitNext(props.lights.filter(light => light.id !== id));
  if (props.selectedId === id) emit("select", "");
}
function toggleEnabled(light: SceneLight) {
  emitNext(props.lights.map(item => item.id === light.id ? { ...item, enabled: !item.enabled } : item));
}
function patch(patch: Partial<SceneLight>) {
  if (!selected.value) return;
  emitNext(props.lights.map(item => item.id === selected.value!.id ? { ...item, ...patch } as SceneLight : item));
}
function changeKind(kind: SceneLight["kind"]) {
  if (!selected.value) return;
  const base = { id: selected.value.id, name: selected.value.name, enabled: selected.value.enabled, color: selected.value.color, intensity: selected.value.intensity, position: selected.value.position };
  const next: SceneLight = kind === "point" ? { ...base, kind, distance: 8 }
    : kind === "spot" ? { ...base, kind, distance: 8, angle: 45, penumbra: 0.3, target: { ...base.position, y: 0 }, shadow: false }
    : kind === "directional" ? { ...base, kind, target: { ...base.position, y: 0 } }
    : { ...base, kind, target: { ...base.position, y: 0 }, width: 2, height: 2 };
  emitNext(props.lights.map(item => item.id === selected.value!.id ? next : item));
}
function patchPosition(axis: keyof Vector3Value, value: number) {
  if (!selected.value) return;
  patch({ position: { ...selected.value.position, [axis]: value } } as Partial<SceneLight>);
}
function patchTarget(axis: keyof Vector3Value, value: number) {
  if (!selected.value || selected.value.kind === "point") return;
  const target = selected.value.target as Vector3Value;
  patch({ target: { ...target, [axis]: value } } as Partial<SceneLight>);
}
</script>

<style scoped lang="scss">
.lightPanel { display: flex; flex-direction: column; gap: 8px; }
.editSection { display: flex; flex-direction: column; gap: 6px; }
.lightList { display: flex; flex-direction: column; gap: 4px; max-height: 200px; overflow: auto; }
.lightList > button { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 6px; text-align: start; }
.lightList > button.active { outline: 1px solid var(--el-color-primary); }
.lightSwatch { width: 14px; height: 14px; border-radius: 3px; flex: none; }
.lightName { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.miniButton { padding: 2px 6px; }
.miniButton.active { outline: 1px solid var(--el-color-primary); }
.comparisonRow { display: flex; align-items: center; gap: 6px; }
.addButton { align-self: flex-start; padding: 4px 10px; }
.fieldRow { display: flex; align-items: center; gap: 8px; }
.fieldRow > span { width: 48px; flex: none; }
.fieldRow > input { flex: 1; min-width: 0; }
.fieldRow > select { flex: 1; min-width: 0; }
.vectorRow { display: flex; align-items: center; gap: 6px; }
.vectorRow > span { width: 48px; flex: none; }
.vectorRow label { display: flex; align-items: center; gap: 2px; flex: 1; min-width: 0; }
.vectorRow input { width: 100%; min-width: 0; }
</style>
