// Work on the existing 256px RGB decode. Keep one luminance plane and compact pair metrics.
type Plane = { time:number; width:number; height:number; data:Uint8Array };
type Pair = { start:number; end:number; fit?: { dx:number; dy:number; scale:number; residual:number } };
type Vector = { x:number; y:number; u:number; v:number };
const percentile=(values:number[],q:number)=>values.sort((a,b)=>a-b)[Math.floor((values.length-1)*q)]!;
const median=(values:number[])=>percentile(values,0.5);
const round=(n:number)=>Math.round(n*100)/100;

function measure(a:Plane,b:Plane):Pair {
  const pair:Pair={start:a.time,end:b.time};
  const {width:w,height:h}=a;
  if(w!==b.width || h!==b.height || Math.min(w,h)<64 || b.time-a.time>0.5) return pair;
  const vectors:Vector[]=[];
  const radius=10, margin=radius+4;
  for(let j=0;j<6;j++) for(let i=0;i<8;i++) {
    const x=margin+Math.round((w-2*margin-1)*i/7), y=margin+Math.round((h-2*margin-1)*j/5);
    const center=y*w+x;
    let lo=255, hi=0;
    for(let dy=-3;dy<=3;dy++) for(let dx=-3;dx<=3;dx++) {
      const v=a.data[center+dy*w+dx]!;
      lo=Math.min(lo,v); hi=Math.max(hi,v);
    }
    if(hi-lo<22) continue;
    let best=Infinity, second=Infinity, u=0, v=0;
    // Exhaustive 21x21 search, sparse patch with early rejection. Reject repeating textures.
    for(let sy=-radius;sy<=radius;sy++) for(let sx=-radius;sx<=radius;sx++) {
      const offset=sy*w+sx;
      let cost=0;
      for(let dy=-3;dy<=3 && cost<second;dy+=2) for(let dx=-3;dx<=3;dx+=2) {
        const k=center+dy*w+dx;
        cost+=Math.abs(a.data[k]!-b.data[k+offset]!);
      }
      if(cost<best){second=best;best=cost;u=sx;v=sy;}
      else if(cost<second) second=cost;
    }
    if(best>16*23 || second-best<Math.max(12,best*0.09) || Math.max(Math.abs(u),Math.abs(v))===radius) continue;
    vectors.push({x:x-w/2,y:y-h/2,u,v});
  }
  const spans=(axis:"x"|"y")=>new Set(vectors.map(p=>p[axis])).size>=3;
  if(vectors.length<12 || !spans("x") || !spans("y")) return pair;
  // Estimate isotropic expansion independently of translation using separated blocks.
  const slopes:number[]=[];
  for(const p of vectors) for(const q of vectors) {
    if(q.x-p.x>w*0.32) slopes.push((q.u-p.u)/(q.x-p.x));
    if(q.y-p.y>h*0.32) slopes.push((q.v-p.v)/(q.y-p.y));
  }
  if(slopes.length<12) return pair;
  const scale=median(slopes);
  const u=median(vectors.map(p=>p.u-scale*p.x)), v=median(vectors.map(p=>p.v-scale*p.y));
  const residuals=vectors.map(p=>Math.hypot(p.u-u-scale*p.x,p.v-v-scale*p.y));
  if(median([...residuals])>3.5) return pair;
  pair.fit={dx:u/w,dy:v/h,scale,residual:percentile(residuals,0.8)};
  return pair;
}

export function createMotionSampler() {
  let previous:Plane|undefined;
  const pairs:Pair[]=[];
  return {
    add(rgb:Uint8Array,width:number,height:number,time:number) {
      if(previous && time-previous.time<0.19) return;
      if(rgb.length!==width*height*3) { previous=undefined; return; }
      const data=new Uint8Array(width*height);
      for(let i=0;i<data.length;i++) data[i]=(rgb[i*3]!*77+rgb[i*3+1]!*150+rgb[i*3+2]!*29)>>8;
      const current={data,width,height,time};
      if(previous) pairs.push(measure(previous,current));
      previous=current;
    },
    finish(boundaries: number[]) {
      let cursor=0;
      return boundaries.slice(1).map((end,i)=>{
        const start=boundaries[i]!, selected:Pair[]=[];
        while(cursor<pairs.length && pairs[cursor]!.end<end) {
          const pair=pairs[cursor++]!;
          if(pair.start>=start) selected.push(pair);
        }
        const summary=summarize(selected,end-start);
        // A cut detector can merge visually similar shots. Keep time-local evidence without changing edit boundaries.
        const windows:{start:number;end:number;kind:string}[]=[];
        const span=Math.max(1.5,(end-start)/40);
        let from=0;
        if(end-start>=3) for(let t=start;t<end-0.001;t+=span) {
          const until=Math.min(end,t+span);
          let to=from;
          while(to<selected.length && selected[to]!.end<=until) to++;
          const section=selected.slice(from,to).filter(p=>p.start>=t);
          from=to;
          if(until-t<0.8) continue;
          const {kind}=summarize(section,until-t);
          const last=windows.at(-1);
          if(last?.kind===kind) last.end=round(until);
          else windows.push({start:round(t),end:round(until),kind});
        }
        return {...summary,windows};
      });
    },
  };
}

