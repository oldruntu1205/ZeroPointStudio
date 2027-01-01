import {test} from "node:test";
import assert from "node:assert/strict";
import {createMotionSampler,readPlan,reviewScenes} from "../src/motionQuality.ts";
const w=160,h=96;
function rgb(t,mode){
 const b=new Uint8Array(w*h*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const s=mode==="zoom"?1+t*0.035:1;
   const shift=mode==="slide"?t*2:mode==="layers"?t*(x<65?5:1):0;
   const u=Math.round((x-w/2)/s+shift),v=Math.round((y-h/2)/s);
   let n=Math.imul(u,123456713)^Math.imul(v,786521);
   n=Math.imul(n^(n>>>13),0x45d9f3b);
   b.fill(mode==="blank"?50:(n^(n>>>16))&255,(y*w+x)*3,(y*w+x)*3+3);
 }
 return b;
}
function evaluate(mode){
 const sampler=createMotionSampler();
 for(let i=0;i<11;i++)sampler.add(rgb(i,mode),w,h,i/5);
 return sampler.finish([0,2.1])[0];
}
for(const [mode,kind] of Object.entries({slide:"整体平移",still:"近静止",blank:"证据不足",layers:"局部运动差异",zoom:"整体缩放"}))
 test(mode,()=>assert.equal(evaluate(mode).kind,kind));
test("cut pairs cannot leak across shots",()=>{
 const s=createMotionSampler();
 for(let i=0;i<10;i++)s.add(rgb(i,i<5?"still":"slide"),w,h,i/5);
 const r=s.finish([0,1,2]);assert.deepEqual(r.map(v=>v.samples),[4,4]);assert.equal(r[0].kind,"近静止");
});
test("plan alignment, direction and weak parallax",()=>{
 const plan=readPlan({schemaVersion:1,shots:[{start:0,end:2,translation:{direction:"左"},shotSize:"全景"}]});
 const scene={start:0,end:2.7,motion:evaluate("slide"),annotation:{shotSize:"近景"}};
 const flags=reviewScenes([scene],plan)[0].warnings.join();
 for(const word of ["切点","反向","视差","景别"])assert.ok(flags.includes(word));
 assert.equal(reviewScenes([scene,scene],plan)[0].target,undefined);
});
test("bad timing",()=>assert.throws(()=>readPlan({schemaVersion:1,shots:[{start:2,end:1}]})));
test("still and quick cuts are separate judgements",()=>{
 const m=evaluate("still");
 assert.deepEqual(reviewScenes([{start:0,end:3,motion:m}])[0].warnings,[]);
 assert.match(reviewScenes([{start:0,end:0.4,motion:m}])[0].warnings.join(),/闪切/);
});
test("merged shots retain time-local evidence",()=>{
 const s=createMotionSampler();
 for(let i=0;i<30;i++)s.add(rgb(Math.max(i-15,0),i<15?"still":"slide"),w,h,i/5);
 const [m]=s.finish([0,6]);
 assert.deepEqual(m.windows.map(p=>p.kind),["近静止","整体平移"]);
 assert.equal(m.windows[1].start,3);
 assert.match(reviewScenes([{start:0,end:6,motion:m}])[0].warnings.join(),/镜内运动/);
});
