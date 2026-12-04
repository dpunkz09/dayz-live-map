import test from 'node:test';import assert from 'node:assert/strict';
import {acceptChunk,acceptControl,frames,status,generation,acquireStream,releaseStream} from '../lib/core.mjs';
import {POST} from '../app/api/ingest/route.js';
const point=(id,x=10,kind='player')=>({id:String(id),kind,type:'SurvivorM_Mirek',name:'Example',x,y:0,z:20,heading:0});
const chunk=(overrides={})=>({version:2,world:'takistanplus',epoch:'test-epoch',channel:'actors',sequence:1,baseSequence:0,part:0,registered:3,truncated:0,complete:0,entities:[],unchanged:[],...overrides});
const latest=()=>frames().find(f=>f.channel==='actors');
test('multi-part commit is atomic, delta references resolve, absent IDs removed',()=>{
 assert.equal(acceptChunk(chunk({entities:[point(1),point(2)]})),'ok');assert.equal(latest(),undefined);
 assert.equal(acceptChunk(chunk({part:1,complete:1,entities:[point(3)]})),'ok');assert.deepEqual(latest().entities.map(p=>p.id),['1','2','3']);
 const rev=latest().revision;
 assert.equal(acceptChunk(chunk({sequence:2,baseSequence:1,unchanged:['1']})),'ok');assert.equal(latest().revision,rev);
 assert.equal(acceptChunk(chunk({sequence:2,baseSequence:1,part:1,complete:1,entities:[point(3,40),point(4)]})),'ok');assert.deepEqual(latest().entities.map(p=>[p.id,p.x]),[['1',10],['3',40],['4',10]]);
});
test('out-of-order, incorrect baseline and unknown unchanged ID never replace last frame',()=>{
 const rev=latest().revision;
 assert.equal(acceptChunk(chunk({sequence:3,baseSequence:1,complete:1,unchanged:['1']})),'reset');
 assert.equal(acceptChunk(chunk({sequence:3,baseSequence:2,part:2,complete:1,unchanged:['1']})),'reset');
 assert.equal(acceptChunk(chunk({sequence:3,baseSequence:2,complete:1,unchanged:['missing']})),'reset');
 assert.equal(latest().revision,rev);
 assert.equal(acceptChunk(chunk({sequence:4,baseSequence:2,entities:[point(3)]})),'ok');
 // Abort sequence 4 and recover with a full sequence 5.
 assert.equal(acceptChunk(chunk({sequence:5,complete:1,entities:[point(9)]})),'ok');assert.deepEqual(latest().entities.map(p=>p.id),['9']);
 assert.equal(acceptChunk(chunk({sequence:4,complete:1,entities:[point(3)]})),'reset');
});
test('same-world restart clears old channels and preserves new-epoch stages',()=>{
 assert.equal(acceptChunk(chunk({channel:'loot',complete:1,entities:[point(100,10,'loot')]})),'ok');
 const gen=generation();
 assert.equal(acceptChunk(chunk({epoch:'restart',channel:'loot',entities:[point(200,10,'loot')]})),'ok');
 assert.equal(acceptChunk(chunk({epoch:'restart',complete:1,entities:[point(1)]})),'ok');assert.equal(generation(),gen+1);assert.equal(frames().length,1);
 assert.equal(acceptChunk(chunk({epoch:'restart',channel:'loot',part:1,complete:1,entities:[point(201,10,'loot')]})),'ok');assert.equal(frames().length,2);
 assert.deepEqual(frames().find(f=>f.channel==='loot').entities.map(p=>p.id),['200','201']);
});
test('rejects malformed protocol and oversize chunks',()=>{
 for(const overrides of [{part:-1},{baseSequence:2},{complete:2},{unchanged:['1']},{entities:Array.from({length:129},(_,i)=>point(i))},{truncated:1},{complete:1,entities:[point(1,Infinity)]}])assert.equal(acceptChunk(chunk(overrides)),'invalid');
});
const control={version:2,world:'takistanplus',epoch:'restart',channel:'control',fps:60,mode:0,scans:20,tickMaxMs:2,bytes:500,actors:3,zombies:200,loot:4000};
test('viewer lease responds to stream count, health probe cannot modify status',()=>{
 assert.equal(acceptControl(control),'idle');const rev=status().revision;
 assert.equal(acceptControl({...control,fps:1,probe:true}),'idle');assert.equal(status().revision,rev);
 assert(acquireStream());assert.equal(acceptControl({...control,mode:1}),'active');assert.equal(status().mode,1);releaseStream();assert.equal(acceptControl(control),'idle');
 assert.equal(acceptControl({...control,mode:4}),null);
});
test('v2 ingest auth, health and reset response',async()=>{
 process.env.INGEST_KEY='i'.repeat(48);
 const send=body=>POST(new Request('http://localhost/api/ingest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
 assert.equal((await send({...control,key:'bad'})).status,401);
 assert.equal(await (await send({...control,key:process.env.INGEST_KEY})).text(),'idle');
 assert.equal((await send({...chunk({epoch:'not-the-current-epoch',sequence:2,baseSequence:1,complete:1}),key:process.env.INGEST_KEY})).status,409);
});

test('new control epoch clears old frames before any snapshot, including all tracking disabled',()=>{
 const gen=generation();assert.equal(acceptControl({...control,epoch:'all-disabled',actors:0,zombies:0,loot:0}),'idle');assert.equal(generation(),gen+1);assert.equal(frames().length,0);assert.equal(status().epoch,'all-disabled');
});
test('large synthetic loot snapshot and ID-only delta stay within chunk cap and reconstruct correctly',()=>{
 const n=8000, size=96, points=Array.from({length:n},(_,i)=>point(i+1,i,'loot'));
 let fullBytes=0,deltaBytes=0;
 for(let start=0;start<n;start+=size){const b=chunk({epoch:'large',channel:'loot',registered:n,part:Math.floor(start/size),complete:start+size>=n,entities:points.slice(start,start+size)});fullBytes+=Buffer.byteLength(JSON.stringify(b));assert.equal(acceptChunk(b),'ok');}
 assert.equal(frames().find(f=>f.channel==='loot').entities.length,n);
 for(let start=0;start<n;start+=size){const b=chunk({epoch:'large',channel:'loot',registered:n,sequence:2,baseSequence:1,part:Math.floor(start/size),complete:start+size>=n,unchanged:points.slice(start,start+size).map(p=>p.id)});deltaBytes+=Buffer.byteLength(JSON.stringify(b));assert.equal(acceptChunk(b),'ok');}
 assert.equal(frames().find(f=>f.channel==='loot').entities.length,n);assert(deltaBytes<fullBytes/4);console.log(`Synthetic 8,000 unchanged points: full ${fullBytes} JSON bytes; delta ${deltaBytes} bytes (excludes transport overhead)`);
});
test('late first chunk cannot displace a newer unfinished sequence',()=>{
 const b=chunk({epoch:'large',channel:'loot',sequence:4,registered:2,entities:[point(1,1,'loot')]});
 assert.equal(acceptChunk(b),'ok');assert.equal(acceptChunk({...b,sequence:3}),'reset');assert.equal(acceptChunk(b),'reset');
 assert.equal(acceptChunk({...b,part:1,complete:1,entities:[point(2,2,'loot')]}),'ok');assert.equal(frames().find(f=>f.channel==='loot').sequence,4);
});
