import {test} from "node:test";
import assert from "node:assert/strict";
import {inspectMotionReference} from "../src/motionReference.ts";
const cue="参考 1：\n【白模运镜】右移";
test("ordinary prompts unaffected, tail-only and missing inputs blocked",()=>{
  assert.equal(inspectMotionReference("普通提示","text",0,0),undefined);
  assert.equal(inspectMotionReference(cue,"startFrameOptional",1,0).blocked,true);
  assert.equal(inspectMotionReference(cue,"startEndRequired",1,0).blocked,true);
  assert.equal(inspectMotionReference(cue,"text",0,0).blocked,true);
});
test("supported first frame modes and explicit mixed guidance",()=>{
  for(const mode of ["singleImage","endFrameOptional","startEndRequired","startFrameOptional"])
    assert.equal(inspectMotionReference(cue,mode,mode==="singleImage"?1:2,0).blocked,false);
  assert.match(inspectMotionReference(cue,["imageReference:1","videoReference:1"],1,1).hint,/白模视频/);
});
