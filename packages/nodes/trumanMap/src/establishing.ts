// White-model framing in world metres and sensor millimetres. No renderer dependency.
type Point = { x: number; y: number; z: number };
type Actor = { position: Point; height: number };
type View = { position: Point; target: Point; focalLength: number };

export const widePushFraction = 0.12;
export const isCoverageWide = (name: string) => /^分镜·(全景|双人全景|双人跟拍|双人前景|群戏全景)$/.test(name);

// Leave headroom for rounding, tracking and the difference between aim and torso centre.
export function wideDistance(height: number, focal: number, sensorHeight: number, push: number) {
  return height * focal / (sensorHeight * 0.26 * (1 - push));
}

/** Keep the operator's side of the axis, never inherit an accidental portrait zoom.
 * Reserve space for the nearest and outermost actor even after a horizontal orbit.
 */
export function establishingFrame(view: View, cast: readonly Actor[], aspect: number, sensorHeight: number, push = 0): View {
  if (!cast.length) return view;
  const low = Math.min(...cast.map(a => a.position.y));
  const high = Math.max(...cast.map(a => a.position.y + a.height));
  const mean = (axis: "x" | "z") => cast.reduce((sum, actor) => sum + actor.position[axis], 0) / cast.length;
  const target = { x: mean("x"), y: low + (high - low) * 0.6, z: mean("z") };
  const radius = Math.max(...cast.map(a => Math.hypot(a.position.x - target.x, a.position.z - target.z)));
  const focalLength = 24;
  const vertical = wideDistance(high - low, focalLength, sensorHeight, push);
  const horizontal = (radius + 0.35) * focalLength / (0.42 * sensorHeight * aspect * (1 - push));
  const distance = radius / (1 - push) + Math.max(vertical, horizontal);
  const dx = view.position.x - target.x, dz = view.position.z - target.z;
  const length = Math.hypot(dx, dz);
  const rise = Math.max(-0.35, Math.min(distance * 0.35, view.position.y - target.y));
  return {
    target, focalLength,
    position: { x: target.x + (length ? dx / length : 0) * distance,
      y: target.y + rise, z: target.z + (length ? dz / length : 1) * distance },
  };
}

// Minimum horizontal distance to the entire push, including a crossing actor.
export function clearsPush(start: Point, target: Point, sample: Point, required: number) {
  const x = target.x - start.x, z = target.z - start.z;
  const sx = sample.x - start.x, sz = sample.z - start.z;
  const t = Math.max(0, Math.min(widePushFraction, (sx * x + sz * z) / (x * x + z * z || 1)));
  return Math.hypot(sx - x * t, sz - z * t) >= required;
}
