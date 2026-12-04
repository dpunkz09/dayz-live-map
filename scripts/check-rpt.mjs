import { latestRpt, RptFPSReader } from '../lib/rpt-fps.mjs';
import { open } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
const dir=process.argv[2]||process.env.DAYZ_PROFILES_DIR;
try {
 if(!dir)throw Error('Supply the profiles directory as an argument.');
 const file=await latestRpt(dir);
 if(!file)throw Error('No matching Windows or Linux DayZ RPT file found.');
 const handle=await open(file,'r');
 await handle.close();
 console.log(`Readable RPT: ${file}`);
 console.log('Checking for fresh engine FPS lines (up to 15 seconds).');
 const reader=new RptFPSReader();await reader.poll(dir);
 let success=false;
 for(let i=0;i<5;i++){
  await sleep(3000);const fps=await reader.poll(dir);
  if(fps!==null){console.log(`PASS: fresh engine FPS = ${fps}`);success=true;break;}
 }
 if(!success)throw Error('No fresh FPS samples. Confirm DayZ is running, -doLogs and logAverageFps are enabled, and this is its active profiles directory.');
}catch(e){console.error(`FAIL: ${e.message}`);process.exitCode=1;}
