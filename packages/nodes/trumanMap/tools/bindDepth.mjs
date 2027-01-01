// Prepare a ComfyUI API prompt offline. No network calls, uploads or job submission.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export function bindDepth(prompt, applyId, filename, expectedModel) {
  if (!/^[^/\\:\x00-\x1f]+\.png$/i.test(filename ?? "")) throw Error("需要 ComfyUI input 下的 PNG 文件名");
  const graph = structuredClone(prompt);
  const apply = graph?.[applyId];
  if (!["ControlNetApply", "ControlNetApplyAdvanced"].includes(apply?.class_type)) throw Error("请选择 API 工作流中的 ControlNetApply 或 ControlNetApplyAdvanced");
  const link = apply.inputs?.control_net;
  const model = Array.isArray(link) && link[1] === 0 && graph[link[0]];
  if (!expectedModel || model?.class_type !== "ControlNetLoader" || model.inputs?.control_net_name !== expectedModel) throw Error("深度控制模型与指定文件名不符");
  if (!Number.isFinite(apply.inputs.strength) || apply.inputs.strength <= 0) throw Error("深度控制强度必须大于零");
  if (apply.class_type === "ControlNetApplyAdvanced" && !(apply.inputs.start_percent >= 0 && apply.inputs.start_percent < apply.inputs.end_percent && apply.inputs.end_percent <= 1)) throw Error("无效控制区间");
  const id = String(Math.max(0, ...Object.keys(graph).filter(k => /^\d{1,9}$/.test(k)).map(Number)) + 1);
  if (Object.hasOwn(graph, id)) throw Error("节点编号冲突");
  // Dedicated loader avoids changing other references or estimating depth twice.
  graph[id] = { class_type: "LoadImage", inputs: { image: filename } };
  apply.inputs.image = [id, 0];
  return graph;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, id, png, model, out] = process.argv.slice(2);
  if (!out) throw Error("node tools/bindDepth.mjs api.json applyId depth.png modelName output.json");
  const result = bindDepth(JSON.parse(await readFile(file, "utf8")), id, png, model);
  await writeFile(out, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
}
