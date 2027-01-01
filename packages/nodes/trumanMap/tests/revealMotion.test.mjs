import { test } from "node:test";
import assert from "node:assert/strict";
import {planReveal,parallelMove} from "../src/revealMotion.ts";


const frame={position:{x:0,y:1.6,z:10},target:{x:0,y:1.6,z:0},focalLength:24};
// Vertical panel at depth 3, spanning 29% to 37% of the image from its centre.
function panel(sign) {
  return (a,b)=>{
    if(a.z===b.z) return;
    const t=(7-a.z)/(b.z-a.z);
    const x=-sign*(a.x+t*(b.x-a.x));
    if(t>=0 && t<=1 && x>=1.305 && x<=1.665)
      return t*Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  };
}
const setup={frame,sensorWidth:36,seconds:3,sign:1,safe:()=>true,hit:panel(1)};
for(const sign of [1,-1]) test("physical reveal "+sign,()=>{
  const plan=planReveal({...setup,sign,hit:panel(sign)});
  assert.ok(plan);
  const {path,aimEnd}=plan;
  const end=path[1];
  assert.ok(sign*end.x>0);
  assert.equal(end.x,aimEnd.x);
  assert.equal(end.z-aimEnd.z,10);
  const project=(point,eye)=>(point.x-eye.x)*24/((eye.z-point.z)*36);
  const edge={x:-sign*1.485,z:7};
  assert.ok(Math.abs(project(edge,end))>0.5);
  const drift=p=>Math.abs(project(p,end)-project(p,path[0]));
  assert.ok(drift(edge)>drift(frame.target) && drift(frame.target)>drift({x:0,z:-15}));
  assert.ok(drift(frame.target)<=0.12);
  const cue=parallelMove({frame,path,aimEnd});
  assert.equal(cue.direction,sign>0?"右":"左");
  assert.ok(cue.prompt.includes("避免变焦"));
});
test("no invented edge or motion through an obstruction",()=>{
  for(const patch of [{hit:()=>undefined},{hit:panel(-1)},{hit:(a,b)=>a.x>0.1 && b.x<-1?1:panel(1)(a,b)},{safe:p=>p.x<0.2},{seconds:0.1},
    {hit:(a,b)=>a.z===b.z?0.2:panel(1)(a,b)},
    {hit:(a,b)=>Math.abs(b.x)<0.1?0.1:panel(1)(a,b)},
    {frame:{...frame,roll:12}},{frame:{...frame,target:{...frame.target,z:10}}}])
    assert.equal(planReveal({...setup,...patch}),undefined);
});
test("fixed target, zoom and follow are not parallel trucks",()=>{
  const {path,aimEnd}=planReveal(setup);
  for(const patch of [{aimEnd:undefined},{track:{}},{keys:[{}]},{shake:0.5},{path:[...path,path[1]]}])
    assert.equal(parallelMove({frame,path,aimEnd,...patch}),undefined);
});
test("camera-local right rotates with the shot and the long lens reduces travel",()=>{
  const rotate=p=>({x:p.z,y:p.y,z:-p.x});
  const inverse=p=>({x:-p.z,y:p.y,z:p.x});
  const turned={...frame,position:rotate(frame.position),target:rotate(frame.target)};
  const p=planReveal({...setup,frame:turned,hit:(a,b)=>panel(1)(inverse(a),inverse(b))});
  assert.ok(p.path[1].z<0 && p.path[1].x===10);
  const tighter=planReveal({...setup,frame:{...frame,focalLength:48},
    hit:(a,b)=>a.x===0 && b.x<-1 ? Math.hypot(3,0.7425):undefined});
  assert.ok(Math.abs(tighter.travel*2-p.travel)<0.00001);
});
