import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,appendFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseFPS,RptFPSReader} from '../lib/rpt-fps.mjs';
import {POST} from '../app/api/ingest/route.js';
import {status} from '../lib/core.mjs';
const name='DayZServer_x64_2026-12-04_23-59-34.RPT';
const nextName='DayZServer_x64_2026-12-05_00-05-00.RPT';
const line=fps=>`00:05:05 Average server FPS: ${fps}\r\n`;
async function temp(t){const dir=await mkdtemp(join(tmpdir(),'jlm-rpt-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
test('engine FPS parser keeps real high FPS, rejects malformed and unrelated lines',()=>{
 for(const [input,expected] of [[line(2071.93),2071],[line(14.8),14],[line('2022,50'),2022],[line(0),null],[line(100001),null],[line('NaN'),null],[line('22oops'),null],['[JLM] FPS=14',null]])assert.equal(parseFPS(input),expected);
});
test('reader ignores historic data, follows new lines, split lines, expiry and rotation',async t=>{
 const dir=await temp(t),path=join(dir,name);let now=Date.now();const reader=new RptFPSReader(()=>now);
 await writeFile(path,line(14));assert.equal(await reader.poll(dir),null);
 await appendFile(path,'00:05:05 Average server ');assert.equal(await reader.poll(dir),null);
 await appendFile(path,'FPS: 2005.75\r\n');assert.equal(await reader.poll(dir),2005);
 now+=16000;assert.equal(await reader.poll(dir),null);
 await appendFile(path,line(8));now=Date.now();assert.equal(await reader.poll(dir),8);
 const next=join(dir,nextName);await writeFile(next,line(14));assert.equal(await reader.poll(dir),null);
 await appendFile(next,line(2345));assert.equal(await reader.poll(dir),2345);
 await writeFile(next,'');assert.equal(await reader.poll(dir),null);
 await appendFile(next,line(60));assert.equal(await reader.poll(dir),60);
});
test('reader resets on long polling gap and missing directory',async t=>{
 const dir=await temp(t),path=join(dir,name);let now=Date.now();const reader=new RptFPSReader(()=>now);
 await writeFile(path,'');assert.equal(await reader.poll(dir),null);
 await appendFile(path,line(2000));assert.equal(await reader.poll(dir),2000);
 now+=36000;await appendFile(path,line(14));assert.equal(await reader.poll(dir),null);
 assert.equal(await reader.poll(join(dir,'absent')),null);
 assert.equal(await reader.poll(''),null);
});
test('authenticated new control gets engine reading; old clients and probes retain old response',async t=>{
 const dir=await temp(t),path=join(dir,name);await writeFile(path,line(14));
 process.env.DAYZ_PROFILES_DIR=dir;process.env.INGEST_KEY='r'.repeat(48);
 t.after(()=>delete process.env.DAYZ_PROFILES_DIR);
 const control={version:2,world:'takistanplus',epoch:'rpt-test',channel:'control',fps:0,fpsSource:'unavailable',mode:1,scans:0,tickMaxMs:0,bytes:0,actors:0,zombies:0,loot:0,key:process.env.INGEST_KEY};
 const send=b=>POST(new Request('http://localhost/api/ingest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}));
 assert.equal((await send({...control,key:'bad'})).status,401);
 assert.equal(await (await send(control)).text(),'idle:0');assert.equal(status().fpsSource,'unavailable');
 await appendFile(path,line(2100));assert.equal(await (await send(control)).text(),'idle:2100');
 assert.equal(await (await send({...control,fps:2100,fpsSource:'rpt',mode:0})).text(),'idle:2100');assert.equal(status().fps,2100);assert.equal(status().fpsSource,'rpt');
 assert.equal((await send({...control,fps:14})).status,422);
 assert.equal((await send({...control,fpsSource:'rpt'})).status,422);
 const old={...control,fps:14};delete old.fpsSource;
 assert.equal(await (await send(old)).text(),'idle');assert.equal(status().fpsSource,'legacy');
 const rev=status().revision;assert.equal(await (await send({...control,probe:true})).text(),'idle');assert.equal(status().revision,rev);
});

test('Linux RPT filename and exact real engine FPS format from supplied log',async t=>{
 const dir=await temp(t),path=join(dir,'DayZServer_2026-12-05_02-48-02.RPT');
 const reader=new RptFPSReader();
 await writeFile(path,' 2:52:56 Average server FPS: 1535.50 (measured interval: 2 s)\n');
 assert.equal(await reader.poll(dir),null);
 await appendFile(path,' 2:52:58 Average server FPS: 2201.00 (measured interval: 2 s)\n');
 assert.equal(await reader.poll(dir),2201);
});
test('mixed Linux and Windows filenames select latest timestamp, not prefix',async t=>{
 const dir=await temp(t),old=join(dir,'DayZServer_x64_2026-12-04_23-59-34.RPT'),latest=join(dir,'DayZServer_2026-12-05_02-48-02.RPT');
 await writeFile(old,line(14));await writeFile(latest,line(2100));await writeFile(join(dir,'DayZServer_fake.RPT'),line(1));
 const reader=new RptFPSReader();assert.equal(await reader.poll(dir),null);
 await appendFile(old,line(14));await appendFile(latest,line(2424));assert.equal(await reader.poll(dir),2424);
 const next=join(dir,'DayZServer_x64_2026-12-05_03-00-00.RPT');await writeFile(next,line(2000));assert.equal(await reader.poll(dir),null);
 await appendFile(next,line(2001));assert.equal(await reader.poll(dir),2001);
});
