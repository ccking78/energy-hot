import {sql,closeDb} from "@aihot/backend/db";
import {analyzeArticle} from "@aihot/backend/editorial/analyze";
import {publishArticle} from "@aihot/backend/publication/publish";
import {processEnergyBacklog} from "@aihot/backend/energy/process-backlog";
import {energyBudget} from "@aihot/backend/energy/budget";
import {refreshDiscovery} from "@aihot/backend/energy/discovery";
import {DISCOVERY_SOURCES} from "@aihot/industry/discovery-sources";
import {stopBoss} from "@aihot/backend/jobs/queue";
const connection=await sql.reserve();let locked=false;
try{
 const [lock]=await connection`SELECT pg_try_advisory_lock(284207,3) AS ok`;if(!lock?.ok)throw new Error("Another update is running");locked=true;
 const before=await energyBudget(),saved=process.env.ENERGY_MODEL_BUDGET_CNY;
 process.env.ENERGY_MODEL_BUDGET_CNY=String(Math.min(before.limit??20,before.used+1));
 try{
  for(const s of DISCOVERY_SOURCES)await refreshDiscovery(s.id);
  const rows=await sql`SELECT a.id FROM articles a JOIN sources s ON s.id=a.source_id LEFT JOIN publications p ON p.article_id=a.id LEFT JOIN energy_analysis_data e ON e.analysis_id=p.analysis_id WHERE s.enabled AND a.source_id='energy-sun' AND a.title LIKE '%重卡光储充换%' ORDER BY a.published_at DESC`;
  for(const row of rows){const {extractArticleBody}=await import("@aihot/backend/content/extract");await extractArticleBody(row.id,false);const result=await analyzeArticle(row.id);if(result?.analysisId)await publishArticle(row.id);console.log(JSON.stringify({priority:row.id,result:result?.output}));}
  const candidates=await sql`SELECT a.id FROM articles a JOIN publications p ON p.article_id=a.id JOIN energy_analysis_data e ON e.analysis_id=p.analysis_id WHERE a.source_id='energy-anyang' AND e.disposition='candidate' AND jsonb_array_length(e.data->'issues')>0 ORDER BY a.published_at DESC LIMIT 8`;
  for(const row of candidates){try{const result=await analyzeArticle(row.id);if(result?.analysisId)await publishArticle(row.id);console.log(JSON.stringify({rechecked:row.id}));}catch(error){console.log(JSON.stringify({recheckFailed:row.id,error:String(error).slice(0,180)}));}}
  console.log(JSON.stringify(await processEnergyBacklog(30,Math.max(0,1-(await energyBudget()).used+before.used))));
  console.log(JSON.stringify({before:before.used,after:(await energyBudget()).used}));
 }finally{if(saved===undefined)delete process.env.ENERGY_MODEL_BUDGET_CNY;else process.env.ENERGY_MODEL_BUDGET_CNY=saved;}
}finally{if(locked)await connection`SELECT pg_advisory_unlock(284207,3)`;connection.release();await stopBoss();await closeDb();}
