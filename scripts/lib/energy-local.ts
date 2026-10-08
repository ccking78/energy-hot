import path from "node:path";
import {spawn,type ChildProcess} from "node:child_process";
import {mkdir,readFile,writeFile,readdir,rm,cp,rename,stat} from "node:fs/promises";
import {randomUUID,createHash} from "node:crypto";
import {parseEnv} from "node:util";
import {createConnection} from "node:net";
export const ROOT=path.resolve(import.meta.dirname,"../..");
const WORK=path.dirname(ROOT);
export const PATHS={
 runtime:path.join(ROOT,".data/local-runtime"),
 backups:path.join(WORK,"energy-hot-backups"),
 logs:path.join(WORK,"energy-hot-logs"),
 pgBin:path.join(WORK,"energy-hot-tools/node_modules/@embedded-postgres/windows-x64/native/bin"),
 pgTools:path.join(WORK,"energy-hot-pg-client/pgsql/bin"),
 pgData:path.join(WORK,"energy-hot-tools/pg-data"),
 tunnel:path.resolve(ROOT,"../../downloads/energy-hot/cloudflared-2026.9.3.exe"),
 entry:path.resolve(ROOT,"../../outputs/EnergyHot_当前访问入口.md")
};
export const dayKey=(now=new Date())=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
export function managedChild(root:string,...parts:string[]):string {
 const base=path.resolve(root),target=path.resolve(base,...parts);
 if(!target.startsWith(base+path.sep))throw new Error("Path outside managed directory");
 return target;
}
export function restoreDatabaseName(name:string):string {
 if(!/^energy_hot_[a-z0-9_]+_test$/.test(name))throw new Error("Restore target must be a new energy_hot_*_test database");
 return name;
}
export function scrubLog(line:string,env:NodeJS.ProcessEnv):string {
 let clean=line.replace(/(postgres(?:ql)?:\/\/)[^@\s]+@/g,"$1[redacted]@");
 for(const [key,value] of Object.entries(env))if(/KEY|SECRET|PASSWORD|TOKEN/.test(key)&&value&&value.length>=6)clean=clean.split(value).join("[redacted]");
 return clean;
}
export async function portReady(port:number):Promise<boolean> {
 return new Promise(resolve=>{
  const socket=createConnection({host:"127.0.0.1",port});
  const finish=(ready:boolean)=>{socket.destroy();resolve(ready)};
  socket.once("connect",()=>finish(true));socket.once("error",()=>finish(false));socket.setTimeout(1000,()=>finish(false));
 });
}
export async function readEnvironment(file:string):Promise<NodeJS.ProcessEnv> {
 return {...process.env,...parseEnv(await readFile(path.join(ROOT,file),"utf8"))};
}
function pgEnvironment(env:NodeJS.ProcessEnv):NodeJS.ProcessEnv {
 const u=new URL(env.DATABASE_URL!);
 if(!["127.0.0.1","localhost"].includes(u.hostname)||u.port!=="15439")throw new Error("Expected Energy Hot loopback database");
 return {...env,PGHOST:"127.0.0.1",PGPORT:u.port,PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGDATABASE:u.pathname.slice(1),PGCONNECT_TIMEOUT:"10"};
}
export async function command(exe:string,args:string[],env:NodeJS.ProcessEnv=process.env):Promise<string> {
 return new Promise((resolve,reject)=>{
  const child=spawn(exe,args,{cwd:ROOT,env,windowsHide:true,stdio:["ignore","pipe","pipe"]});
  let out="",err="";
  child.stdout.on("data",chunk=>{out+=chunk.toString()});child.stderr.on("data",chunk=>{err+=chunk.toString()});
  child.once("error",()=>reject(new Error(path.basename(exe)+" could not start")));
  child.once("exit",code=>code===0?resolve(out):reject(new Error(path.basename(exe)+" failed ("+code+"): "+scrubLog(err,env).slice(-500))));
 });
}
async function backups():Promise<string[]> {
 await mkdir(PATHS.backups,{recursive:true});
 return (await readdir(PATHS.backups)).filter(n=>/^backup-[0-9T-]+Z$/.test(n)).sort().reverse();
}
export async function backupLocal(env:NodeJS.ProcessEnv,force=false):Promise<{directory:string;skipped:boolean}> {
 const list=await backups();
 if(!force&&list[0]) {
  const manifest=JSON.parse(await readFile(managedChild(PATHS.backups,list[0],"manifest.json"),"utf8")) as {day:string};
  if(manifest.day===dayKey())return {directory:managedChild(PATHS.backups,list[0]),skipped:true};
 }
 const name="backup-"+new Date().toISOString().replace(/[:.]/g,"-");
 const staging=managedChild(PATHS.backups,"pending-"+randomUUID()),target=managedChild(PATHS.backups,name);
 await mkdir(staging);
 try {
  const pg=pgEnvironment(env),dump=path.join(staging,"database.dump");
  await command(path.join(PATHS.pgTools,"pg_dump.exe"),["-Fc","--no-owner","--no-acl","-f",dump],pg);
  await command(path.join(PATHS.pgTools,"pg_restore.exe"),["--list",dump],pg);
  const uploads=path.join(env.AIHOT_DATA_DIR??path.join(ROOT,".data"),"uploads");
  const hasUploads=await stat(uploads).then(s=>s.isDirectory()).catch(()=>false);
  if(hasUploads)await cp(uploads,path.join(staging,"uploads"),{recursive:true,preserveTimestamps:true});
  const bytes=await readFile(dump);
  await writeFile(path.join(staging,"manifest.json"),JSON.stringify({version:1,createdAt:new Date().toISOString(),day:dayKey(),database:pg.PGDATABASE,sha256:createHash("sha256").update(bytes).digest("hex"),uploads:hasUploads},null,2));
  await rename(staging,target);
  for(const old of (await backups()).slice(3))await rm(managedChild(PATHS.backups,old),{recursive:true});
  return {directory:target,skipped:false};
 }catch(e){await rm(staging,{recursive:true,force:true});throw e;}
}
export async function restoreBackup(directory:string,name:string,env:NodeJS.ProcessEnv):Promise<void> {
 restoreDatabaseName(name);
 const folder=managedChild(PATHS.backups,path.basename(directory));
 if(path.resolve(directory)!==folder||!/^backup-[0-9T-]+Z$/.test(path.basename(folder)))throw new Error("Unmanaged backup");
 const dump=path.join(folder,"database.dump"),manifest=JSON.parse(await readFile(path.join(folder,"manifest.json"),"utf8")) as {sha256:string;uploads:boolean};
 if(createHash("sha256").update(await readFile(dump)).digest("hex")!==manifest.sha256)throw new Error("Backup checksum mismatch");
 const pg=pgEnvironment(env);
 // createdb fails if the name already exists; no existing database is overwritten.
 await command(path.join(PATHS.pgTools,"createdb.exe"),[name],pg);
 await command(path.join(PATHS.pgTools,"pg_restore.exe"),["--exit-on-error","--no-owner","--no-acl","-d",name,dump],pg);
 if(manifest.uploads)await cp(path.join(folder,"uploads"),managedChild(PATHS.runtime,"restored-uploads-"+name),{recursive:true,errorOnExist:true,force:false});
}
export async function pruneLogs(now=Date.now()):Promise<void> {
 await mkdir(PATHS.logs,{recursive:true});
 for(const file of await readdir(PATHS.logs)) {
  if(!/^[a-z-]+-\d{4}-\d{2}-\d{2}\.log$/.test(file))continue;
  const target=managedChild(PATHS.logs,file);
  if((await stat(target)).mtimeMs<now-30*86400000)await rm(target);
 }
}
export type RuntimeState={id:string;pid:number;phase:string;url:string|null;startedAt:string;heartbeat:string;services:Record<string,number>;backup?:string;error?:string};
const statePath=path.join(PATHS.runtime,"state.json");
export async function runtimeState():Promise<RuntimeState|null>{
 return readFile(statePath,"utf8").then(s=>JSON.parse(s) as RuntimeState).catch(()=>null);
}
export async function controllerIsAlive(pid:number):Promise<boolean> {
 if(!Number.isSafeInteger(pid)||pid<=0)return false;
 const marker=path.join(ROOT,"scripts","energy-local-runtime.ts");
 if(process.platform==="win32") {
  const quoted=marker.replace(/'/g,"''");
  const script="$taskProcess=Get-CimInstance Win32_Process -Filter 'ProcessId="+pid+"'; Write-Output ([bool]($taskProcess -and $taskProcess.Name -eq 'node.exe' -and $taskProcess.CommandLine -and $taskProcess.CommandLine.IndexOf('"+quoted+"',[StringComparison]::OrdinalIgnoreCase) -ge 0))";
  return (await command(path.join(process.env.SystemRoot??"C:/Windows","System32/WindowsPowerShell/v1.0/powershell.exe"),["-NoProfile","-NonInteractive","-Command",script])).trim()==="True";
 }
 try {
  const line=process.platform==="linux"?await readFile("/proc/"+pid+"/cmdline","utf8"):await command("ps",["-p",String(pid),"-o","command="]);
  return line.includes(marker);
 }catch{return false;}
}
export async function requestStop():Promise<void> {
 const state=await runtimeState();
 if(!state||["stopped","failed"].includes(state.phase))return;
 await writeFile(managedChild(PATHS.runtime,"stop-"+state.id),"stop");
}
const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function runRuntime(external:boolean,withoutUpdates=false):Promise<void> {
 await mkdir(PATHS.runtime,{recursive:true});await mkdir(PATHS.logs,{recursive:true});
 const state:RuntimeState={id:randomUUID(),pid:process.pid,phase:"starting",url:null,startedAt:new Date().toISOString(),heartbeat:new Date().toISOString(),services:{}};
 const previous=await runtimeState();
 if(previous&&!["stopped","failed"].includes(previous.phase)) {
  if(await controllerIsAlive(previous.pid))throw new Error("Another local controller is running");
 }
 const lock=path.join(PATHS.runtime,"run.lock");
 try {await writeFile(lock,state.id,{flag:"wx"});}catch(e) {
  if((e as NodeJS.ErrnoException).code!=="EEXIST")throw e;
  const info=await stat(lock);if(Date.now()-info.mtimeMs<120000)throw new Error("Startup already in progress");
  await rm(lock);await writeFile(lock,state.id,{flag:"wx"});
 }
 const persist=async()=>{state.heartbeat=new Date().toISOString();await writeFile(statePath+".tmp",JSON.stringify(state,null,2));await rename(statePath+".tmp",statePath)};
 let env=await readEnvironment(".env.preview"),children=new Map<string,ChildProcess>(),logs=Promise.resolve(),pgOwned=false;
 const stopFile=managedChild(PATHS.runtime,"stop-"+state.id),updateStop=managedChild(PATHS.runtime,"updates-stop-"+state.id);
 const log=(name:string,line:string,sourceEnv:NodeJS.ProcessEnv=env)=>{
  const target=managedChild(PATHS.logs,name+"-"+dayKey()+".log"),value=scrubLog(line,sourceEnv);
  logs=logs.then(()=>writeFile(target,value+"\n",{flag:"a"})).catch(()=>{state.error="Runtime log write failed"});
 };
 function start(name:string,exe:string,args:string[],childEnv=env,cwd=ROOT,onLine?:(line:string)=>void):ChildProcess {
  const child=spawn(exe,args,{cwd,env:childEnv,windowsHide:true,stdio:["ignore","pipe","pipe"]});children.set(name,child);
  if(child.pid)state.services[name]=child.pid;
  for(const stream of [child.stdout,child.stderr]) {
   let pending="";stream.on("data",chunk=>{pending+=chunk.toString();const lines=pending.split(/\r?\n/);pending=lines.pop()!;for(const line of lines){log(name,line,childEnv);onLine?.(line);}});
   stream.on("end",()=>{if(pending){log(name,pending,childEnv);onLine?.(pending);}});
  }
  child.once("error",()=>{state.error=name+" failed to start"});
  child.once("exit",code=>{log("controller",name+" exited "+code);});
  return child;
 }
 let stopping=false;
 process.once("SIGINT",()=>{stopping=true});process.once("SIGTERM",()=>{stopping=true});
 try {
  await persist();
  if(await portReady(3000)||await portReady(3001))throw new Error("Web/API ports are occupied; stop the prior Energy Hot preview first");
  const accounts=JSON.parse(await readFile(path.join(PATHS.runtime,"accounts.json"),"utf8")) as {adminPassword:string;sessionSecret?:string;imageSecret?:string};
  if(!accounts.sessionSecret){accounts.sessionSecret=randomUUID()+randomUUID();accounts.imageSecret=randomUUID()+randomUUID();await writeFile(path.join(PATHS.runtime,"accounts.json"),JSON.stringify(accounts,null,2),{mode:0o600});}
  env={...env,NODE_ENV:"production",ENERGY_PRIVATE:"false",DEV_AUTH_ROLE:"",ADMIN_PASSWORD:accounts.adminPassword,INGEST_TOKEN:"",SESSION_SECRET:accounts.sessionSecret,IMG_PROXY_SIGN_SECRET:accounts.imageSecret,API_HOST:"127.0.0.1",WEB_HOST:"127.0.0.1",API_PORT:"3001",WEB_PORT:"3000",API_BASE_URL:"http://127.0.0.1:3001",COLLECT_ENABLED:"false",MODEL_CALLS_ENABLED:"false",FEISHU_CONTENT_PUSH_ENABLED:"false",INDEXNOW_SUBMIT_ENABLED:"false"};
  for(const key of Object.keys(env))if(key.startsWith("DEV_AUTH_"))delete env[key];
  if(await portReady(15439))await command(path.join(PATHS.pgBin,"pg_ctl.exe"),["-D",PATHS.pgData,"status"],env);
  else await command(path.join(PATHS.pgBin,"pg_ctl.exe"),["-D",PATHS.pgData,"-l",path.join(PATHS.logs,"postgres-"+dayKey()+".log"),"-o","-p 15439 -h 127.0.0.1","-w","-t","180","start"],env);
  pgOwned=true;
  const backup=await backupLocal(env);state.backup=backup.directory;
  let url="http://localhost:3000";
  if(external) {
   await writeFile(path.join(PATHS.runtime,"quick.yml"),"{}\n");
   let tunnelUrl:string|null=null;
   const tunnel=start("tunnel",PATHS.tunnel,["tunnel","--config",path.join(PATHS.runtime,"quick.yml"),"--no-autoupdate","--protocol","http2","--url","http://127.0.0.1:3000"],env,ROOT,line=>{
    const found=line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(found)tunnelUrl=found[0];
   });
   const deadline=Date.now()+90000;
   while(!tunnelUrl&&Date.now()<deadline&&!stopping&&tunnel.exitCode===null)await wait(500);
   if(!tunnelUrl)throw new Error("Free HTTPS tunnel did not provide an address; see tunnel log");
   url=tunnelUrl;
  }
  env={...env,SITE_URL:url,ENERGY_LOCAL_ORIGIN:"http://localhost:3000",TRUST_PROXY:external?"true":"false"};
  await writeFile(path.join(PATHS.runtime,"site.env"),"SITE_URL="+url+"\nENERGY_LOCAL_ORIGIN=http://localhost:3000\nENERGY_PRIVATE=false\n",{mode:0o600});
  start("api",process.execPath,["apps/api/src/main.ts"]);
  const apiDeadline=Date.now()+60000;
  while(!await portReady(3001)&&Date.now()<apiDeadline&&!stopping)await wait(300);
  if(!await portReady(3001))throw new Error("API did not become ready");
  start("web",process.execPath,["server.ts"],env,path.join(ROOT,"apps/web"));
  const webDeadline=Date.now()+60000;
  while(!await portReady(3000)&&Date.now()<webDeadline&&!stopping)await wait(300);
  if(!await portReady(3000))throw new Error("Web did not become ready");
  if(!withoutUpdates) {
   const updateEnv={...await readEnvironment(".env.updates"),SITE_URL:url,ENERGY_PRIVATE:"false",DEV_AUTH_ROLE:"",ENERGY_LOCAL_STOP_FILE:updateStop};
   start("updates",process.execPath,["scripts/energy-auto-update.ts"],updateEnv);
  }
  state.url=url;state.phase="running";await persist();
  await mkdir(path.dirname(PATHS.entry),{recursive:true});
  await writeFile(PATHS.entry,"# Energy Hot当前访问入口\n\n网址："+url+"\n\n生成时间："+new Date().toISOString()+"\n\n首页、资讯、价格参考和导出无需登录，打开网址即可阅读。管理后台仍需管理员登录，凭据见同目录的《EnergyHot_第四批_试用账户_仅本地保管.md》；请勿公开分享该文件。\n\n免费外网地址只在本次服务运行期间有效。重新启动外网服务会生成新网址。电脑、网络及服务须保持运行。\n\n启动、状态、停止：同目录下的EnergyHot本机控制脚本。\n");
  console.log("Energy Hot ready: "+url);
  let maintenanceAt=0;
  while(!stopping) {
   if(await stat(stopFile).then(()=>true).catch(()=>false))break;
   for(const [name,child] of children)if(child.exitCode!==null)throw new Error(name+" stopped; restart the local controller");
   if(Date.now()-maintenanceAt>60000) {
    await pruneLogs();const b=await backupLocal(env);state.backup=b.directory;await command(process.execPath,["scripts/energy-local-retention.ts"],env);maintenanceAt=Date.now();
   }
   await persist();await wait(1500);
  }
  state.phase="stopping";
 }catch(e){state.phase="failed";state.error=scrubLog(String(e),env);log("controller",state.error);}
 finally {
  const failed=state.phase==="failed";await persist();
  for(const name of ["tunnel","web","api"]){const c=children.get(name);if(c&&c.exitCode===null)c.kill();}
  const updater=children.get("updates");
  if(updater&&updater.exitCode===null) {
   await writeFile(updateStop,"stop");
   while(updater.exitCode===null)await wait(500);
  }
  if(pgOwned)await command(path.join(PATHS.pgBin,"pg_ctl.exe"),["-D",PATHS.pgData,"-m","fast","-w","-t","60","stop"],env).catch(()=>{state.error="Database stop failed; check local logs"});
  state.phase=failed?"failed":"stopped";state.url=null;await persist();await logs;
  await rm(lock,{force:true});await rm(stopFile,{force:true});await rm(updateStop,{force:true});
  await writeFile(PATHS.entry,"# Energy Hot当前访问入口\n\n服务已停止，前次免费网址已失效。请使用本机控制脚本启动，并查看本文件里的新网址。\n");
 }
}
