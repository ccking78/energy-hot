import {sql} from "../db.ts";import {collectSource} from "../sources/collect.ts";import {PRICE_SOURCES} from "@aihot/industry/price-sources";import {DISCOVERY_SOURCES} from "@aihot/industry/discovery-sources";
import {refreshPriceSource} from "./price-fetch.ts";import {refreshDiscovery} from "./discovery.ts";import {energyBudget} from "./budget.ts";import {processEnergyBacklog,energySourceIds} from "./process-backlog.ts";
/** Most recent 08:00/16:00 Beijing slot. Startup merges all missed slots into this one fetch. */
export function energySlot(now=new Date()){
 const bj=new Date(now.getTime()+8*3600000),day=bj.toISOString().slice(0,10),hour=bj.getUTCHours();
 if(hour>=16)return new Date(day+"T16:00:00+08:00");
 if(hour>=8)return new Date(day+"T08:00:00+08:00");
 const previous=new Date(bj.getTime()-86400000).toISOString().slice(0,10);return new Date(previous+"T16:00:00+08:00");
}
export function nextEnergySlot(now=new Date()){
 const bj=new Date(now.getTime()+8*3600000),day=bj.toISOString().slice(0,10),hour=bj.getUTCHours();
 if(hour<8)return new Date(day+"T08:00:00+08:00");if(hour<16)return new Date(day+"T16:00:00+08:00");
 return new Date(new Date(bj.getTime()+86400000).toISOString().slice(0,10)+"T08:00:00+08:00");
}
export async function energyUpdateTick(options:{now?:Date;maxTasks?:number;targets?:string[];run?:(target:string)=>Promise<unknown>}={}){
 if(process.env.COLLECT_ENABLED!=="true")return {status:"disabled",worked:0};
 const now=options.now??new Date(),slot=energySlot(now),connection=await sql.reserve();
 let locked=false;
 try{
  const [lock]=await connection`SELECT pg_try_advisory_lock(284207,3) AS ok`;if(!lock?.ok)return {status:"busy",worked:0};locked=true;
  const targets=options.targets??[...energySourceIds().map(id=>"news:"+id),...DISCOVERY_SOURCES.map(s=>"discovery:"+s.id),...PRICE_SOURCES.map(s=>"price:"+s.id),"analysis"];
  await sql.begin(async tx=>{
   await tx`UPDATE energy_update_tasks SET status='superseded',lease_until=null WHERE slot<${slot} AND status IN('pending','running','failed')`;
   await tx`UPDATE energy_update_slots SET status='superseded',finished_at=${now} WHERE slot<${slot} AND status='running'`;
   await tx`INSERT INTO energy_update_slots(slot,started_at) VALUES(${slot},${now}) ON CONFLICT DO NOTHING`;
   for(const target of targets)await tx`INSERT INTO energy_update_tasks(slot,target) VALUES(${slot},${target}) ON CONFLICT DO NOTHING`;
   await tx`UPDATE energy_update_tasks SET status=CASE WHEN attempts>=3 THEN 'failed' ELSE 'pending' END,error='更新进程中断，自动恢复',lease_until=null
    WHERE slot=${slot} AND status='running' AND lease_until<=${now}`;
  });
  const tasks=await sql<{target:string;attempts:number}[]>`SELECT target,attempts FROM energy_update_tasks WHERE slot=${slot}
   AND (status='pending' OR(status='failed' AND attempts<3 AND next_retry_at<=${now}))
   ORDER BY CASE WHEN target='analysis' THEN 2 WHEN target LIKE 'price:%' THEN 1 ELSE 0 END,target LIMIT ${options.maxTasks??3}`;
  let worked=0;
  for(const task of tasks){
   await sql`UPDATE energy_update_tasks SET status='running',attempts=attempts+1,lease_until=${new Date(now.getTime()+30*60000)},error=null WHERE slot=${slot} AND target=${task.target}`;
   try{
    const run=options.run??(async(target:string)=>{
     if(target.startsWith("news:")){const r=await collectSource(target.slice(5),{queue:false});if(r.status!=="ok")throw new Error(r.error??"source failed");return r;}
     if(target.startsWith("price:"))return refreshPriceSource(target.slice(6));
     if(target.startsWith("discovery:"))return refreshDiscovery(target.slice(10));
     return processEnergyBacklog(Number(process.env.ENERGY_ANALYSIS_BATCH??30),1);
    });
    const result=await run(task.target);
    if(result&&typeof result==="object"&&"status" in result&&result.status==="disabled")throw new Error("Automatic analysis is not enabled");
    await sql`UPDATE energy_update_tasks SET status='ok',lease_until=null,next_retry_at=null,finished_at=now(),result=${sql.json((result??{}) as never)} WHERE slot=${slot} AND target=${task.target}`;
   }catch(error){
    await sql`UPDATE energy_update_tasks SET status='failed',lease_until=null,next_retry_at=${new Date(now.getTime()+[5,15,30][Math.min(task.attempts,2)]!*60000)},error=${String(error).slice(0,300)} WHERE slot=${slot} AND target=${task.target}`;
   }
   worked++;
  }
  const [remaining]=await sql`SELECT count(*) FILTER(WHERE status='pending' OR status='running' OR(status='failed' AND attempts<3))::int AS pending,
   count(*) FILTER(WHERE status='failed' OR(status='ok' AND result->>'status' IN('partial','limited')))::int AS failed FROM energy_update_tasks WHERE slot=${slot}`;
  const status=remaining!.pending?"running":remaining!.failed?"partial":"ok";
  await sql`UPDATE energy_update_slots SET status=${status},finished_at=CASE WHEN ${status}='running' THEN null ELSE now() END WHERE slot=${slot}`;
  return {status,slot:slot.toISOString(),worked,pending:remaining!.pending,failed:remaining!.failed};
 }finally{if(locked)await connection`SELECT pg_advisory_unlock(284207,3)`;connection.release();}
}
