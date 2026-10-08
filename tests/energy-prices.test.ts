import {tag,stub} from "./setup.ts";
import assert from "node:assert/strict";
import {after,before,test} from "node:test";
import {sql,closeDb} from "@aihot/backend/db";
import {EnergySchema,groundedEnergy} from "@aihot/backend/energy/evidence";
import {finalizeEnergy} from "@aihot/backend/energy/disposition";
import {groundedSummary} from "@aihot/backend/energy/summary";
import {loadEnergy,energyCsv} from "@aihot/backend/publication/energy";
import {loadItemDetail} from "@aihot/backend/publication/detail";
import {loadItemShare} from "@aihot/backend/publication/og";
import {itemAvailability} from "@aihot/backend/publication/availability";
import {candidates,composeDaily} from "@aihot/backend/reports/compose";
import {analyzeArticle} from "@aihot/backend/editorial/analyze";
import {upsertMaterial} from "@aihot/backend/content/materials";
import {loadReport,listReports,reportIndexRows,v1Daily,v1Dailies} from "@aihot/backend/publication/reports";
import {buildApp} from "../apps/api/src/app.ts";
import {stopBoss} from "@aihot/backend/jobs/queue";
import type {EnergyData} from "@aihot/contracts/energy";

const T=tag(),SOURCE="energy-prices-"+T;
const fields={subject:"储能系统",amount:"0.58",unit:"元/Wh",currency:"人民币",region:"河南安阳",asOf:"2026-09-30",specification:"两小时液冷系统",serviceScope:"交流侧系统不含土建",taxBasis:"含税",kind:"中标候选报价",lot:"一标段",supplier:"甲供应商"};
const material=Object.values(fields).join("；")+"；乙供应商；0.60；二标段；-0.01";
function price(changes:Record<string,string|null>={}) {
 return Object.fromEntries(Object.entries({...fields,...changes}).map(([key,value])=>[key,value===null?null:{value,quote:material}]));
}
function data(raw:unknown):EnergyData{return groundedEnergy(EnergySchema.parse(raw),material)!;}
const app=await buildApp();
before(async()=>{await sql`INSERT INTO sources(id,name,kind,participation_mode) VALUES(${SOURCE},'Price test','external','editorial')`;});
after(async()=>{await sql`DELETE FROM reports WHERE key LIKE ${"batch1-"+T+"%"} OR key='2031-01-02'`;await app.close();await stopBoss();await closeDb();});
let n=0;
async function fixture(d:EnergyData,category="prices",visibility="public",visibleAfter=new Date(Date.now()-1000)) {
 const id="batch1-"+T+"-"+(++n);
 await sql`INSERT INTO articles(id,source_id,identity_key,url,title,discovered_at,timeline_at,body_status)
 VALUES(${id},${SOURCE},${id},'https://example.com/price',${id},now(),now(),'none')`;
 const [an]=await sql`INSERT INTO analyses(article_id,input_revision,origin,relevance,category,score,selected)
 VALUES(${id},1,'rule','pass',${category},90,true) RETURNING id`;
 await sql`INSERT INTO publications(article_id,analysis_id,visibility,eligible,selected,title,summary,category,score,source_id,channel,url,discovered_at,timeline_at,sort_at,visible_after)
 VALUES(${id},${an!.id},${visibility},true,true,${id},'verified summary',${category},90,${SOURCE},'news','https://example.com/price',now(),now(),now(),${visibleAfter})`;
 await sql`INSERT INTO energy_analysis_data(analysis_id,article_id,input_revision,data,disposition)
 VALUES(${an!.id},${id},1,${sql.json(d as never)},${d.disposition})`;
 await sql`INSERT INTO energy_item_data(article_id,input_revision,data) VALUES(${id},1,${sql.json(d as never)})`;
 return {id,analysisId:an!.id};
}
const params=(view="items")=>new URLSearchParams({region:"all",q:"batch1-"+T,view});

