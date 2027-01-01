import { sampleCameraTake, type CameraShot } from "./cameraDocument";

type Point = { x:number; y:number; z:number };
type Frame = { position:Point; target:Point; focalLength:number; roll?:number };
type Probe = (from:Point,to:Point)=>number|undefined;
type Setup = { frame:Frame; sensorWidth:number; seconds:number; sign:1|-1; hit:Probe; safe:(p:Point)=>boolean };
const shifted = (p:Point,r:Point,n:number) => ({x:p.x+r.x*n,y:p.y+r.y*n,z:p.z+r.z*n});
const diff = (p:Point,q:Point) => ({x:p.x-q.x,y:p.y-q.y,z:p.z-q.z});
const norm = (p:Point) => Math.hypot(p.x,p.y,p.z);
const dot = (p:Point,q:Point) => p.x*q.x+p.y*q.y+p.z*q.z;
function basis(frame:Frame) {
  const delta=diff(frame.target,frame.position);
  const flat=Math.hypot(delta.x,delta.z), distance=norm(delta);
  if(flat<0.1 || distance<0.5 || Math.abs(frame.roll??0)>0.01) return;
  return {distance,delta,right:{x:-delta.z/flat,y:0,z:delta.x/flat}};
}

// Translation parallel to the image plane. A point at depth Z moves by f*travel/(Z*sensorWidth).
export function planReveal({frame,sensorWidth,seconds,sign,hit,safe}:Setup) {
  const axes=basis(frame);
  if(!axes || !(seconds>0 && sensorWidth>0)) return;
  const {distance,delta,right}=axes;
  const span=sensorWidth/frame.focalLength;
  const eye=frame.position;
  if(!safe(eye)) return;
  // Look for a solid silhouette on the trailing side, away from the central subject.
  for(const offset of [0.33,0.4,0.26,0.45]) {
    const ray=shifted(delta,right,-sign*offset*distance*span);
    const probeEnd=shifted(eye,ray,0.68);
    const depthHit=hit(eye,probeEnd);
    if(depthHit===undefined) continue;
    const near=depthHit*distance/norm(ray);
    if(near<0.45 || near>distance*0.68) continue;
    // Send the measured edge just beyond the frame. Bound centre drift and peak smoothstep speed.
    const travel=(0.53-offset)*span*near;
    const drift=travel/(distance*span);
    if(travel<0.05 || travel>Math.min(3,seconds*0.8) || drift>0.12) continue;
    const end=shifted(eye,right,sign*travel);
    if(hit(eye,end)!==undefined || hit(end,eye)!==undefined) continue;
    let clear=true;
    for(let i=0;i<=8;i++) {
      const p=shifted(eye,right,sign*travel*i/8);
      // Stop before the target to avoid counting the subject itself as a wall.
      const central=shifted(p,diff(frame.target,p),0.8);
      if(!safe(p) || hit(p,central)!==undefined || hit(central,p)!==undefined) {clear=false;break;}
    }
    if(!clear) continue;
    // The original screen lane must now see past the near layer, not another part of a wall.
    const finalProbe=shifted(end,ray,0.68);
    if(hit(end,finalProbe)!==undefined || hit(finalProbe,end)!==undefined) continue;
    return {path:[{...eye},end],aimEnd:shifted(frame.target,right,sign*travel),
      travel,near,foregroundShift:travel/(near*span),subjectShift:drift};
  }
}

export function parallelMove(take: CameraShot, range: { start: number; end: number }) {
  if(take.path?.length!==2 || !take.aimEnd || take.keys?.length || take.shake || take.track) return;
  const axes=basis(take.frame);
  if(!axes || norm(diff(take.path[0]!,take.frame.position))>0.001) return;
  const step=diff(take.path[1]!,take.path[0]!);
  const lateral=dot(step,axes.right);
  if(Math.abs(lateral)<0.049 || norm(diff(step,shifted({x:0,y:0,z:0},axes.right,lateral)))>0.001 ||
     norm(diff(step,diff(take.aimEnd,take.frame.target)))>0.001) return;
  const direction=lateral>0?"右":"左", trailing=lateral>0?"左":"右";
  // 切走再切回时，按原镜头的时间曲线取样，不能从头播放整条轨迹。
  const duration = take.end - take.start;
  const start = Math.max(0, (range.start - take.start) / duration);
  const end = Math.min(1, (range.end - take.start) / duration);
  if (end <= start) return;
  const from = sampleCameraTake(take, start);
  const to = sampleCameraTake(take, end);
  const metres = Number(norm(diff(to.position, from.position)).toFixed(3));
  if (!metres) return;
  const easing = take.easing ?? "smooth";
  const partial = start > 0 || end < 1;
  const timing = easing === "linear" ? "匀速" : partial ? "沿原缓动曲线横移" : "平滑起步并减速停稳";
  return { path: [from.position, to.position], target: from.target, aimEnd: to.target, easing,
    ...(partial ? { sourceProgress: [start, end] } : {}), direction, metres, prompt:`摄影机向${direction}平移约${metres}米，${timing}。保持焦距和朝向不变，${trailing}侧近景遮挡向${trailing}侧画外滑出，逐渐露出后方空间。近景移动快，远景移动慢，避免变焦或整幅平移。`};
}
