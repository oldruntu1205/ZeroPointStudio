import test from "node:test";
import assert from "node:assert/strict";
import { actorAngle, directedFrame } from "../src/directorIntent.ts";

const lines = [{speaker:0,label:"甲（厉声）",text:"站住！"},{speaker:1,text:"（哀求）放我走。"}];
test("speaker and leading performance cues stay local",()=>{
  assert.equal(actorAngle("auto",0,lines),"low");
  assert.equal(actorAngle("auto",1,lines),"high");
  assert.equal(actorAngle("auto",2,lines),"original");
  assert.equal(actorAngle("auto",2,[{speaker:2,text:"(安慰)没事。"}]),"level");
});
test("ordinary dialogue, stage directions and negations do not steer a camera",()=>{
  for(const text of ["我在哀求吗？","别这样（厉声）","（不再逼问）好吧。"])
    assert.equal(actorAngle("auto",0,[{speaker:0,text},{speaker:-1,text:"（怒斥）"}]),"original");
});
test("contradictory cues retain the original setup",()=>{
  assert.equal(actorAngle("auto",0,[...lines,{speaker:0,text:"（惊恐）啊！"}]),"original");
});
test("explicit mode wins, including rollback",()=>{
  for(const mode of ["original","level","high","low"]) assert.equal(actorAngle(mode,0,lines),mode);
  assert.equal(actorAngle("contrast",0),"low");
  assert.equal(actorAngle("contrast",2),"high");
});
const frame={position:{x:3,y:1.7,z:4},target:{x:0,y:1.5,z:0},focalLength:45};
test("angle changes preserve lens, horizontal axis and target",()=>{
  for(const angle of ["low","level","high"]) {
    const m=directedFrame(frame,angle,0);
    assert.deepEqual({...m,position:{...m.position,y:1.7}},frame);
    assert.equal(Math.sign(m.position.y-m.target.y),{low:-1,level:0,high:1}[angle]);
  }
  assert.equal(directedFrame(frame,"original",0),frame);
});
test("camera height limits account for raised floors and degenerate views",()=>{
  assert.equal(directedFrame(frame,"low",1).position.y,1.25);
  const vertical={...frame,position:{x:0,y:2,z:0}};
  assert.equal(directedFrame(vertical,"low",0),vertical);
});
