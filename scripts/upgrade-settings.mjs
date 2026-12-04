// Dry-run unless --apply is supplied. Preserve all non-performance fields and never print secrets.
import {readFile,writeFile,copyFile,rename} from 'node:fs/promises';
import {constants} from 'node:fs';
const args=process.argv.slice(2);const path=args.find(x=>x!=='--apply');
if(!path||args.some(x=>x.startsWith('--')&&x!=='--apply')){console.error('Usage: node scripts/upgrade-settings.mjs <settings.json> [--apply]');process.exit(2);}
try {
 const parse=s=>JSON.parse(s.replace(/^\uFEFF/,''));
 const old=parse(await readFile(path,'utf8'));
 const preset=parse(await readFile(new URL('../../dayz/config/performance-settings.json',import.meta.url),'utf8'));
 if(!old||typeof old!=='object'||Array.isArray(old)||!Object.hasOwn(old,'Enabled')||!Object.hasOwn(old,'Endpoint')||!Object.hasOwn(old,'IngestKey'))throw new Error('invalid settings');
 const next={...old,...preset};
 console.log('Performance settings to merge (credentials and tracking toggles unchanged):');console.log(JSON.stringify(preset,null,2));
 if(!args.includes('--apply'))console.log('Dry run only. Stop DayZ, then repeat with --apply to save.');
 else {
  const backup=path+'.v020-backup-'+Date.now();const temp=path+'.v020-temp-'+Date.now();
  await copyFile(path,backup,constants.COPYFILE_EXCL);await writeFile(temp,JSON.stringify(next,null,4)+'\n',{flag:'wx',mode:0o600});await rename(temp,path);
  console.log('Saved; original settings backed up beside the file. Protect the backup because it contains the ingest key.');
 }
} catch(e){console.error('Upgrade failed ('+(e.code||e.name)+'). Check the project layout, settings path, JSON syntax and file permissions.');process.exitCode=1;}