test("one source preserves distinct bidders, amounts and lots without collapsing prices",()=>{
 const d=data({prices:[price(),price({supplier:"乙供应商",amount:"0.60",lot:"二标段"})]});
 assert.equal(d.disposition,"ready");assert.equal(d.prices.length,2);
 assert.deepEqual(d.prices.map(p=>[p.amount!.value,p.supplier!.value,p.lot!.value]),[["0.58","甲供应商","一标段"],["0.60","乙供应商","二标段"]]);
 assert.equal(d.comparisonKey,null,"the article itself is not one comparable quote");
 const summary=groundedSummary("prices",d,"储能候选报价")!;
 for(const value of ["0.58","0.60","甲供应商","乙供应商","一标段","二标段"])assert.ok(summary.includes(value),value);
});
test("missing tax conditions stay a reference without triggering artificial uncertainty",()=>{
 const d=data({prices:[price({taxBasis:null})]});
 assert.equal(d.disposition,"reference");assert.equal(d.reviewRequested,false);
 assert.equal(d.prices[0]!.comparable,false);assert.equal(d.prices[0]!.comparisonKey,null);
 assert.ok(d.prices[0]!.missing.includes("taxBasis"));
});
test("missing unit, object or price nature is a candidate even when other fields are complete",()=>{
 const cases:Record<string,string|null>[]=[{unit:null},{subject:null,specification:null},{kind:null}];
 for(const changes of cases){
  const d=data({prices:[price(changes)]});assert.equal(d.disposition,"candidate");assert.equal(d.reviewRequested,true);
 }
});
test("an unsupported nested amount cannot remain a ready quote",()=>{
 const d=data({prices:[{...price(),amount:{value:"99.99",quote:"99.99元/Wh"}}]});
 assert.equal(d.prices[0]!.amount,null);assert.equal(d.disposition,"candidate");
 assert.ok(d.issues.some(issue=>issue.includes("prices.0.amount")));
});
test("malformed quote rows and over-limit arrays are candidates, rather than silently empty accepted data",()=>{
 for(const prices of [["bad"],[null],[{...price(),amount:"0.58"}],Array.from({length:41},()=>price())]){
  const d=data({prices});assert.equal(d.disposition,"candidate");assert.ok(d.issues.length);
 }
});
test("a reviewed result with unresolved evidence remains a candidate",()=>{
 const d=data({prices:[price()],reviewRequested:true});
 assert.equal(finalizeEnergy({...d,reviewStatus:"reviewed"}).disposition,"candidate");
 assert.equal(finalizeEnergy({...data({prices:[price()]}),reviewStatus:"unavailable"}).disposition,"candidate");
});
test("legacy single-price data adapts to one quote and preserves the original evidence",()=>{
 const d=data({price:price({subject:null})});assert.equal(d.prices.length,1);
 assert.equal(d.price!.subject!.value,fields.specification);assert.equal(d.price!.amount!.quote,material);
});
test("comparison keys allow bidder comparison but keep distinct lots and price natures separate",()=>{
 const first=data({prices:[price()]}).prices[0]!;
 assert.equal(first.comparisonKey,data({prices:[price({supplier:"乙供应商",amount:"0.60"})]}).prices[0]!.comparisonKey);
 assert.notEqual(first.comparisonKey,data({prices:[price({lot:"二标段"})]}).prices[0]!.comparisonKey);
 const ceilingMaterial=material+"；合同控制价";
 const ceiling=groundedEnergy(EnergySchema.parse({prices:[{...price(),kind:{value:"合同控制价",quote:"合同控制价"}}]}),ceilingMaterial)!;
 assert.notEqual(first.comparisonKey,ceiling.prices[0]!.comparisonKey);
});
test("verified negative electricity prices remain numeric reference values",()=>{
 const d=data({prices:[price({amount:"-0.01"})]});assert.equal(d.disposition,"ready");assert.equal(d.prices[0]!.comparable,true);
});
test("formal and candidate lists keep references, release protection and withdrawals separate",async()=>{
 const ready=await fixture(data({prices:[price(),price({supplier:"乙供应商",amount:"0.60"})]}));
 const reference=await fixture(data({prices:[price({taxBasis:null})]}));
 const candidate=await fixture(data({prices:[price({unit:null})]}));
 const withdrawn=await fixture(data({prices:[price({unit:null})]}),"prices","withdrawn");
 const gated=await fixture(data({prices:[price({unit:null})]}),"prices","public",new Date(Date.now()+60000));
 const formal=await loadEnergy(params()),pending=await loadEnergy(params("candidates"));
 assert.ok(formal.items.some(i=>i.id===ready.id&&i.data!.prices.length===2));
 assert.ok(formal.items.some(i=>i.id===reference.id));
 assert.ok(!formal.items.some(i=>i.id===candidate.id));assert.ok(!formal.daily.some(i=>i.id===candidate.id));
 assert.ok(pending.items.some(i=>i.id===candidate.id));assert.deepEqual(pending.daily,[]);
 assert.ok(!pending.items.some(i=>[withdrawn.id,gated.id,reference.id,ready.id].includes(i.id)));
 const reportCandidates=await candidates(new Date(Date.now()-3600000),new Date(Date.now()+1000));
 assert.ok(reportCandidates.some(i=>i.itemId===reference.id));assert.ok(!reportCandidates.some(i=>i.itemId===candidate.id));
});
test("new analysis of the same material cannot replace the published quote before publication",async()=>{
 const old=await fixture(data({prices:[price()]}));
 const changed=data({prices:[price({amount:"0.60",unit:null})]});
 const [an]=await sql`INSERT INTO analyses(article_id,input_revision,origin,relevance,category)VALUES(${old.id},1,'rule','pass','prices') RETURNING id`;
 await sql`INSERT INTO energy_analysis_data(analysis_id,article_id,input_revision,data,disposition)VALUES(${an!.id},${old.id},1,${sql.json(changed as never)},'candidate')`;
 await sql`UPDATE energy_item_data SET data=${sql.json(changed as never)} WHERE article_id=${old.id}`;
 const before=(await loadEnergy(params())).items.find(i=>i.id===old.id)!;
 assert.equal(before.data!.price!.amount!.value,"0.58");assert.equal(before.data!.disposition,"ready");
 await sql`UPDATE publications SET analysis_id=${an!.id} WHERE article_id=${old.id}`;
 assert.ok(!(await loadEnergy(params())).items.some(i=>i.id===old.id));
 assert.equal((await loadEnergy(params("candidates"))).items.find(i=>i.id===old.id)!.data!.price!.amount!.value,"0.60");
});
test("candidates are absent from item detail, share cards, bookmarks, feeds and v1 items",async()=>{
 const c=await fixture(data({prices:[price({unit:null})]}));
 assert.equal((await loadItemDetail(c.id)).kind,"not_found");assert.equal(await loadItemShare(c.id),null);
 assert.equal((await itemAvailability([c.id]))[c.id],"unavailable");
 for(const url of ["/api/v1/items?mode=all","/api/v1/items?mode=selected","/feed.xml","/feed/full.xml"]){
  const r=await app.inject({method:"GET",url});assert.equal(r.statusCode,200,url);assert.ok(!r.body.includes(c.id),url);
 }
 for(const url of ["/api/site/items/"+c.id,"/items/"+c.id+"/markdown"]){
  assert.equal((await app.inject({method:"GET",url})).statusCode,404,url);
 }
});
test("a candidate cannot be forced into a project export using the candidate query",async()=>{
 const c=await fixture(data({reviewRequested:true}),"tenders");
 const p=await fixture(data({}),"tenders");
 const candidateList=await loadEnergy(params("candidates"));
 assert.ok(!energyCsv(candidateList.items).includes(c.id));
 const r=await app.inject({method:"GET",url:"/api/energy/projects.csv?region=all&view=candidates&q="+encodeURIComponent("batch1-"+T)});
 assert.equal(r.statusCode,200);assert.ok(!r.body.includes(c.id));assert.ok(r.body.includes(p.id));
});
test("historical prose stops at all report exits immediately, including a warm index cache",async()=>{
 const f=await fixture(data({prices:[price()]}));
 const key="batch1-"+T+"-report";
 const content={lead:{title:"PROSE-"+T,leadParagraph:"PRICE-PROSE-"+T},overview:"OVERVIEW-"+T,sections:[{label:"价格",items:[{itemId:f.id,title:f.id,summary:"PRICE-CITE-"+T}]}],flashes:[],metrics:{}};
 await sql`INSERT INTO reports(kind,key,window_start,window_end,content,generated_at,origin)
 VALUES('daily',${key},now()-interval '1 day',now(),${sql.json(content as never)},now(),'manual')`;
 assert.ok((await listReports("daily")).some(r=>r.key===key));assert.ok(await loadReport("daily",key));assert.ok(await v1Daily(key));
 const changed=data({prices:[price({unit:null})]});
 await sql`UPDATE energy_analysis_data SET data=${sql.json(changed as never)},disposition='candidate' WHERE analysis_id=${f.analysisId}`;
 assert.equal(await loadReport("daily",key),null);assert.equal(await v1Daily(key),null);
 assert.ok(!(await reportIndexRows("daily",400)).some(r=>r.key===key));
 assert.ok(!(await listReports("daily")).some(r=>r.key===key));
 assert.ok(!(await v1Dailies(400)).items.some(r=>r.date===key));
 // Automatic rebuilding must not resurrect the older candidate prose in a warm index.
 await sql`UPDATE reports SET content='{"lead":{"title":"replacement","leadParagraph":"verified replacement"},"sections":[]}',revision=revision+1 WHERE kind='daily' AND key=${key}`;
 assert.equal((await loadReport("daily",key))!.lead!.title,"replacement");
 assert.ok(!JSON.stringify(await v1Dailies(400)).includes("PROSE-"+T));
});

