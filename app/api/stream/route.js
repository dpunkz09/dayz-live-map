import {tokenFrom,sessionValid,frames,world,acquireStream,releaseStream,headers,generation,status} from '../../../lib/core.mjs';
export const runtime='nodejs'; export const dynamic='force-dynamic';
const encoder=new TextEncoder(),frameWire=new WeakMap();
function wireFrame(f){let bytes=frameWire.get(f);if(!bytes){bytes=encoder.encode(`event: frame\ndata: ${JSON.stringify(f)}\n\n`);frameWire.set(f,bytes);}return bytes;}

export async function GET(req){
  const token=tokenFrom(req);if(!sessionValid(token))return new Response('unauthorized',{status:401,headers});
  if(!acquireStream())return new Response('too many viewers',{status:503,headers});
  let timer,ended=false;const seen=new Map();let lastGeneration=-1,lastHeartbeat=0,lastStatus=0,blockedSince=0;
  const stop=()=>{if(ended)return;ended=true;clearInterval(timer);req.signal.removeEventListener('abort',stop);releaseStream();};
  const stream=new ReadableStream({start(controller){
    const send=(event,data)=>controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
    const tick=()=>{if(ended)return;try{
      if(!sessionValid(token)){send('expired',{});controller.close();stop();return;}
      if((controller.desiredSize??0)<=0){if(!blockedSince)blockedSince=Date.now();if(Date.now()-blockedSince>60000){controller.close();stop();}return;}blockedSince=0;
      if(lastGeneration!==generation()){lastGeneration=generation();seen.clear();send('world',world());}
      for(const f of frames()){if((controller.desiredSize??0)<=0)break;if(seen.get(f.channel)!==f.revision){controller.enqueue(wireFrame(f));seen.set(f.channel,f.revision);}}
      const health=status();if(health&&health.revision!==lastStatus&&(controller.desiredSize??0)>0){send('health',health);lastStatus=health.revision;}
      if(Date.now()-lastHeartbeat>10000 && (controller.desiredSize??0)>0){send('heartbeat',Date.now());lastHeartbeat=Date.now();}
    }catch{stop();try{controller.close();}catch{}}};
    req.signal.addEventListener('abort',stop,{once:true});timer=setInterval(tick,500);if(req.signal.aborted){stop();controller.close();}else tick();
  },cancel(){stop();}});
  return new Response(stream,{headers:{...headers,'Content-Type':'text/event-stream; charset=utf-8','X-Accel-Buffering':'no'}});
}
