import {SOURCE_LINKS} from "@aihot/industry/source-links";import {sql} from "../db.ts";import {energySourceIds} from "../energy/process-backlog.ts";import {nextEnergySlot} from "../energy/updates.ts";import {SOURCE_GAPS} from "@aihot/industry/source-coverage";import {DISCOVERY_SOURCES} from "@aihot/industry/discovery-sources";import {PRICE_SOURCES} from "@aihot/industry/price-sources";import {energyBudget} from "../energy/budget.ts";import {listedCondition,candidateListedCondition} from "./scope.ts";
export async function loadUpdates(){
 const ids=[...energySourceIds(),...DISCOVERY_SOURCES.map(s=>s.id),...PRICE_SOURCES.map(s=>"energy-price-"+s.id)];
 const rows=await sql`SELECT s.id,s.name,s.config->>'url' AS url,s.last_fetch_at,s.last_ok_at,s.health,s.fail_count,
  count(a.id)::int AS collected,count(a.id) FILTER(WHERE a.processing_state IN('new','queued','failed') AND NOT EXISTS(SELECT 1 FROM analyses an WHERE an.article_id=a.id AND an.input_revision=a.revision))::int AS waiting
  FROM sources s LEFT JOIN articles a ON a.source_id=s.id WHERE s.id=ANY(${ids}::text[]) GROUP BY s.id ORDER BY s.name`;
 const prices=await sql`SELECT source_id,checked_at,last_ok_at,status FROM energy_price_sources`;
 const [latest]=await sql`SELECT slot,status,started_at,finished_at FROM energy_update_slots ORDER BY slot DESC LIMIT 1`;
 const tasks=latest?await sql`SELECT target,status,attempts,next_retry_at,result->>'status' AS outcome FROM energy_update_tasks WHERE slot=${latest.slot} ORDER BY target`:[];
 const now=new Date(),[formal]=await sql`SELECT count(*)::int AS n FROM publications p WHERE ${listedCondition(now)}`,[candidates]=await sql`SELECT count(*)::int AS n FROM publications p WHERE ${candidateListedCondition(now)}`;
 return {next:nextEnergySlot(now).toISOString(),latest:latest??null,tasks,formal:formal!.n,candidates:candidates!.n,
 sources:rows.map(r=>{const price=prices.find(p=>p.source_id===r.id),definition=PRICE_SOURCES.find(p=>"energy-price-"+p.id===r.id);return {id:r.id,name:definition?.title??r.name,url:SOURCE_LINKS[r.id]??r.url??null,collected:r.collected,waiting:r.waiting,
  checkedAt:(price?.checked_at??r.last_fetch_at)?.toISOString()??null,lastOkAt:(price?.last_ok_at??r.last_ok_at)?.toISOString()??null,
  status:price?price.status:!r.last_fetch_at?"pending":r.fail_count?"failed":"ok",indexOnly:r.id.startsWith("energy-mp-")};}),gaps:SOURCE_GAPS,budget:await energyBudget()};
}