test("automatic Plus review resolves evidence or retains a candidate without a human stage",async()=>{
 const saved={...process.env};
 let mode:"resolved"|"changed-category"|"invalid-json"="resolved";
 const provider=await stub((_hit,req)=>{
  const body=JSON.parse(req.body),system=String(body.messages[0].content);
  const reviewing=body.model==="qwen3.7-plus";
  const answer=system.includes("宽召回")?{label:"PASS",reason:"匹配"}:
   system.includes("事件注意力评分器")?{attentionScore:80}:
   system.includes("内容理解编辑")?{itemType:"price_update",authorRole:"principal",tags:["储能"],editorialJudgment:"报价",titleZh:"储能报价",summaryZh:"储能系统原文报价。"}:
   system.includes("资料结构化助手")?{category:reviewing&&mode==="changed-category"?"tenders":"prices",tags:["储能"],subjects:[],fact:null,
    energy:reviewing?(mode!=="changed-category"?{prices:[price()]}:{}):{prices:[price({unit:null})]}}:
   "title_zh: 储能报价\nsummary_zh: 储能系统原文报价。";
  const content=mode==="invalid-json"&&!reviewing&&system.includes("资料结构化助手")?"{invalid-json":typeof answer==="string"?answer:JSON.stringify(answer);
  return {id:"local-auto-review",choices:[{message:{content}}],usage:{prompt_tokens:10,completion_tokens:10,total_tokens:20}};
 });
 Object.assign(process.env,{DASHSCOPE_BASE_URL:provider.url+"/v1",DASHSCOPE_API_KEY:"test-key",PREFILTER_MODEL:"qwen3.7-flash",SCORE_MODEL:"qwen3.7-flash",STRUCTURE_MODEL:"qwen3.7-flash",UNDERSTAND_MODEL:"qwen3.7-flash",SUMMARIZE_MODEL:"qwen3.7-flash",ENERGY_REVIEW_MODEL:"qwen3.7-plus"});
 try{
  for(const choice of ["resolved","changed-category","invalid-json"] as const){
   mode=choice;
   const {articleId}=await upsertMaterial({sourceId:SOURCE,url:"https://example.com/"+T+"/"+choice,title:"储能报价自动复核",bodyText:material,bodyStatus:"ok",via:"fetch",publishedAt:new Date()});
   const result=await analyzeArticle(articleId);assert.ok(result!.analysisId);
   const [row]=await sql`SELECT data,disposition FROM energy_analysis_data WHERE analysis_id=${result!.analysisId}`;
   assert.equal(row!.disposition,choice!=="changed-category"?"ready":"candidate");
   assert.equal(row!.data.reviewStatus,choice!=="changed-category"?"reviewed":"pending");
   if(choice!=="changed-category")assert.equal(row!.data.prices[0].unit.value,"元/Wh");
  }
 }finally{
  for(const key of ["DASHSCOPE_BASE_URL","DASHSCOPE_API_KEY","PREFILTER_MODEL","SCORE_MODEL","STRUCTURE_MODEL","UNDERSTAND_MODEL","SUMMARIZE_MODEL","ENERGY_REVIEW_MODEL"]){
   if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];
  }
  await provider.close();
 }
});
test("automatic report catch-up replaces candidate prose using only accepted items",async()=>{
 const good=await fixture(data({prices:[price()]}));
 const bad=await fixture(data({prices:[price({unit:null})]}));
 await sql`UPDATE publications SET timeline_at='2031-01-01T12:00:00Z',visible_after='2031-01-01T11:00:00Z' WHERE article_id IN ${sql([good.id,bad.id])}`;
 await sql`INSERT INTO reports(kind,key,window_start,window_end,content,generated_at,origin)
 VALUES('daily','2031-01-02','2031-01-01T00:00:00Z','2031-01-02T00:00:00Z',${sql.json({lead:{title:"old candidate"},sections:[{label:"价格",items:[{itemId:bad.id,title:"old candidate"}]}]} as never)},now(),'manual')`;
 assert.equal(await loadReport("daily","2031-01-02"),null);
 const savedUrl=process.env.DEEPSEEK_BASE_URL,savedKey=process.env.DEEPSEEK_API_KEY;
 const provider=await stub(()=>({id:"local-rebuild",choices:[{message:{content:JSON.stringify({title:"verified replacement",leadParagraph:"verified paragraph",highlights:[1]})}}],usage:{prompt_tokens:10,completion_tokens:10,total_tokens:20}}));
 process.env.DEEPSEEK_BASE_URL=provider.url+"/v1";process.env.DEEPSEEK_API_KEY="test-key";
 try{
  await composeDaily("2031-01-02","catch-up");
  const report=(await loadReport("daily","2031-01-02"))!;
  assert.equal(report.revision,2);assert.equal(report.lead!.title,"verified replacement");
  assert.ok(report.sections.some(section=>section.items.some(item=>item.itemId===good.id)));
  assert.ok(!JSON.stringify(report).includes(bad.id));assert.equal(provider.hits(),1);
 }finally{
  if(savedUrl===undefined)delete process.env.DEEPSEEK_BASE_URL;else process.env.DEEPSEEK_BASE_URL=savedUrl;
  if(savedKey===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=savedKey;
  await provider.close();
 }
});

test("a price publication without any matching evidence snapshot is a candidate",async()=>{
 const f=await fixture(data({prices:[price()]}));
 await sql`DELETE FROM energy_analysis_data WHERE analysis_id=${f.analysisId}`;
 await sql`DELETE FROM energy_item_data WHERE article_id=${f.id}`;
 assert.ok(!(await loadEnergy(params())).items.some(i=>i.id===f.id));
 assert.ok((await loadEnergy(params("candidates"))).items.some(i=>i.id===f.id));
 assert.equal((await loadItemDetail(f.id)).kind,"not_found");
});
