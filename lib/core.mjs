import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';
const key = Symbol.for('jpaworxLiveMap.state.v2');
const state = globalThis[key] ??= { world: '', frames: new Map(), revision: 0, sessions: new Map(), attempts: [], streams: 0, epoch: '', stages: new Map(), status: null, generation: 0 };
export const channels = ['actors','zombies','loot'];
const kinds = {actors:['player','ai'],zombies:['zombie'],loot:['loot']};
const limits = {actors:1000,zombies:10000,loot:20000};
export const headers = {'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'};
export function secretOK(value, expected, min=32) {
  if (typeof value !== 'string' || typeof expected !== 'string' || expected.length < min || expected.startsWith('CHANGE_ME')) return false;
  const hash = s => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(value),hash(expected));
}
export async function readJSON(req, max=6*1024*1024) {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new Error('content type');
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > max) throw new Error('too large');
  if (!req.body) throw new Error('empty');
  const r = req.body.getReader(); let n=0; const chunks=[];
  try { while(true) {const {done,value}=await r.read(); if(done)break; n+=value.byteLength; if(n>max){await r.cancel();throw new Error('too large');} chunks.push(Buffer.from(value));} }
  finally {r.releaseLock();}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
const str = (x,n) => typeof x==='string' && x.length<=n;
const coord = x => typeof x==='number' && Number.isFinite(x) && Math.abs(x)<=1e6;
export function validate(body) {
  if (!body || body.version!==1 || !channels.includes(body.channel) || !str(body.world,80) || !/^[a-z0-9_-]+$/i.test(body.world) || !Number.isSafeInteger(body.sequence) || body.sequence<1 || !Number.isSafeInteger(body.registered) || body.registered<0 || ![true,false,0,1].includes(body.truncated) || !Array.isArray(body.entities) || body.entities.length>limits[body.channel]) return null;
  const ids=new Set(), entities=[];
  for (const p of body.entities) {
    if (!p || !str(p.id,80) || !p.id || !kinds[body.channel].includes(p.kind) || !str(p.type,160) || !str(p.name,160) || ![p.x,p.y,p.z,p.heading].every(coord)) return null;
    if(ids.has(p.id)) continue; ids.add(p.id);
    entities.push({id:p.id,kind:p.kind,type:p.type,name:p.name,x:p.x,y:p.y,z:p.z,heading:p.heading});
  }
  return {world:body.world,channel:body.channel,sequence:body.sequence,registered:body.registered,truncated:body.truncated===true || body.truncated===1,entities};
}
function selectWorld(world,epoch) {
  if(state.world===world&&state.epoch===epoch)return;
  state.world=world;state.epoch=epoch;state.generation++;state.frames.clear();
  for(const [ch,stage] of state.stages)if(stage.world!==world||stage.epoch!==epoch)state.stages.delete(ch);
  if(state.status&&(state.status.epoch!==epoch||state.status.world!==world))state.status=null;
}
export function put(frame) {
  selectWorld(frame.world,frame.epoch||'');
  const entry={...frame,receivedAt:Date.now(),revision:++state.revision};
  state.frames.set(frame.channel,entry); return entry;
}
export function frames(){return [...state.frames.values()];}
export function world(){return state.world;}
export function allowOrigin(req) {return req.headers.get('origin') === (process.env.APP_ORIGIN || 'http://127.0.0.1:3000');}
export function permitLogin(){const now=Date.now();state.attempts=state.attempts.filter(t=>now-t<60000);if(state.attempts.length>=8)return false;state.attempts.push(now);return true;}
export const cookieName='jlm_session';
export function tokenFrom(req){return req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';}
export function sessionValid(token){const expiry=state.sessions.get(token);if(!expiry)return false;if(expiry<=Date.now()){state.sessions.delete(token);return false;}return true;}
export function newSession(){for(const [t,e] of state.sessions)if(e<=Date.now())state.sessions.delete(t);if(state.sessions.size>=128)state.sessions.delete(state.sessions.keys().next().value);const token=randomBytes(32).toString('hex');state.sessions.set(token,Date.now()+8*3600*1000);return token;}
export function revoke(token){state.sessions.delete(token);}
export function cookie(token,maxAge){return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${process.env.COOKIE_SECURE==='true'?'; Secure':''}`;}
export function acquireStream(){if(state.streams>=20)return false;state.streams++;return true;}
export function releaseStream(){state.streams=Math.max(0,state.streams-1);}

// V2: bounded, atomic snapshots made of changed points and references to the
// last acknowledged snapshot. Omitted IDs are deletions. Never publish partial data.
const uint = (n,max=2147483647) => Number.isSafeInteger(n)&&n>=0&&n<=max;
const epochOK = s => typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
const worldOK = s => typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
const boolOK = x => [true,false,0,1].includes(x);
const truth = x => x===true||x===1;
export function generation(){return state.generation;}
export function status(){return state.status;}
export function acceptControl(body){
  if (!worldOK(body.world)||!epochOK(body.epoch)||!Number.isFinite(body.fps)||body.fps<0||body.fps>100000||!uint(body.mode,3)||!['scans','tickMaxMs','bytes','actors','zombies','loot'].every(k=>uint(body[k])))return null;
  if(body.fpsSource!==undefined&&(!["rpt","unavailable"].includes(body.fpsSource)||(body.fpsSource==="rpt"?body.fps<=0:body.fps!==0)))return null;
  if(body.probe!==true){selectWorld(body.world,body.epoch);state.status={world:body.world,epoch:body.epoch,fps:body.fps,fpsSource:body.fpsSource??"legacy",mode:body.mode,scans:body.scans,tickMaxMs:body.tickMaxMs,bytes:body.bytes,actors:body.actors,zombies:body.zombies,loot:body.loot,receivedAt:Date.now(),revision:++state.revision};}
  return state.streams>0?'active':'idle';
}
export function acceptChunk(body){
  const {channel,epoch,sequence,baseSequence,part,complete,unchanged}=body;
  if(!channels.includes(channel)||!epochOK(epoch)||!uint(sequence)||sequence===0||!uint(baseSequence)||baseSequence>=sequence||!uint(part,20000)||!boolOK(complete)||!Array.isArray(unchanged)||!Array.isArray(body.entities)||body.entities.length+unchanged.length>128||(!truth(complete)&&body.entities.length+unchanged.length===0)||(!truth(complete)&&truth(body.truncated))||(!baseSequence&&unchanged.length))return 'invalid';
  const frame=validate({...body,version:1});if(!frame||!unchanged.every(id=>str(id,80)&&id.length>0))return 'invalid';
  const now=Date.now();for(const [ch,s] of state.stages)if(now-s.last>180000)state.stages.delete(ch);
  let stage=state.stages.get(channel);
  if(part===0){
    if(stage?.epoch===epoch&&stage.world===frame.world&&stage.sequence>=sequence)return 'reset';
    const prev=state.frames.get(channel);
    // Duplicate/reordered final or new first parts cannot roll a cache backward.
    if(prev?.epoch===epoch&&prev.world===frame.world&&sequence<=prev.sequence)return 'reset';
    if(baseSequence&&(!prev||prev.epoch!==epoch||prev.world!==frame.world||prev.sequence!==baseSequence))return 'reset';
    stage={epoch,world:frame.world,sequence,baseSequence,part:0,registered:frame.registered,points:new Map(),base:new Map(baseSequence?prev.entities.map(p=>[p.id,p]):[]),last:now};
    state.stages.set(channel,stage);
  }
  if(!stage||stage.epoch!==epoch||stage.world!==frame.world||stage.sequence!==sequence||stage.baseSequence!==baseSequence||stage.part!==part||stage.registered!==frame.registered)return 'reset';
  for(const id of unchanged){const previous=stage.base.get(id);if(!previous){state.stages.delete(channel);return 'reset';}if(!stage.points.has(id))stage.points.set(id,previous);}
  for(const p of frame.entities)stage.points.set(p.id,p);
  if(stage.points.size>limits[channel]){state.stages.delete(channel);return 'invalid';}
  stage.part++;stage.last=now;
  if(truth(complete)){
    state.stages.delete(channel);
    put({...frame,epoch,entities:[...stage.points.values()]});
  }
  return 'ok';
}
