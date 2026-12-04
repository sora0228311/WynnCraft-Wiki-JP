// E-01: intentionally limited, metadata-only, no write or authentication.
import {pathToFileURL} from "node:url";
export const URL_FIXED="https://api.wynncraft.com/v3/classes";
const LIMIT=256*1024, TIMEOUT=8000;
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const valid=v=>obj(v)&&Object.keys(v).length>0&&Object.keys(v).length<=100&&Object.entries(v).every(([k,x])=>/^[a-z][a-z0-9_-]{0,63}$/.test(k)&&obj(x)&&typeof x.name==="string"&&x.name.trim().length>0&&x.name.length<=256&&Number.isSafeInteger(x.overallDifficulty)&&x.overallDifficulty>=0);
export function ttl(headers){
 const c=headers.get("cache-control")||"";
 if(/(?:^|,)\s*(?:no-store|no-cache|private)(?:\s*[,=]|\s*$)/i.test(c)||headers.get("cache-source")?.toUpperCase()==="USER")return 0;
 const matches=[...c.matchAll(/(?:^|,)\s*max-age=(\d+)\s*(?=,|$)/gi)];
 if(matches.length!==1)return 0;
 return Math.min(3600,Number(matches[0][1]))||0;
}
export function createProbe({fetcher=globalThis.fetch,now=Date.now,live=false}={}){
 let used=false,cached=null,busy=false;
 const result=(status,extra={})=>({status,url:URL_FIXED,checkedAt:new Date(now()).toISOString(),...extra});
 async function check(){
  if(!live)return result("disabled");
  if(cached&&now()<cached.until)return result("cached",{count:cached.count});
  if(busy||used)return result("budget_exhausted");
  used=true;busy=true;const controller=new AbortController();let timer,reader;
  const execute=async()=>{
   try{
    const res=await fetcher(URL_FIXED,{method:"GET",headers:{Accept:"application/json"},redirect:"error",credentials:"omit",signal:controller.signal,cache:"no-store"});
    if(res.status!==200)return result("http_error",{httpStatus:res.status});
    if(!/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(res.headers.get("content-type")||""))return result("invalid_content_type");
    const size=res.headers.get("content-length");if(size!==null&&(!/^\d+$/.test(size)||Number(size)>LIMIT))return result("response_too_large");
    reader=res.body?.getReader();if(!reader)return result("invalid_body");
    const chunks=[];let n=0;
    while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>LIMIT){controller.abort();return result("response_too_large");}chunks.push(value);}
    let data;try{data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}catch{return result("invalid_json");}
    if(!valid(data))return result("invalid_shape");
    const count=Object.keys(data).length,seconds=ttl(res.headers);if(seconds>0)cached={count,until:now()+seconds*1000};
    return result("ok",{count,cacheSeconds:seconds,httpStatus:200});
   }catch{return result(controller.signal.aborted?"timeout":"network_error");}
   finally{if(reader)reader.cancel().catch(()=>{});}
  };
  try{return await Promise.race([execute(),new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(result("timeout"));},TIMEOUT);})]);}finally{clearTimeout(timer);busy=false;}
 }
 return Object.freeze({check});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);
 if(args.length!==1||args[0]!=="--live-check"){console.log(JSON.stringify({status:"disabled"}));process.exitCode=2;}
 else {const r=await createProbe({live:true}).check();console.log(JSON.stringify(r));if(r.status!=="ok")process.exitCode=1;}
}
