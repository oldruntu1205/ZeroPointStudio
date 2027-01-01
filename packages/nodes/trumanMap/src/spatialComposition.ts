type Point = { x: number; y: number; z: number };
type Setup = {
  position: Point; target: Point; faces: Point[];
  sensorWidth: number; focalLength: number; limit: number;
  push: number; blocked: (from: Point, to: Point) => boolean;
};

export function orbit(point: Point, center: Point, degrees: number): Point {
  const a = degrees * Math.PI / 180, x = point.x - center.x, z = point.z - center.z;
  return { x: center.x + x * Math.cos(a) - z * Math.sin(a), y: point.y,
    z: center.z + z * Math.cos(a) + x * Math.sin(a) };
}

function side(p: Point, a: Point, b: Point) {
  return Math.sign((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x));
}

// Compare static establishing angles. The original wins ties, including empty sets.
export function chooseOrbit(s: Setup): number {
  const { position, target, faces, blocked } = s;
  if (!faces.length) return 0;
  const [a, b] = faces;
  function score(degrees: number) {
    const start = orbit(position, target, degrees);
    if (Math.max(Math.abs(start.x), Math.abs(start.z)) > s.limit) return -Infinity;
    if (faces.length === 2 && a && b && side(start, a, b) !== side(position, a, b)) return -Infinity;
    const dx = target.x - start.x, dz = target.z - start.z, dy = target.y - start.y;
    const h = Math.hypot(dx, dz), d = Math.hypot(h, dy);
    if (h < 0.1) return -Infinity;
    const half = s.sensorWidth / (2 * s.focalLength);
    let weakest = Infinity;
    for (const t of s.push ? [0, s.push / 2, s.push] : [0]) {
      const eye = { x: start.x + dx * t, y: start.y + dy * t, z: start.z + dz * t };
      const lanes: number[] = [];
      for (const face of faces) {
        const x = face.x - eye.x, z = face.z - eye.z;
        const depth = (dx * x + dz * z + dy * (face.y - eye.y)) / d;
        const lane = (x * dz - z * dx) / (h * depth * half);
        if (depth <= 0 || Math.abs(lane) > 0.82 || lanes.some(v => Math.abs(v - lane) < 0.06)) return -Infinity;
        lanes.push(lane);
        if (blocked(face, eye) || blocked({ ...face, y: face.y - 0.3 }, eye)) return -Infinity;
      }
      // Sample the near part of the view frustum. Reject a wall covering the centre.
      const near = (u: number) => {
        const offset = u * half * d * (1 - t) * 0.65;
        return blocked(eye, { x: eye.x + (target.x - eye.x) * 0.65 + dz / h * offset,
          y: eye.y + (target.y - eye.y) * 0.65, z: eye.z + (target.z - eye.z) * 0.65 - dx / h * offset });
      };
      if (near(0)) return -Infinity;
      const edge = (near(-0.8) && !near(-0.48)) || (near(0.8) && !near(0.48));
      const back = (distance: number) => ({ x: target.x + dx / h * distance, y: target.y, z: target.z + dz / h * distance });
      const background = !blocked(target, back(2)) && blocked(back(2), back(25));
      weakest = Math.min(weakest, (edge ? 2 : 0) + (background ? 1 : 0));
    }
    return weakest;
  }
  let best = score(0), angle = 0;
  for (const candidate of [-12, 12, -24, 24]) {
    if (best === 3) break;
    const value = score(candidate);
    if (value > best) { best = value; angle = candidate; }
  }
  return angle;
}
