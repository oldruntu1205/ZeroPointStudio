type PerformanceSpeedPeek = { speed?: number; mode?: "ground" | "road" | "air" | "water" | "path"; parkour?: boolean };

/** 轨道默认速度：车道5.5；飞檐走壁的人默认“飞快”（按直线距离计时），其余步行1.35。 */
export function getPerformanceDefaultSpeed(track: PerformanceSpeedPeek) {
  return track.speed ?? (track.mode === "road" ? 5.5 : track.parkour ? 5 : 1.35);
}
