import test from 'node:test';import assert from 'node:assert/strict';
import {POST as ingest} from '../app/api/ingest/route.js';import {POST as login} from '../app/api/login/route.js';import {GET as stream} from '../app/api/stream/route.js';import {POST as logout} from '../app/api/logout/route.js';import {GET as session} from '../app/api/session/route.js';
import {frames} from '../lib/core.mjs';
const base='http://127.0.0.1:3000';process.env.INGEST_KEY='i'.repeat(48);process.env.ADMIN_PASSWORD='p'.repeat(48);process.env.APP_ORIGIN=base;
const post=(path,body,extra={})=>new Request(base+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:base,...extra},body:JSON.stringify(body)});
test('authenticated ingestion, login, stream and logout round-trip',async()=>{
 const payload={version:1,key:process.env.INGEST_KEY,world:'takistanplus',channel:'actors',sequence:1,registered:1,truncated:false,entities:[{id:'1',kind:'player',type:'Survivor',name:'Test',x:120,y:0,z:456,heading:0}]};
 assert.equal((await ingest(post('/api/ingest',{...payload,key:'bad'}))).status,401);assert.equal((await ingest(post('/api/ingest',payload))).status,200);
 assert.equal((await stream(new Request(base+'/api/stream'))).status,401);
 assert.equal((await login(post('/api/login',{password:process.env.ADMIN_PASSWORD},{Origin:'https://bad.test'}))).status,403);
 const res=await login(post('/api/login',{password:process.env.ADMIN_PASSWORD}));assert.equal(res.status,200);const cookie=res.headers.get('set-cookie').split(';')[0];
 const req=new Request(base+'/api/stream',{headers:{cookie}});assert.equal(session(req).status,204);const response=await stream(req);assert.equal(response.status,200);const r=response.body.getReader();const decoder=new TextDecoder();let out='';while(!out.includes('event: frame')){const chunk=await r.read();assert(!chunk.done);out+=decoder.decode(chunk.value)}assert(out.includes('"name":"Test"'));assert(!out.includes(process.env.INGEST_KEY));await r.cancel();
 assert.equal((await logout(post('/api/logout',{}, {cookie}))).status,200);assert.equal(session(req).status,401);
});

test('accepts numeric DayZ frames and diagnostic probe never replaces cache',async()=>{
 const payload={version:1,key:process.env.INGEST_KEY,world:'takistanplus',channel:'actors',sequence:2,registered:0,truncated:0,entities:[]};
 const accepted=await ingest(post('/api/ingest',payload));assert.equal(accepted.status,200);assert.equal(await accepted.text(),'ok');
 const before=frames().find(f=>f.channel==='actors');assert.equal(before.truncated,false);
 const probe=await ingest(post('/api/ingest',{...payload,sequence:999,truncated:1,probe:true}));assert.equal(probe.status,200);assert.equal(frames().find(f=>f.channel==='actors').revision,before.revision);
 assert.equal((await ingest(post('/api/ingest',{...payload,truncated:2}))).status,422);
 assert.equal((await ingest(post('/api/ingest',{...payload,key:'wrong',probe:true}))).status,401);
});

test('authenticated SSE viewer receives v2 health and presence drops on cancel',async()=>{
 const control={version:2,key:process.env.INGEST_KEY,world:'takistanplus',channel:'control',epoch:'route-v2',fps:88,mode:0,scans:150,tickMaxMs:2,bytes:1000,actors:4,zombies:10,loot:200};
 assert.equal(await (await ingest(post('/api/ingest',control))).text(),'idle');
 const res=await login(post('/api/login',{password:process.env.ADMIN_PASSWORD}));assert.equal(res.status,200);const cookie=res.headers.get('set-cookie').split(';')[0];
 const response=await stream(new Request(base+'/api/stream',{headers:{cookie}}));assert.equal(response.status,200);
 assert.equal(await (await ingest(post('/api/ingest',control))).text(),'active');
 const reader=response.body.getReader();const decoder=new TextDecoder();let text='';
 try{while(!text.includes('event: health')){const chunk=await reader.read();assert(!chunk.done);text+=decoder.decode(chunk.value)}assert(text.includes('"fps":88'));assert(!text.includes(process.env.INGEST_KEY));}
 finally{await reader.cancel();}
 assert.equal(await (await ingest(post('/api/ingest',control))).text(),'idle');
 await logout(post('/api/logout',{}, {cookie}));
});
