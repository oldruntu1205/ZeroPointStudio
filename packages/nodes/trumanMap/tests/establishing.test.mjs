// node --test packages/nodes/trumanMap/tests/establishing.test.mjs (Node 24)
import test from "node:test";
import assert from "node:assert/strict";
import { establishingFrame, isCoverageWide, widePushFraction, clearsPush } from "../src/establishing.ts";

const view = { position: { x: 0, y: 1.5, z: 0.8 }, target: { x: 0, y: 1.5, z: 0 }, focalLength: 135 };
const actor = (x, z, height = 1.75) => ({ position: { x, y: 0, z }, height });
const casts = [[actor(0, 0)], [actor(-1, 0), actor(1, 1, 1.96)],
  Array.from({ length: 6 }, (_, i) => actor(i * 1.5 - 3.75, i % 2, 1.5 + i / 10))];

// Independently project feet and crown through a pinhole camera, including tilt.
function project(frame, point, aspect, push) {
  const { position: p, target: t, focalLength: f } = frame;
  const dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z;
  const h = Math.hypot(dx, dz), d = Math.hypot(h, dy);
  const x = point.x - p.x, y = point.y - p.y, z = point.z - p.z;
  const along = (x * dx + z * dz) / h;
  const depth = (along * h + y * dy) / d - d * push;
  assert.ok(depth > 0);
  const k = f * Math.max(1, aspect) / (36 * depth);
  return [k * (z * dx - x * dz) / h / aspect, k * (y * h - along * dy) / d];
}
for (const aspect of [16/9, 2.39, 1.85, 4/3, 9/16]) for (const cast of casts) {
  test(aspect + " / actors " + cast.length, () => {
    const push = cast.length === 1 ? widePushFraction : 0;
    for (const y of [0.1, 1.5, 12]) {
      const frame = establishingFrame({ ...view, position: { ...view.position, y } }, cast, aspect, 36 / Math.max(1, aspect), push);
      assert.equal(frame.focalLength, 24);
      for (const a of cast) for (const at of [0, push/2, push]) {
        const foot = project(frame, a.position, aspect, at);
        const head = project(frame, { ...a.position, y: a.height }, aspect, at);
        assert.ok([...foot, ...head].every(v => Math.abs(v) <= 0.5));
        assert.ok(head[1] - foot[1] > 0 && head[1] - foot[1] <= 0.30);
      }
    }
  });
}
test("empty set preserves view, only auto wides match", () => {
  assert.equal(establishingFrame(view, [], 1, 36), view);
  for (const name of ["全景", "双人前景", "双人跟拍", "双人全景", "群戏全景"]) assert.ok(isCoverageWide("分镜·" + name));
  for (const name of ["全景", "分镜·近景全景", "分镜·过肩拍双人"]) assert.ok(!isCoverageWide(name));
});
test("actor approaches the end or crosses the path", () => {
  const at = z => ({ x: 0, y: 0, z });
  assert.ok(!clearsPush(at(10), at(0), at(2), 7));
  assert.ok(!clearsPush(at(10), at(0), at(9.5), 0.2));
  assert.ok(clearsPush(at(10), at(0), at(0), 7));
});
