import { getEngineFPS } from '../../../lib/rpt-fps.mjs';
import {readJSON,secretOK,validate,put,headers,acceptControl,acceptChunk} from '../../../lib/core.mjs';
export const runtime='nodejs';
// Fixed, rate-limited messages: never log request bodies, keys or player names.
const lastWarning=new Map();
function reject(status,message,reason){
  const now=Date.now();
  if(!lastWarning.has(reason)||now-lastWarning.get(reason)>=30000){
    lastWarning.set(reason,now);console.warn(`[JLM ingest] HTTP ${status}: ${reason}`);
  }
  return new Response(message,{status,headers});
}
export async function POST(req){
  let body; try{body=await readJSON(req);}catch{return reject(400,'invalid body','Invalid JSON, content type or body size');}
  const expected=process.env.INGEST_KEY;
  if(typeof expected!=='string'||expected.length<32||expected.startsWith('CHANGE_ME'))return reject(401,'unauthorized','Server INGEST_KEY is missing, too short or a placeholder');
  if(!secretOK(body?.key,expected))return reject(401,'unauthorized','Incoming ingest key does not match');
  if(body?.version===2){
    if(body.channel==='control'){
      const reply=acceptControl(body);if(!reply)return reject(422,'invalid control','Invalid performance/presence payload');
      // Only v0.2.3 clients negotiate the extended reply; legacy and probes unchanged.
      if(body.fpsSource!==undefined&&body.probe!==true){const fps=await getEngineFPS(process.env.DAYZ_PROFILES_DIR);return new Response(`${reply}:${fps??0}`,{headers});}
      return new Response(reply,{headers});
    }
    const reply=acceptChunk(body);
    if(reply==='reset')return reject(409,'reset','Snapshot baseline or chunk order mismatch; full refresh required');
    if(reply!=='ok')return reject(422,'invalid chunk','Invalid or oversized snapshot chunk');
    return new Response('ok',{headers});
  }
  const frame=validate(body);if(!frame)return reject(422,'invalid frame','Telemetry schema validation failed');
  // A diagnostic request uses the same auth/schema, but does not modify the live cache.
  if(body.probe===true)return new Response('ok',{headers});
  put(frame);return new Response('ok',{headers});
}
