import {test} from "node:test";
import assert from "node:assert/strict";
import { compareEdges, compareSubject } from "../src/frameReview.ts";

function scene(scale=1, dx=0, dy=0, invert=false) {
  const pixels=new Uint8Array(160*100);
  for(let y=0;y<100;y++) for(let x=0;x<160;x++) {
    const u=(x-80-dx)/scale+80, v=(y-50-dy)/scale+50;
    let value=10;
    if(u>=48 && u<110 && v>=24 && v<70) value=60;
    if(u>=75 && u<87 && v>=40 && v<65) value=128;
    if(u>=35 && u<44 && v>=15 && v<80) value=210;
    pixels[y*160+x]=invert?255-value:value;
  }
  return pixels;
}
const compare=img=>compareEdges(scene(),img,160,100);
test("three visible depth bands remain aligned after contrast reversal",()=>{
  const result=compare(scene(1,0,0,true));
  assert.equal(result.score,100);
  assert.deepEqual(result.layers,[100,100,100]);
  assert.equal(result.transform,null);
});
test("detect centred push",()=>{
  const r=compare(scene(1.3));
  assert.equal(r.transform?.scale,1.3);
  assert.ok(r.warnings.some(m=>m.includes("推近")));
});
test("detect horizontal and vertical drift",()=>{
  const r=compare(scene(1,16,-10));
  assert.equal(r.transform?.dx,0.1);
  assert.equal(r.transform?.dy,-0.1);
});
test("blank and noisy frames return unknown",()=>{
  assert.equal(compare(new Uint8Array(16000)).score,null);
  assert.equal(compare(Uint8Array.from({length:16000},(_,i)=>i*71%256)).score,null);
});
test("reject mismatched pixel counts",()=>assert.throws(()=>compare(scene().slice(1))));
test("missing foreground evidence is not a perfect match",()=>{
  const flat=scene().map(v=>v===210?10:v);
  assert.equal(compareEdges(flat,flat,160,100).layers[0],null);
  assert.ok(compare(flat).layers[0]<45);
});
const person={x:0.4,y:0.5,w:0.1,h:0.25};
test("establishing limit only applies to the wide framing",()=>{
  const tall={...person,h:0.4};
  assert.equal(compareSubject(tall,tall,true).warnings.length,1);
  assert.equal(compareSubject(tall,tall,false).warnings.length,0);
});
test("subject scale and displacement use independent thresholds",()=>{
  const r=compareSubject(person,{...person,x:0.6,h:0.32},true);
  assert.equal(r.warnings.length,2);
  assert.ok(Math.abs(r.dx-0.2)<1e-6);
  assert.equal(compareSubject(person,{...person,x:0.48,h:0.3},false).warnings.length,0);
});
test("incomplete and invalid annotations cannot be scored",()=>{
  for (const patch of [{h:0},{x:NaN},{y:0.9},{w:-1}]) assert.throws(()=>compareSubject(person,{...person,...patch},false));
});
