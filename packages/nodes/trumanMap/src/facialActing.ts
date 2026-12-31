import { Euler, MathUtils, Vector3, type Group, type Object3D } from "three";
import type { FaceExpression, VisemeMode } from "./facialTypes";

export type FacialCue = {
  viseme?: VisemeMode;
  expression?: FaceExpression;
  gaze?: { x: number; y: number; z: number };
};

type BaseTransform = { position: Vector3; rotation: Euler; scale: Vector3 };
type VisemeShape = { open: number; width: number; round: number };
type ExpressionShape = { mouthWidth: number; mouthOpen: number; mouthRound: number; browRaise: number; browTilt: number; eyeOpen: number; pupilX: number; pupilY: number };

const expressionShapes: Record<FaceExpression, ExpressionShape> = {
  neutral: { mouthWidth: 1, mouthOpen: 0, mouthRound: 0, browRaise: 0, browTilt: 0, eyeOpen: 1, pupilX: 0, pupilY: 0 },
  happy: { mouthWidth: 1.12, mouthOpen: 0.26, mouthRound: 0, browRaise: 0.004, browTilt: -0.04, eyeOpen: 0.74, pupilX: 0, pupilY: 0.001 },
  sad: { mouthWidth: 0.92, mouthOpen: 0.02, mouthRound: 0, browRaise: -0.001, browTilt: -0.16, eyeOpen: 0.85, pupilX: 0, pupilY: -0.002 },
  angry: { mouthWidth: 0.96, mouthOpen: 0.08, mouthRound: 0.1, browRaise: -0.004, browTilt: 0.2, eyeOpen: 0.66, pupilX: 0, pupilY: -0.001 },
  surprised: { mouthWidth: 0.82, mouthOpen: 0.62, mouthRound: 0.85, browRaise: 0.012, browTilt: 0, eyeOpen: 1.18, pupilX: 0, pupilY: 0 },
  thinking: { mouthWidth: 0.88, mouthOpen: 0.02, mouthRound: 0.2, browRaise: 0.004, browTilt: 0.07, eyeOpen: 0.92, pupilX: 0.006, pupilY: 0.004 },
};
const restViseme: VisemeShape = { open: 0, width: 1, round: 0 };

function visemeShape(mode: VisemeMode, time: number): VisemeShape {
  if (mode === "open") return { open: 0.9, width: 0.95, round: 0.1 };
  if (mode === "wide") return { open: 0.35, width: 1.35, round: 0 };
  if (mode === "round") return { open: 0.6, width: 0.72, round: 1 };
  if (mode !== "auto") return restViseme;
  // ACT: 预演级近似口型：按台词时间生成约 4–8Hz 的开合与宽圆变化，不依赖音素/音频对齐，不冒充成片 lip-sync。
  const cadence = Math.max(0, time) * 8.2;
  const open = MathUtils.clamp(0.12 + 0.5 * Math.pow(Math.abs(Math.sin(cadence * 1.7)), 0.8) + 0.22 * Math.abs(Math.sin(cadence * 0.9 + 1.3)), 0, 1.2);
  const width = 0.9 + 0.25 * Math.sin(cadence * 1.3 + 0.7);
  const round = 0.5 + 0.5 * Math.sin(cadence * 2.1 + 2);
  return { open, width, round };
}

/**
 * 内置骨骼人物的预演级面部驱动：只改面部网格的局部变换，不新增/改写骨骼，不影响身体动作与导航。
 * 没有面部网格的模型（胶囊人、旧资产）直接跳过。
 */
export function createFacialPlayer(group: Group) {
  const head = group.getObjectByName("head");
  const face: { object: Object3D; base: BaseTransform }[] = [];
  const track = (name: string) => {
    const object = group.getObjectByName(name);
    if (!object) return undefined;
    face.push({ object, base: { position: object.position.clone(), rotation: object.rotation.clone(), scale: object.scale.clone() } });
    return object;
  };
  const mouth = track("faceMouth");
  const leftBrow = track("faceBrowLeft");
  const rightBrow = track("faceBrowRight");
  const leftEye = track("faceEyeLeft");
  const rightEye = track("faceEyeRight");
  const leftPupil = track("facePupilLeft");
  const rightPupil = track("facePupilRight");
  const mouthEntry = mouth ? face.find(entry => entry.object === mouth) : undefined;
  const baseOf = (object: Object3D | undefined) => face.find(entry => entry.object === object)?.base;
  const pupilEntries = [leftPupil, rightPupil].map(object => face.find(entry => entry.object === object));
  const eyeEntries = [leftEye, rightEye].map(object => face.find(entry => entry.object === object));
  const available = !!mouthEntry && !!head;

  function reset() {
    for (const entry of face) {
      entry.object.position.copy(entry.base.position);
      entry.object.rotation.copy(entry.base.rotation);
      entry.object.scale.copy(entry.base.scale);
    }
  }

  function apply(cue: FacialCue | undefined, time: number) {
    reset();
    if (!available || !cue) return;
    const expression = expressionShapes[cue.expression ?? "neutral"];
    const viseme = cue.viseme ? visemeShape(cue.viseme, time) : restViseme;
    const open = Math.min(1.7, expression.mouthOpen + viseme.open * (1 - Math.min(0.5, expression.mouthOpen * 0.6)));
    const mouthBase = mouthEntry!.base;
    const mouthObject = mouthEntry!.object;
    mouthObject.scale.set(mouthBase.scale.x * expression.mouthWidth * viseme.width * (1 - viseme.round * 0.18), mouthBase.scale.y * (1 + open * 1.7), mouthBase.scale.z * (1 + viseme.round * 0.35));
    mouthObject.position.y = mouthBase.position.y - open * 0.009;
    if (leftBrow) {
      leftBrow.position.y = baseOf(leftBrow)!.position.y + expression.browRaise;
      leftBrow.rotation.z = baseOf(leftBrow)!.rotation.z + expression.browTilt;
    }
    if (rightBrow) {
      rightBrow.position.y = baseOf(rightBrow)!.position.y + expression.browRaise;
      rightBrow.rotation.z = baseOf(rightBrow)!.rotation.z - expression.browTilt;
    }
    eyeEntries.forEach(entry => { if (entry) entry.object.scale.y = entry.base.scale.y * expression.eyeOpen; });
    const gaze = { x: expression.pupilX, y: expression.pupilY };
    if (cue.gaze && head) {
      head.updateWorldMatrix(true, false);
      const local = head.worldToLocal(new Vector3(cue.gaze.x, cue.gaze.y, cue.gaze.z));
      const yaw = Math.atan2(local.x, Math.max(0.01, local.z));
      const pitch = Math.atan2(local.y, Math.hypot(local.x, local.z));
      gaze.x = MathUtils.clamp(yaw / 0.55, -1, 1) * 0.012;
      gaze.y = MathUtils.clamp(pitch / 0.4, -1, 1) * 0.006;
    }
    pupilEntries.forEach(entry => {
      if (!entry) return;
      entry.object.position.x = entry.base.position.x + gaze.x;
      entry.object.position.y = entry.base.position.y + gaze.y;
      entry.object.scale.y = entry.base.scale.y * expression.eyeOpen;
    });
  }

  return { apply, reset, dispose: reset };
}
