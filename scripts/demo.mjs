import { loadWebEnv } from './load-web-env.mjs';
const {localOrigin}=loadWebEnv();
const key=process.env.INGEST_KEY;if(!key||key.length<32||key.startsWith('CHANGE_ME'))throw new Error('Set INGEST_KEY in .env.local');
const url=localOrigin;let sequence=0;
const make=(kind,n,offset)=>Array.from({length:n},(_,i)=>({id:`${offset+i}`,kind,type:kind==='loot'?'AKM':kind==='zombie'?'ZmbM_CitizenASkinny_Blue':kind==='ai'?'DemoAI':'SurvivorM_Mirek',name:kind==='player'?`Demo player ${i+1}`:'',x:1000+((i*127+offset*31)%10000)+(kind==='loot'?0:Math.sin(sequence/5+i)*120),z:1000+((i*311+offset*53)%10000),y:0,heading:0}));
async function send(channel,entities){const r=await fetch(`${url}/api/ingest`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,key,world:'takistanplus',channel,sequence,registered:entities.length,truncated:false,entities})});if(!r.ok)throw new Error(`${r.status}: ${await r.text()}`)}
while(true){sequence++;await send('actors',[...make('player',12,1),...make('ai',20,100)]);if(sequence%2===1)await send('zombies',make('zombie',200,1000));if(sequence%15===1)await send('loot',make('loot',2000,5000));console.log(`Demo snapshot ${sequence}`);await new Promise(r=>setTimeout(r,1000));}
