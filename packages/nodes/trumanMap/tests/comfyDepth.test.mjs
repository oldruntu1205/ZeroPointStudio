import { test } from "node:test";
import assert from "node:assert/strict";
import { capabilities, generateLocal } from "../src/comfyDepth.ts";

const node = (required = {}) => ({input:{required}});
const info = {
  CheckpointLoaderSimple:node({ckpt_name:[["base.safetensors"]]}),
  ControlNetLoader:node({control_net_name:["COMBO",{options:["pose.safetensors","depth-xl.safetensors"]}]}),
  KSampler:node({sampler_name:[["euler"]],scheduler:[["normal"]]}),
  CLIPTextEncode:node(), LoadImage:node(), ControlNetApplyAdvanced:node(), EmptyLatentImage:node(), VAEDecode:node(), SaveImage:node()
};
const header = Uint8Array.of(137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,4,0,0,0,2,64);
const png = new Blob([header],{type:"image/png"});
const job={checkpoint:"base.safetensors",control:"depth-xl.safetensors",prompt:"wide",strength:0.8,seed:42,width:1024,height:576,depth:png};

test("limit model choices and reject missing native support",()=>{
  assert.deepEqual(capabilities(info).controls,["depth-xl.safetensors"]);
  assert.throws(()=>capabilities({...info,ControlNetApplyAdvanced:null}));
  assert.throws(()=>capabilities({...info,ControlNetLoader:node({control_net_name:[["pose"]]})}));
  assert.throws(()=>capabilities({...info,KSampler:node()}));
});

function server(t, options={}) {
  const paths=[];
  let uploaded;
  t.mock.method(globalThis,"fetch",async(url,init)=>{
    const u=new URL(url);
    assert.equal(u.origin,"http://127.0.0.1:8188");
    assert.equal(init.redirect,"error");
    paths.push(u.pathname);
    switch(u.pathname) {
      case "/object_info":return Response.json(info);
      case "/upload/image":{
        const image=init.body.get("image");
        assert.deepEqual(new Uint8Array(await image.arrayBuffer()),header);
        uploaded=image.name;
        return Response.json({name:options.wrong?"other":uploaded,type:"input"});
      }
      case "/prompt":{
        const {prompt:p}=JSON.parse(init.body);
        assert.equal(p[2].inputs.image,uploaded);
        assert.equal(p[3].inputs.control_net_name,job.control);
        assert.deepEqual(p[6].inputs.image,["2",0]);
        assert.deepEqual(p[8].inputs.positive,["6",0]);
        assert.deepEqual(p[8].inputs.negative,["6",1]);
        assert.equal(p[7].inputs.batch_size,1);
        return Response.json({prompt_id:"test-01"});
      }
      case "/history/test-01":return Response.json({"test-01":options.failed?{status:{status_str:"error"}}:
        {outputs:{10:{images:[{filename:"result.png",type:"output",subfolder:""}]}}}});
      case "/view":assert.equal(u.searchParams.get("filename"),"result.png"); return new Response(options.result??png);
      default:throw Error("unexpected request");
    }
  });
  return paths;
}
test("one depth submission, both conditioning paths, retrieve matching PNG",async t=>{
  const paths=server(t);
  const result=await generateLocal(job,new AbortController().signal,id=>assert.equal(id,"test-01"));
  assert.equal(result.size,24);
  assert.deepEqual(paths,["/object_info","/upload/image","/prompt","/history/test-01","/view"]);
});
test("no upload on invalid input or stale model",async t=>{
  const paths=server(t);
  for(const patch of [{strength:0},{seed:-1},{width:800},{control:"pose.safetensors"},{checkpoint:"missing"}])
    await assert.rejects(generateLocal({...job,...patch},new AbortController().signal,()=>{}));
  assert.ok(paths.every(path=>path==="/object_info"));
});
test("mismatched upload cannot queue",async t=>{
  const paths=server(t,{wrong:true});
  await assert.rejects(generateLocal(job,new AbortController().signal,()=>{}),/回执/);
  assert.ok(!paths.includes("/prompt"));
});
test("stop waiting never interrupts another job",async t=>{
  const paths=server(t);
  const c=new AbortController();
  await assert.rejects(generateLocal(job,c.signal,()=>c.abort()),{name:"AbortError"});
  assert.equal(paths.at(-1),"/prompt");
});
test("server failure never falls back to another provider",async t=>{
  const paths=server(t,{failed:true});
  await assert.rejects(generateLocal(job,new AbortController().signal,()=>{}),/执行失败/);
  assert.equal(paths.at(-1),"/history/test-01");
});
test("invalid returned image is rejected",async t=>{
  server(t,{result:new Blob(["error"],{type:"image/png"})});
  await assert.rejects(generateLocal(job,new AbortController().signal,()=>{}),/无效 PNG/);
});
