import test from "node:test";
import assert from "node:assert/strict";
import { chooseOrbit, orbit } from "../src/spatialComposition.ts";

const point = (x, z, y = 1.5) => ({ x, y, z });
const setup = { position: point(0, 10), target: point(0, 0), focalLength: 24,
  faces: [point(0, 0)], limit: 50, sensorWidth: 36, push: 0, blocked: () => false };
// Segment against a vertical cylinder in plan.
const pillar = (x,z,r) => (a,b) => {
  const dx = b.x-a.x, dz = b.z-a.z;
  const t = Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(a.x+t*dx-x,a.z+t*dz-z) < r;
};
const edge = pillar(0.6*5*Math.cos(Math.PI/15)+5*Math.sin(Math.PI/15),
  5*Math.cos(Math.PI/15)-3*Math.sin(Math.PI/15),0.15);
test("empty or fully blocked set keeps azimuth",()=>{
  assert.equal(chooseOrbit(setup),0);
  assert.equal(chooseOrbit({...setup,blocked:()=>true}),0);
});
test("real side pillar favours a small orbit, radius and height unchanged",()=>{
  const angle=chooseOrbit({...setup,blocked:edge});
  assert.equal(angle,-12);
  const p=orbit(setup.position,setup.target,angle);
  assert.ok(Math.abs(Math.hypot(p.x,p.z)-10)<1e-9);
  assert.equal(p.y,1.5);
});
test("distant background breaks ties",()=>{
  assert.equal(chooseOrbit({...setup,blocked:pillar(-2.079,-9.781,0.1)}),-12);
});
test("central obstruction triggers a clear alternative",()=>{
  assert.notEqual(chooseOrbit({...setup,blocked:pillar(0,5,0.4)}),0);
});
test("chest occlusion vetoes the attractive angle",()=>{
  const blocked=(a,b)=>edge(a,b)||(a.y<1.3 && b.x>1);
  assert.equal(chooseOrbit({...setup,blocked}),0);
});
test("push endpoint also needs foreground and clear sight",()=>{
  assert.equal(chooseOrbit({...setup,push:0.12,blocked:edge}),0);
});
test("two-person axis cannot be crossed",()=>{
  const faces=[point(-0.25,-2),point(0.25,2)];
  const angle=chooseOrbit({...setup,faces,blocked:edge});
  assert.equal(angle,0);
});
test("separate overlapping faces on the original side of the axis",()=>{
  const faces=[point(-0.1,-2),point(0.1,2)];
  const angle=chooseOrbit({...setup,faces,blocked:edge});
  assert.equal(angle,12);
});
