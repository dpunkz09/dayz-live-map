// Read only newly appended engine FPS lines; never report historic samples as live.
import {readdir,open} from 'node:fs/promises';
import {join} from 'node:path';
const MAX_READ=65536, TTL=15000, MAX_GAP=35000;
// Windows uses DayZServer_x64; Linux uses DayZServer. Sort by timestamp, not prefix.
const RPT_NAME=/^DayZServer(?:_x64)?_(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})\.rpt$/i;
export async function latestRpt(dir){
  const files=(await readdir(dir,{withFileTypes:true})).filter(e=>e.isFile()&&RPT_NAME.test(e.name)).map(e=>({name:e.name,stamp:e.name.match(RPT_NAME)[1]}));
  files.sort((a,b)=>a.stamp.localeCompare(b.stamp)||a.name.localeCompare(b.name));
  return files.length?join(dir,files.at(-1).name):null;
}
export function parseFPS(line){
  const match=line.match(/\bAverage\s+server\s+FPS\s*[:=]\s*(\d+(?:[.,]\d+)?)(?=\s|$)/i);
  if(!match)return null;
  const value=Number(match[1].replace(',','.'));
  return Number.isFinite(value)&&value>0&&value<=100000?Math.max(1,Math.floor(value)):null;
}
export class RptFPSReader {
  constructor(clock=Date.now){this.clock=clock;this.reset('');this.pending=null;}
  reset(dir){this.dir=dir;this.path='';this.offset=0;this.fragment='';this.sample=null;this.seenAt=0;this.lastPoll=null;}
  async poll(dir){
    if(this.pending)return this.pending;
    this.pending=this.read(dir).finally(()=>{this.pending=null;});return this.pending;
  }
  async read(dir){
    if(typeof dir!=='string'||!dir.trim()){this.reset('');return null;}
    const now=this.clock();
    if(dir!==this.dir||(this.lastPoll!==null&&now-this.lastPoll>MAX_GAP))this.reset(dir);
    this.lastPoll=now;
    try{
      const path=await latestRpt(dir);
      if(!path){this.reset(dir);return null;}
      const file=await open(path,'r');
      try{
        const stat=await file.stat();
        if(path!==this.path||stat.size<this.offset){
          // Attach at EOF on startup, rotation or truncation. Wait for fresh samples.
          this.path=path;this.offset=stat.size;this.fragment='';this.sample=null;this.seenAt=0;return null;
        }
        if(stat.size>this.offset){
          let start=this.offset;let dropped=false;
          if(stat.size-start>MAX_READ){start=stat.size-MAX_READ;this.fragment='';dropped=true;}
          const buf=Buffer.alloc(stat.size-start);const {bytesRead}=await file.read(buf,0,buf.length,start);this.offset=start+bytesRead;
          let data=this.fragment+buf.subarray(0,bytesRead).toString('utf8');
          if(dropped){const cut=data.indexOf('\n');data=cut<0?'':data.slice(cut+1);}
          const lines=data.split('\n');this.fragment=(lines.pop()??'').slice(-4096);
          for(const line of lines){const fps=parseFPS(line);if(fps!==null){this.sample=fps;this.seenAt=now;}}
        }
        return this.sample!==null&&now-this.seenAt<=TTL&&now-stat.mtimeMs<=TTL?this.sample:null;
      }finally{await file.close();}
    }catch{this.reset(dir);return null;}
  }
}
const reader=new RptFPSReader();
export const getEngineFPS=dir=>reader.poll(dir);
