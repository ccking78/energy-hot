import {sql} from "../db.ts";import {config} from "../config.ts";import {REPO_ROOT} from "../config.ts";import {readFileSync} from "node:fs";import path from "node:path";
import {extractArticleBody} from "../content/extract.ts";import {analyzeArticle} from "../editorial/analyze.ts";import {publishArticle} from "../publication/publish.ts";import {energyBudget} from "./budget.ts";import {BudgetExceededError} from "../providers/receipts.ts";
export const energySourceIds=()=> (JSON.parse(readFileSync(path.join(REPO_ROOT,"industry/sources.json"),"utf8")).sources as {id:string}[]).map(s=>s.id);
/** Intake keywords order the work; unmatched records remain stored and searchable by operators. */
export const ENERGY_INTAKE="光伏|储能|充电|充换电|风电|风力|售电|电力|电网|输电|变电|配电|供电|新能源|源网荷储|监理|运维|供应商|并网";
export async function processEnergyBacklog(limit=30,capCny=1){
 if(!config.modelCallsEnabled)return {status:"disabled",processed:0,waiting:0};
 const ids=energySourceIds(),before=await energyBudget();let processed=0,unconfirmed=0,failures=0,budgetLimited=false;
 // A slot shares the same monthly receipt guard, with a smaller allowance for this call.
 const saved=process.env.ENERGY_MODEL_BUDGET_CNY;
 process.env.ENERGY_MODEL_BUDGET_CNY=String(Math.min(before.limit??20,before.used+Math.max(0,Math.min(1,capCny))));
 try{
 const rows=await sql<{id:string}[]>`SELECT a.id FROM articles a JOIN sources s ON s.id=a.source_id
 WHERE a.source_id=ANY(${ids}::text[]) AND s.enabled AND s.participation_mode='editorial'
 AND a.processing_state IN('new','queued','failed') AND (a.processing_retry_at IS NULL OR a.processing_retry_at<=now())
 AND NOT EXISTS(SELECT 1 FROM analyses an WHERE an.article_id=a.id AND an.input_revision=a.revision)
 ORDER BY CASE WHEN a.title ~ '光伏|储能|充电|充换电|风电|风力|售电|电力|电网|输电|变电|配电|供电|新能源|源网荷储|并网' THEN
 CASE WHEN coalesce(a.published_at,a.discovered_at)>=now()-interval '60 days' THEN CASE WHEN a.title ~ '安阳|林州|汤阴|内黄|滑县' THEN 0 ELSE 1 END ELSE CASE WHEN a.title ~ '安阳|林州|汤阴|内黄|滑县' THEN 2 ELSE 3 END END
 WHEN a.title ~ ${ENERGY_INTAKE} THEN 4 ELSE 5 END,
 coalesce(a.published_at,a.discovered_at) DESC,a.id LIMIT ${Math.min(100,Math.max(1,limit))}`;
 for(const row of rows){
  try{
   await extractArticleBody(row.id,false);
   const [article]=await sql`SELECT body_status,title FROM articles WHERE id=${row.id}`;
   if(article?.body_status!=="ok"){
    unconfirmed++;await sql`UPDATE articles SET processing_retry_at=now()+interval '8 hours',processing_error='公开正文尚未取得，等待自动重试' WHERE id=${row.id}`;continue;
   }
   const result=await analyzeArticle(row.id);if(result?.stale||!result?.analysisId)continue;
   await publishArticle(row.id);processed++;
   console.log(JSON.stringify({phase:"analyzed",id:row.id,title:article.title,category:result.output?.category,selected:result.output?.selected}));
  }catch(error){
   if(error instanceof BudgetExceededError){budgetLimited=true;break;}
   failures++;await sql`UPDATE articles SET processing_retry_at=now()+interval '30 minutes',processing_error='自动处理暂未成功，下次更新重试' WHERE id=${row.id}`;
   // Retryable errors stay durable; no content is marked approved by a failed call.
  }
 }
 }finally{if(saved===undefined)delete process.env.ENERGY_MODEL_BUDGET_CNY;else process.env.ENERGY_MODEL_BUDGET_CNY=saved;}
 const after=await energyBudget();return {status:failures?"partial":budgetLimited?"limited":"ok",processed,unconfirmed,failures,calls:after.calls-before.calls,estimatedCny:after.used-before.used};
}
