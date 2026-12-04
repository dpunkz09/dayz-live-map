import test from 'node:test';import assert from 'node:assert/strict';import {secretOK,validate,put,frames,readJSON,newSession,sessionValid,revoke,cookie,acquireStream,releaseStream} from '../lib/core.mjs';
const point={id:'1',kind:'player',type:'Survivor',name:'Example',x:12,y:0,z:33,heading:0};const payload={version:1,key:'secret',world:'takistanplus',channel:'actors',sequence:1,registered:1,truncated:false,entities:[point]};
test('secret fails closed and is exact',()=>{assert(!secretOK('CHANGE_ME','CHANGE_ME'));assert(secretOK('a'.repeat(32),'a'.repeat(32)));assert(!secretOK('b'.repeat(32),'a'.repeat(32)))});
test('validation strips keys, deduplicates and rejects invalid fields',()=>{const p=validate({...payload,entities:[point,point]});assert.equal(p.entities.length,1);assert(!('key' in p));assert.equal(validate({...payload,entities:[{...point,kind:'loot'}]}),null);assert.equal(validate({...payload,entities:[{...point,x:Infinity}]}),null)});
test('cache replaces channels and resets on world change',()=>{put(validate(payload));put(validate({...payload,entities:[],sequence:2}));assert.equal(frames()[0].entities.length,0);put(validate({...payload,world:'enoch',channel:'loot',entities:[]}));assert.equal(frames().length,1);assert.equal(frames()[0].world,'enoch')});
test('bounded body reading',async()=>{const req=new Request('http://localhost',{method:'POST',headers:{'content-type':'application/json'},body:'{"a":1}'});assert.deepEqual(await readJSON(req,100),{a:1});await assert.rejects(()=>readJSON(new Request('http://localhost',{method:'POST',headers:{'content-type':'application/json'},body:'{"a":1}'}),2))});
test('sessions revoke and stream slots bounded',()=>{const token=newSession();assert(sessionValid(token));assert(cookie(token,1).includes('HttpOnly'));revoke(token);assert(!sessionValid(token));for(let i=0;i<20;i++)assert(acquireStream());assert(!acquireStream());for(let i=0;i<20;i++)releaseStream()});

test('DayZ numeric booleans normalize without accepting arbitrary values',()=>{
 for(const [value,want] of [[0,false],[1,true],[false,false],[true,true]])assert.equal(validate({...payload,truncated:value}).truncated,want);
 for(const value of [2,-1,'0','false',null,undefined])assert.equal(validate({...payload,truncated:value}),null);
});
