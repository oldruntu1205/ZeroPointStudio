export const visemeKinds = ["auto", "open", "wide", "round", "closed", "rest"] as const;
export type VisemeMode = typeof visemeKinds[number];
export const expressionKinds = ["neutral", "happy", "sad", "angry", "surprised", "thinking"] as const;
export type FaceExpression = typeof expressionKinds[number];
