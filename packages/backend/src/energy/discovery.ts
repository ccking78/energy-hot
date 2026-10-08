import * as cheerio from "cheerio";import {sql} from "../db.ts";import {guardedFetch} from "../lib/http-fetch.ts";import {upsertMaterial} from "../content/materials.ts";
import {finalizeEnergy} from "./disposition.ts";import {publishArticleTx} from "../publication/publish.ts";import {EnergySchema,groundedEnergy} from "./evidence.ts";import {sha256} from "../lib/ids.ts";import {DISCOVERY_SOURCES} from "@aihot/industry/discovery-sources";
export function discoveryHints(html:string){
 const $=cheerio.load(html);return $(".txt-box").toArray().flatMap(el=>{
 const box=$(el),title=box.find("h3 a").text().replace(/\s+/g,"").trim(),snippet=box.find(".txt-info").text().replace(/\s+/g," ").trim(),account=box.find(".all-time-y2").text().trim();
 const stamp=/timeConvert\('(\d+)'\)/.exec(box.html()??"")?.[1];const date=stamp?new Date(Number(stamp)*1000):null;
 return title&&snippet?[{title,snippet,account,publishedAt:date&&Number.isFinite(date.getTime())?date:null}]:[];
 });
}
export async function refreshDiscovery(id:string){
 const source=DISCOVERY_SOURCES.find(s=>s.id===id);if(!source)throw new Error("Unknown discovery source");
 const url="https://weixin.sogou.com/weixin?type=2&query="+encodeURIComponent(source.query);
 await sql`INSERT INTO sources(id,name,kind,participation_mode,enabled,site_fulltext,syndicate_fulltext,config)
 VALUES(${id},${source.name},'external','editorial',false,false,false,${sql.json({url,discovery:true} as never)}) ON CONFLICT(id) DO NOTHING`;
 const [run]=await sql`INSERT INTO fetch_runs(source_id) VALUES(${id}) RETURNING id`;
 try{
 const response=await guardedFetch(url,{timeoutMs:20000,maxBytes:2*1024*1024});if(response.status!==200)throw new Error("HTTP "+response.status);
 const hints=discoveryHints(response.text());if(!hints.length)throw new Error("No public search hints; access check or changed layout");
 let created=0;for(const hint of hints){
  // Keep search metadata as metadata. No price or deadline is inferred from an index snippet.
  const text=hint.title+"\n"+hint.snippet;
  const grounded=groundedEnergy(EnergySchema.parse({reviewRequested:true,projectName:{value:hint.title,quote:hint.title}}),text)!;
  const energy=finalizeEnergy({...grounded,reviewStatus:"unavailable",issues:["公众号正文尚未取得，检索摘要仅为线索"]});
  await sql.begin(async tx=>{
   const material=await upsertMaterial({sourceId:id,url,title:hint.title,identityKey:"mp-hint:"+sha256(hint.account+":"+hint.title+":"+(hint.publishedAt?.toISOString()??"")),excerpt:hint.snippet,bodyStatus:"unconfirmed",publishedAt:hint.publishedAt,via:"import",backfill:"search-hint",raw:{account:hint.account,indexOnly:true}},tx);
   if(material.created)created++;
   const [article]=await tx`SELECT revision FROM articles WHERE id=${material.articleId} FOR UPDATE`;
   const [exists]=await tx`SELECT 1 FROM analyses WHERE article_id=${material.articleId} AND input_revision=${article!.revision} AND output->>'discovery'='mp-index-v2'`;
   if(!exists){
    const [an]=await tx`INSERT INTO analyses(article_id,input_revision,origin,relevance,category,title_zh,summary_zh,selected,output)
     VALUES(${material.articleId},${article!.revision},'rule','pass','tenders',${hint.title},${"公众号检索线索（"+hint.account+"）："+hint.snippet.slice(0,300)+"。正文、公告阶段及项目条件待核实。"},false,'{"discovery":"mp-index-v2"}') RETURNING id`;
    await tx`INSERT INTO energy_analysis_data(analysis_id,article_id,input_revision,data,disposition) VALUES(${an!.id},${material.articleId},${article!.revision},${tx.json(energy as never)},'candidate')`;
    await publishArticleTx(tx,material.articleId,{releasedAt:new Date()});
   }
  });
 }
 await sql`UPDATE sources SET last_fetch_at=now(),last_ok_at=now(),health='ok',fail_count=0,last_error=null WHERE id=${id}`;
 await sql`UPDATE fetch_runs SET status='ok',finished_at=now(),found_count=${hints.length},new_count=${created} WHERE id=${run!.id}`;
 return {found:hints.length,created,indexOnly:true};
 }catch(error){
  await sql`UPDATE sources SET last_fetch_at=now(),fail_count=fail_count+1,health='degraded',last_error=${String(error).slice(0,200)} WHERE id=${id}`;
  await sql`UPDATE fetch_runs SET status='failed',finished_at=now(),error=${String(error).slice(0,200)} WHERE id=${run!.id}`;throw error;
 }
}
