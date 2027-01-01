export type DirectorMode = "auto" | "original" | "low" | "high" | "contrast" | "level";
type Angle = Exclude<DirectorMode, "auto" | "contrast">;
type Line = { speaker: number; label?: string; text: string };
type Frame = { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } };

// Coverage reuses one camera per performer. Contradictory cues keep that camera unchanged.
export function actorAngle(mode: DirectorMode = "auto", actor: number, lines: readonly Line[] = []): Angle {
  if (mode === "contrast") return actor === 0 ? "low" : "high";
  if (mode !== "auto") return mode;
  const cues = new Set<Angle>();
  for (const line of lines) {
    if (line.speaker !== actor) continue;
    const direction = (line.label ?? "") + " " + (line.text.match(/^(?:[（(][^）)\n]{1,48}[）)]\s*)+/)?.[0] ?? "");
    for (const match of direction.matchAll(/[（(]([^）)\n]{1,48})[）)]/g)) {
      const cue = match[1]!;
      if (/不再|没有|并未|并不|不要|别再|不敢/.test(cue)) continue;
      if (/仰拍|低机位|怒斥|逼问|威逼|厉声|下令/.test(cue)) cues.add("low");
      if (/俯拍|高机位|哀求|求饶|畏缩|瑟缩|惊恐|无助/.test(cue)) cues.add("high");
      if (/平视|安慰|轻声|温柔/.test(cue)) cues.add("level");
    }
  }
  return cues.size === 1 ? [...cues][0]! : "original";
}

// Keep X/Z, target and lens unchanged so the actor stays on the same side of the axis.
// Limit the vertical excursion and keep the camera above the performer's floor.
export function directedFrame<T extends Frame>(frame: T, angle: Angle, floor: number): T {
  if (angle === "original") return frame;
  const { position: p, target: t } = frame;
  const distance = Math.hypot(p.x - t.x, p.z - t.z);
  if (distance < 0.1) return frame;
  const degrees = angle === "low" ? -16 : angle === "high" ? 22 : 0;
  const rise = Math.min(2.2, distance * Math.tan(degrees * Math.PI / 180));
  const y = Math.max(floor + 0.25, Math.round((t.y + rise) * 100) / 100);
  return { ...frame, position: { ...p, y } };
}