function summarize(pairs:Pair[],duration:number) {
  const valid=pairs.flatMap(p=>p.fit?[p.fit]:[]);
  const coverage=pairs.reduce((sum,p)=>sum+(p.fit?p.end-p.start:0),0)/duration;
  const common={samples:pairs.length,valid:valid.length,coverage:round(coverage)};
  if(valid.length<3 || coverage<0.5) return {...common,kind:"证据不足",dx:null,dy:null,scale:null,residual:null};
  const dx=valid.reduce((sum,p)=>sum+p.dx,0),dy=valid.reduce((sum,p)=>sum+p.dy,0);
  const scale=valid.reduce((product,p)=>product*(1+p.scale),1);
  const residual=median(valid.map(p=>p.residual));
  const activity=valid.filter(p=>Math.hypot(p.dx,p.dy)>0.003 || Math.abs(p.scale)>0.005 || p.residual>1).length;
  const kind=activity<valid.length*0.2?"近静止":residual>1.2?"局部运动差异":
    Math.abs(scale-1)>0.06?"整体缩放":Math.hypot(dx,dy)>0.025?"整体平移":"轻微或往返运动";
  return {...common,kind,dx:round(dx*100),dy:round(dy*100),scale:round(scale),residual:round(residual)};
}
export type MotionQuality=ReturnType<ReturnType<typeof createMotionSampler>["finish"]>[number];

export type PlanShot={start:number;end:number;direction?:string;size?:string};
export function readPlan(input:unknown):PlanShot[] {
  const graph=input as {schemaVersion?:number;shots?:{start:number;end:number;translation?:{direction?:string};shotSize?:string}[]};
  if(graph?.schemaVersion!==1 || !Array.isArray(graph.shots) || !graph.shots.length || graph.shots.length>5000) throw Error("请选择白模导出的镜头表 JSON");
  let last=0;
  return graph.shots.map(row=>{
    if(!Number.isFinite(row?.start)||!Number.isFinite(row?.end)||row.start<last-0.001||row.start<0||row.end<=row.start) throw Error("镜头表时间区间无效");
    last=row.end;
    const direction=row.translation?.direction;
    return {start:row.start,end:row.end,direction:direction==="左"||direction==="右"?direction:undefined,
      size:typeof row.shotSize==="string"?row.shotSize.slice(0,30):undefined};
  });
}
type Scene={start:number;end:number;motion?:MotionQuality;annotation?:{shotSize:string}};
export function reviewScenes(scenes:readonly Scene[],plan:readonly PlanShot[]=[]) {
  const aligned=plan.length===scenes.length;
  const typical=scenes.length?median(scenes.map(s=>s.end-s.start)):0;
  return scenes.map((scene,i)=>{
    const m=scene.motion, duration=scene.end-scene.start, warnings:string[]=[];
    const target=aligned?plan[i]:undefined;
    const delta=target?round(duration-(target.end-target.start)):null;
    if(duration<0.600001) warnings.push("不超过 0.6 秒，检查闪切");
    if(scenes.length>=5 && duration>Math.max(5,typical*3)) warnings.push("镜头显著长于全片中位时长");
    if(target && (Math.abs(scene.start-target.start)>0.4 || Math.abs(scene.end-target.end)>0.4)) warnings.push("切点偏离计划超过 0.4 秒");
    if(m && new Set(m.windows.map(w=>w.kind).filter(k=>k!=="证据不足")).size>1) warnings.push("镜内运动变化，请回看分段及切点");
    if(!m || m.scale===null) warnings.push("运动证据不足，请回看");
    else {
      if(m.scale>1.25 || m.scale<0.8) warnings.push("整体尺度变化较大，核对景别");
      if(m.kind==="整体缩放" || m.kind==="整体平移") warnings.push("运动较一致，核对是否为有意二维效果");
      if(target?.direction) {
        if(m.kind==="近静止" || Math.abs(m.dx)<1) warnings.push("计划横移未见明显水平位移");
        else if((target.direction==="右"?1:-1)*m.dx>0) warnings.push("画面位移与平行横移预期反向");
        if(m.residual<=1.2) warnings.push("计划揭示镜头的视差证据弱");
      }
    }
    if(target?.size && /全景|远景/.test(target.size) && /近景|特写/.test(scene.annotation?.shotSize??"")) warnings.push("计划远景与 AI 景别标注不符");
    return {warnings,delta,target};
  });
}
