// Run on the DayZ host; validates v2 without inserting any data or printing secrets.
import {readFile} from 'node:fs/promises';
const path=process.argv[2];
if(!path){console.error('Usage: node scripts/check-telemetry.mjs <DayZ settings.json>');process.exit(2);}
try {
 const cfg=JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
 if(cfg.Enabled!==true&&cfg.Enabled!==1)console.warn('WARNING: DayZ telemetry is disabled in this file.');
 if(typeof cfg.IngestKey!=='string'||cfg.IngestKey.length<32||cfg.IngestKey.startsWith('CHANGE_ME'))throw new Error('Invalid key.');
 if(typeof cfg.Endpoint!=='string')throw new Error('Invalid endpoint.');
 const base=new URL(cfg.Endpoint.endsWith('/')?cfg.Endpoint:cfg.Endpoint+'/');
 if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.search||base.hash)throw new Error('Invalid URL.');
 const url=new URL('api/ingest',base);
 console.log('Testing '+url.origin+' (api/ingest, protocol 2)');
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:2,key:cfg.IngestKey,world:'takistanplus',channel:'control',epoch:'probe',fps:60,mode:0,scans:0,tickMaxMs:0,bytes:0,actors:0,zombies:0,loot:0,probe:true}),redirect:'manual',signal:AbortSignal.timeout(10000)});
 const reply=(await response.text()).trim();console.log('HTTP '+response.status);
 if(response.status===200&&['active','idle'].includes(reply)){console.log('PASS: endpoint, key and v2 protocol accepted. Viewer state: '+reply+'. No live cache changed.');}
 else {console.error(({401:'Ingest key mismatch or web key not configured correctly.',400:'Invalid body or content type.',422:'Schema rejected; verify v0.2.0 is built and running.',404:'Wrong endpoint or missing ingest route.'})[response.status]||'Unexpected response; check proxy, URL and web logs.');process.exitCode=1;}
} catch(e){console.error('Probe failed: '+(e.cause?.code||e.name)+'. Check settings path, JSON syntax, endpoint and network.');process.exitCode=1;}
