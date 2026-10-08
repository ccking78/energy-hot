import type { EnergyItem, EnergyResponse, EnergyData } from "@aihot/contracts/energy";
import { sql } from "../db.ts";
import { listedCondition, candidateListedCondition } from "./scope.ts";
import { finalizeEnergy } from "../energy/disposition.ts";
import { ENERGY } from "@aihot/industry/energy";
export async function loadEnergy(params:URLSearchParams,options:{now?:Date;exportAll?:boolean}={}):Promise<EnergyResponse>{
 const now=options.now??new Date();
 const filters={region:params.get("region")??ENERGY.defaultRegion,business:params.get("business")??"",category:params.get("category")??"",stage:params.get("stage")??"",deadline:params.get("deadline")??"",q:(params.get("q")??"").slice(0,150),view:params.get("view")==="candidates"?"candidates" as const:"items" as const};
 const page=Math.min(1000,Math.max(1,Number(params.get("page"))||1));
 let where=filters.view==="candidates"?sql`${candidateListedCondition(now)}`:sql`${listedCondition(now)}`;
 if(filters.category)where=sql`${where} AND p.category=${filters.category}`;
 if(filters.q)where=sql`${where} AND (p.title ILIKE ${"%"+filters.q+"%"} OR p.summary ILIKE ${"%"+filters.q+"%"})`;
 if(filters.business)where=sql`${where} AND e.data->'businesses' ? ${filters.business}`;
 if(filters.region && filters.region!=="all"){
  // Match known subdivisions while preserving the original quoted location.
  const regions=filters.region==="安阳"?[...ENERGY.anyangAreas]:filters.region==="河南"?["河南",...ENERGY.henanCities,...ENERGY.anyangAreas,"沁阳市"]:[filters.region];
  const regionPatterns=regions.map(v=>"%"+v+"%");
  // Nationwide policies remain visible: local project geography and policy coverage are separate.
  where=sql`${where} AND (
    (p.category IN ('tenders','prices','industry') AND e.data->'location'->>'value' LIKE ANY(${regionPatterns}::text[]))
    OR (p.category='prices' AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(e.data->'prices')='array' THEN e.data->'prices' ELSE jsonb_build_array(e.data->'price') END) quote
      WHERE quote->'region'->>'value' LIKE ANY(${regionPatterns}::text[])
    ))
    OR (p.category='policy' AND (e.data->'applicableArea'->>'value' LIKE ANY(${regionPatterns}::text[]) OR e.data->'applicableArea'->>'value' ~ '全国|中国|河南(省)?(全省|全境|范围|$)|全省'))
  )`;
 }
 if(filters.stage){
  const patterns:Record<string,string>={"计划":"计划","文件预公示":"预公示","资格预审":"资格预审","招标":"招标公告|采购公告|询价公告|磋商公告|谈判公告","变更":"变更|更正|澄清|补充","候选人":"候选人|评标结果","中标成交":"中标|成交","合同履约":"合同|履约","流标终止":"流标|终止|废标|撤销","重新采购":"重新|二次|三次"};
  where=patterns[filters.stage]?sql`${where} AND e.data->'stage'->>'value' ~ ${patterns[filters.stage]}`:sql`${where} AND e.data->'stage'->>'value' LIKE ${"%"+filters.stage+"%"}`;
 }
 if(filters.deadline==="upcoming")where=sql`${where} AND (e.data->>'deadlineAt')::timestamptz>${now}`;
 if(filters.deadline==="expired")where=sql`${where} AND (e.data->>'deadlineAt')::timestamptz<=${now}`;
 if(filters.deadline==="24h")where=sql`${where} AND (e.data->>'deadlineAt')::timestamptz>${now} AND (e.data->>'deadlineAt')::timestamptz<=${new Date(now.getTime()+86400000)}`;
 const from=sql`FROM publications p JOIN sources s ON s.id=p.source_id
 LEFT JOIN analyses an ON an.id=p.analysis_id
 LEFT JOIN energy_analysis_data snapshot ON snapshot.analysis_id=p.analysis_id
 LEFT JOIN energy_item_data legacy ON legacy.article_id=p.article_id AND legacy.input_revision=an.input_revision
 LEFT JOIN LATERAL (SELECT coalesce(snapshot.data,legacy.data) AS data) e ON true
 WHERE ${where}`;
 const [count]=await sql<{n:number}[]>`SELECT count(*)::int AS n ${from}`;
 const columns=sql`p.article_id AS id,p.title,p.summary,s.name AS source_name,p.url,p.category,p.published_at,p.score,p.tags,e.data,
 s.id LIKE 'energy-demo-%' AS demo`;
 const rows=await sql<any[]>`SELECT ${columns} ${from} ORDER BY p.timeline_at DESC,p.article_id DESC LIMIT ${options.exportAll?5000:20} OFFSET ${options.exportAll?0:(page-1)*20}`;
 const map=(r:any):EnergyItem=>({id:r.id,title:r.title,summary:r.summary,sourceName:r.source_name,sourceUrl:r.url,category:r.category,publishedAt:r.published_at?.toISOString()??null,score:r.score===null?null:Number(r.score),tags:r.tags??[],data:r.data?finalizeEnergy(r.data as EnergyData):null,demo:r.demo});
 const dailyRows=filters.view==="candidates"?[]:await sql<any[]>`SELECT ${columns} ${from} AND p.selected AND p.timeline_at>=${new Date(now.getTime()-86400000)}
 ORDER BY CASE p.category WHEN 'prices' THEN 0 WHEN 'tenders' THEN 1 WHEN 'policy' THEN 2 ELSE 3 END,p.score DESC NULLS LAST,p.timeline_at DESC LIMIT ${ENERGY.dailyLimit}`;
 return {items:rows.map(map),total:count!.n,page,pageCount:Math.max(1,Math.ceil(count!.n/20)),daily:dailyRows.map(map),freshness:now.toISOString(),demo:rows.some(r=>r.demo),filters};
}
function safeCsv(value:unknown):string {
 const text=String(value??""); const safe=/^[\s]*[=+@\-]/.test(text)?"'"+text:text;
 return '"'+safe.replace(/"/g,'""')+'"';
}
export function energyCsv(items:EnergyItem[]):string {
 const header=["项目名称","项目编号","标段","采购范围","项目所在地","公告阶段","文件获取截止","投标截止或开标","资格业绩要求","核实状态","来源","原文链接"];
 const rows=items.filter(i=>i.category==="tenders"&&i.data?.disposition!=="candidate").map(i=>{const d=i.data;return [d?.projectName?.value??i.title,d?.projectNumber?.value,d?.lot?.value,d?.scope?.value,d?.location?.value,d?.stage?.value,d?.documentDeadline?.value,d?.bidDeadline?.value,d?.qualification?.value,"待核实",i.sourceName,i.demo?"演示记录":i.sourceUrl];});
 return "\uFEFF"+[header,...rows].map(row=>row.map(safeCsv).join(",")).join("\r\n");
}
