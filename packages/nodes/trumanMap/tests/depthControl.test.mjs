import test from "node:test";
import assert from "node:assert/strict";
import { validateDepthPixels } from "../src/depthControl.ts";
import { bindDepth } from "../tools/bindDepth.mjs";

const rgba = values => new Uint8ClampedArray(values.flatMap(v => [v,v,v,255]));
test("accept grayscale with contrast",()=>validateDepthPixels(rgba([0,128,255])));
test("reject blank, flat, transparent and colour renders",()=>{
  for(const pixels of [rgba([]),rgba([0,0]),rgba([128,129]),new Uint8ClampedArray(4),new Uint8ClampedArray([1,2,3,255])])
    assert.throws(()=>validateDepthPixels(pixels));
});
const model="depth.safetensors";
const graph={
  1:{class_type:"LoadImage",inputs:{image:"character.png"}},
  2:{class_type:"ControlNetLoader",inputs:{control_net_name:model}},
  3:{class_type:"ControlNetApplyAdvanced",inputs:{image:["1",0],control_net:["2",0],strength:0.8,start_percent:0,end_percent:1}},
};
for(const type of ["ControlNetApplyAdvanced","ControlNetApply"]) test(type+" uses separate depth loader",()=>{
  const source=structuredClone(graph);
  source[3].class_type=type;
  const bound=bindDepth(source,"3","scene-depth.png",model);
  assert.deepEqual(bound[3].inputs.image,["4",0]);
  assert.equal(bound[4].inputs.image,"scene-depth.png");
  assert.deepEqual(source[3].inputs.image,["1",0]);
  assert.deepEqual(bound[1],graph[1]);
});
test("fail closed on wrong node, model, filename or disabled control",()=>{
  for(const args of [["1","d.png",model],["3","d.png","other"],["3","../d.png",model]])
    assert.throws(()=>bindDepth(graph,...args));
  for(const patch of [{strength:0},{start_percent:1},{control_net:["1",0]}]){
    const bad=structuredClone(graph);
    Object.assign(bad[3].inputs,patch);
    assert.throws(()=>bindDepth(bad,"3","d.png",model));
  }
});
