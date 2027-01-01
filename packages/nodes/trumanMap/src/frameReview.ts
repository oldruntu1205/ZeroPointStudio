// Local edge registration. All coordinates are frame fractions, not world units.
export type Box = { x: number; y: number; w: number; h: number };
type Edge = { x: number; y: number; direction: number; layer: number };
export function compareSubject(a: Box, b: Box, wide: boolean) {
  for (const box of [a,b]) {
    if (![box.x,box.y,box.w,box.h].every(Number.isFinite) || box.x < 0 || box.y < 0 ||
      box.w <= 0 || box.h <= 0 || box.x + box.w > 1.00001 || box.y + box.h > 1.00001) throw Error("无效主体框");
  }
  const dx = b.x + b.w/2 - a.x - a.w/2, dy = b.y + b.h/2 - a.y - a.h/2;
  const warnings: string[] = [];
  if (wide && b.h > 1/3) warnings.push("定场主体超过画高的三分之一，建议拉远机位。");
  if (Math.abs(b.h/a.h - 1) > 0.2 + 1e-6) warnings.push("主体高度相对变化超过 20%，请检查缩放和裁切。");
  if (Math.max(Math.abs(dx),Math.abs(dy)) > 0.08 + 1e-6) warnings.push("主体中心偏移超过 8%，请核对站位。");
  return { referenceHeight:a.h, resultHeight:b.h, dx, dy, warnings };
}

function edges(p: Uint8Array, width: number, height: number, threshold: number) {
  const points: Edge[] = [];
  for (let y=1; y<height-1; y++) for (let x=1; x<width-1; x++) {
    const i=y*width+x;
    const gx=p[i+1]!-p[i-1]!, gy=p[i+width]!-p[i-width]!;
    if (Math.hypot(gx,gy)<threshold) continue;
    const depth=Math.max(p[i+1]!,p[i-1]!,p[i+width]!,p[i-width]!);
    const direction=Math.round(Math.atan2(gy,gx)*4/Math.PI+4)%4;
    points.push({x,y,direction,layer:depth>=155?0:depth>=100?1:2});
  }
  return points;
}

export function compareEdges(depth: Uint8Array, image: Uint8Array, w: number, h: number) {
  if (depth.length!==w*h || image.length!==w*h || !Number.isInteger(w) || !Number.isInteger(h) || Math.min(w,h)<8)
    throw Error("对照图尺寸不一致");
  const source=edges(depth,w,h,12), output=edges(image,w,h,32);
  const unknown = { score:null, layers:[null,null,null], transform:null, warnings:["有效轮廓不足或纹理过密，请人工复核。"] };
  if (source.length<24 || output.length<24 || output.length>w*h*0.38 || source.length>w*h*0.38) return unknown;
  const masks=new Uint8Array(w*h);
  for (const p of output) for (let y=p.y-1;y<=p.y+1;y++) for(let x=p.x-1;x<=p.x+1;x++)
    masks[y*w+x]=masks[y*w+x]! | (1<<p.direction);
  const hits=[0,0,0], totals=[0,0,0];
  for (const p of source) {
    totals[p.layer]=totals[p.layer]!+1;
    if (masks[p.y*w+p.x]! & (1<<p.direction)) hits[p.layer]=hits[p.layer]!+1;
  }
  const layers=totals.map((n,i)=>n<12?null:Math.round(hits[i]!/n*100));
  const score=Math.round(hits.reduce((a,b)=>a+b,0)*100/source.length);
  const warnings:string[]=[];
  if (score<60) warnings.push("原位轮廓匹配偏低，请检查透视、裁切和景物位置。");
  const names=["前景","中景","背景"];
  layers.forEach((v,i)=>{ if(v!==null && v<45) warnings.push(names[i]+"轮廓变化较大。"); });
  // Require a material gain over identity. Off-screen points are misses.
  let best=score, transform:{scale:number; dx:number; dy:number}|null=null;
  if (score<90) {
    const sample=source.filter((_,i)=>i%Math.ceil(source.length/900)===0);
    for(const scale of [1,1.15,1.3,1.5,0.85,0.7]) for(const dx of [0,-0.05,0.05,-0.1,0.1,-0.15,0.15]) for(const dy of [0,-0.05,0.05,-0.1,0.1,-0.15,0.15]) {
      let count=0;
      for(const p of sample) {
        const x=Math.round((p.x-w/2)*scale+w*(0.5+dx)), y=Math.round((p.y-h/2)*scale+h*(0.5+dy));
        if(x>=0 && y>=0 && x<w && y<h && (masks[y*w+x]! & (1<<p.direction))) count++;
      }
      const ratio=count*100/sample.length;
      if (ratio>best && ratio>=55 && ratio-score>=20) { best=ratio; transform={scale,dx,dy}; }
    }
  }
  if(transform) {
    if(transform.scale>1) warnings.push("疑似整体推近，检查人物高度和环境留白。");
    if(transform.scale<1) warnings.push("疑似整体拉远，请检查主体比例。");
    if(Math.max(Math.abs(transform.dx),Math.abs(transform.dy))>=0.1) warnings.push("疑似整体偏移，请检查构图中心。");
  }
  return {score,layers,transform,warnings};
}

export async function reviewImages(depth: Blob, result: Blob) {
  async function read(blob: Blob, aspect?: number) {
    const bitmap=await createImageBitmap(blob);
    try {
      const ratio=bitmap.width/bitmap.height;
      if(aspect && Math.abs(ratio/aspect-1)>0.02) throw Error("画幅不一致，请检查输出裁切");
      const canvas=document.createElement("canvas");
      const a=aspect ?? ratio;
      canvas.width=Math.round(160*Math.min(a,1)); canvas.height=Math.round(160/Math.max(a,1));
      const ctx=canvas.getContext("2d");
      if(!ctx) throw Error("无法读取审片画面");
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const pixels=new Uint8Array(canvas.width*canvas.height);
      for(let i=0;i<pixels.length;i++) pixels[i]=Math.round(0.299*rgba[4*i]!+0.587*rgba[4*i+1]!+0.114*rgba[4*i+2]!);
      return {pixels,w:canvas.width,h:canvas.height,ratio};
    } finally { bitmap.close(); }
  }
  const a=await read(depth), b=await read(result,a.ratio);
  return compareEdges(a.pixels,b.pixels,a.w,a.h);
}
