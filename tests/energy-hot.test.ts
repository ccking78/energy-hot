import {tag} from "./setup.ts";
import assert from "node:assert/strict";
import {after,test} from "node:test";
import {sql,closeDb} from "@aihot/backend/db";
import {EnergySchema,groundedEnergy,deadlineInstant} from "@aihot/backend/energy/evidence";
import {groundedSummary} from "@aihot/backend/energy/summary";
import {reserveModelCost,usageModelCost} from "@aihot/backend/providers/energy-cost";
import {paidRequest,BudgetExceededError,ReceiptUnknownError,ProviderRejectedError} from "@aihot/backend/providers/receipts";
import {hashPassword,memberLogin,memberLogout,safeMemberReturn} from "@aihot/backend/energy/auth";
import {loadEnergy,energyCsv} from "@aihot/backend/publication/energy";
import {buildApp} from "../apps/api/src/app.ts";
import {stopBoss} from "@aihot/backend/jobs/queue";
const T=tag();const service="energy-budget-"+T;
const used=async()=>Number((await sql`SELECT coalesce(sum(energy_reserved_cny),0) AS n FROM receipt_attempts WHERE origin='live' AND started_at>=(date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai')`)[0]!.n);
after(async()=>{delete process.env.ENERGY_MODEL_BUDGET_CNY;delete process.env.ENERGY_PRIVATE;await stopBoss();await closeDb()});
test("date-only and invalid dates never become a bid deadline",()=>{
 assert.equal(deadlineInstant("2026-10-01"),null);
 assert.equal(deadlineInstant("2026年10月1日"),null);
 assert.equal(deadlineInstant("2026年2月30日09时00分"),null);
 assert.equal(deadlineInstant("2026年10月1日09时30分"),"2026-10-01T01:30:00.000Z");
 assert.equal(deadlineInstant("2026-10-01 09:30"),"2026-10-01T01:30:00.000Z");
});
test("unsupported facts and invented attachment links are removed",()=>{
 const value=EnergySchema.parse({location:{value:"安阳",quote:"安阳项目"},bidDeadline:{value:"2026年10月10日09时",quote:"投标截止2026年10月10日09时"},attachments:[{name:"文件",url:"https://example.com/fake.pdf",quote:"请下载附件"}]});
 const d=groundedEnergy(value,"安阳项目，请下载附件。")!;
 assert.equal(d.location!.value,"安阳");assert.equal(d.bidDeadline,null);assert.equal(d.attachments.length,0);assert.equal(d.reviewRequested,true);
});
test("malformed model fields trigger review while supported evidence is preserved",()=>{
 const raw={projectName:"甲项目",scope:{value:"监理",quote:"服务范围监理"},businesses:["监理"],reviewRequested:false};
 const d=groundedEnergy(EnergySchema.parse(raw),"甲项目。服务范围监理。")!;
 assert.equal(d.projectName,null);assert.equal(d.scope!.value,"监理");assert.deepEqual(d.businesses,[]);assert.equal(d.reviewRequested,true);
});
test("an invented attachment URL alone triggers review",()=>{
 const d=groundedEnergy(EnergySchema.parse({attachments:[{name:"文件",url:"https://example.com/fake.pdf",quote:"附件：文件"}]}),"附件：文件")!;
 assert.deepEqual(d.attachments,[]);assert.equal(d.reviewRequested,true);
});
test("project summaries preserve verified alternatives and never reuse a public-comment period as a bid deadline",()=>{
 const value="电力工程监理甲级资质或监理综合资质";
 const d=groundedEnergy(EnergySchema.parse({stage:{value:"文件预公示",quote:"文件预公示"},qualification:{value,quote:value}}),"文件预公示。"+value+"。预公示时间2026.9.30-2026.10.3。储能16MW/32MWh。")!;
 const summary=groundedSummary("tenders",d,"项目文件预公示")!;
 assert.ok(summary.includes("或监理综合资质"));assert.ok(summary.includes("投标截止或开标：原文未明确"));assert.ok(!summary.includes("2026.9.30"));assert.ok(!summary.includes("16MWh"));
});
test("price conditions must all be present before a comparison key is issued",()=>{
 const fields={amount:"0.58",unit:"元/W",currency:"人民币",region:"河南安阳",asOf:"2026-10-01",specification:"620W单晶组件",serviceScope:"出厂不含运输",taxBasis:"含13%增值税",kind:"公开报价"};
 const material=Object.values(fields).join("；");
 const price=Object.fromEntries(Object.entries(fields).map(([k,value])=>[k,{value,quote:material}]));
 const good=groundedEnergy(EnergySchema.parse({price}),material)!;
 assert.equal(good.comparable,true);
 const bad=groundedEnergy(EnergySchema.parse({price:{...price,taxBasis:null}}),material)!;
 assert.equal(bad.comparable,false);assert.equal(bad.comparisonKey,null);
 const changed=groundedEnergy(EnergySchema.parse({price:{...price,region:{value:"河南郑州",quote:"河南郑州"}}}),material+"河南郑州")!;
 assert.notEqual(changed.comparisonKey,good.comparisonKey);
});
test("Flash and Plus prices use actual usage tiers; unsupported models cannot bypass the cap",()=>{
 process.env.ENERGY_MODEL_BUDGET_CNY="20";
 assert.equal(usageModelCost("qwen3.7-flash",{prompt_tokens:1000000,completion_tokens:1000000}),6);
 assert.equal(usageModelCost("qwen3.7-plus",{prompt_tokens:100000,completion_tokens:10000}),.28);
 assert.throws(()=>reserveModelCost("unknown",{},100),/not configured/);
 assert.ok(reserveModelCost("qwen3.7-plus",{},100)!>usageModelCost("qwen3.7-plus",{prompt_tokens:2,completion_tokens:100})!);
 delete process.env.ENERGY_MODEL_BUDGET_CNY;
});
test("concurrent Flash and Plus reservations share one monthly cap",async()=>{
 process.env.ENERGY_MODEL_BUDGET_CNY=String((await used())+4);
 let sent=0;const call=(model:string)=>paidRequest({service,model,reservedCny:3,purpose:"test",identity:{T,model}},async()=>{sent++;return {response:{ok:true}}});
 const results=await Promise.allSettled([call("qwen3.7-flash"),call("qwen3.7-plus")]);
 assert.equal(sent,1);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
 const rejected=results.find(r=>r.status==="rejected") as PromiseRejectedResult;assert.ok(rejected.reason instanceof BudgetExceededError);
 delete process.env.ENERGY_MODEL_BUDGET_CNY;
});
test("unknown provider outcomes retain their reservation; cache reuse sends no new call",async()=>{
 process.env.ENERGY_MODEL_BUDGET_CNY=String((await used())+2);
 const req={service,reservedCny:1,purpose:"test",identity:{T,lost:true}};const before=await used();
 await assert.rejects(paidRequest(req,()=>Promise.reject(new Error("lost response"))));
 assert.equal(await used(),before+1);
 await assert.rejects(paidRequest(req,()=>Promise.resolve({response:{}})),ReceiptUnknownError);
 const cached={service,reservedCny:1,purpose:"test",identity:{T,cached:true}};
 const a=await paidRequest(cached,async()=>({response:{ok:true},cost:{amount:.01,currency:"CNY",basis:"estimated"}}));
 process.env.ENERGY_MODEL_BUDGET_CNY="0";
 const b=await paidRequest(cached,async()=>assert.fail("must reuse"));
 assert.equal(a.receiptId,b.receiptId);assert.equal(b.reused,true);
 delete process.env.ENERGY_MODEL_BUDGET_CNY;
});
test("a confirmed unbilled rejection releases its reservation",async()=>{
 process.env.ENERGY_MODEL_BUDGET_CNY=String((await used())+1);const before=await used();
 await assert.rejects(paidRequest({service,reservedCny:1,purpose:"test",identity:{T,rejected:true}},async()=>{throw new ProviderRejectedError("invalid key",401,false)}));
 assert.equal(await used(),before);delete process.env.ENERGY_MODEL_BUDGET_CNY;
});
test("private APIs, feeds and exports require an enabled member; logout revokes access",async()=>{
 process.env.ENERGY_PRIVATE="true";const username="energy-"+T;
 await sql`INSERT INTO energy_members(username,display_name,password_hash) VALUES(${username},'Test',${hashPassword("test-energy-password-2026")})`;
 const token=await memberLogin(username,"test-energy-password-2026");assert.ok(token);
 const app=await buildApp();
 try{
  for(const url of ["/api/energy/items","/api/energy/projects.csv","/api/site/meta","/api/v1/items","/feed.xml","/api/mcp"]){
   const r=await app.inject({method:"GET",url});assert.equal(r.statusCode,401,url);
  }
  const cookie="energy_member="+token;
  const good=await app.inject({method:"GET",url:"/api/energy/items?region=all",headers:{cookie}});
  assert.equal(good.statusCode,200);assert.equal(good.headers["cache-control"],"private, no-store");
  assert.equal((await app.inject({method:"GET",url:"/api/admin/settings",headers:{cookie}})).statusCode,401);
  await sql`UPDATE energy_members SET enabled=false WHERE username=${username}`;
  assert.equal((await app.inject({method:"GET",url:"/api/energy/items",headers:{cookie}})).statusCode,401);
  await sql`UPDATE energy_members SET enabled=true WHERE username=${username}`;await memberLogout(cookie);
  assert.equal((await app.inject({method:"GET",url:"/api/energy/items",headers:{cookie}})).statusCode,401);
  assert.equal(safeMemberReturn("//evil.example"),"/");assert.equal(safeMemberReturn("/?region=all"),"/?region=all");
 }finally{await app.close();delete process.env.ENERGY_PRIVATE}
});
test("anonymous readers can browse and export but cannot administer or ingest",async()=>{
 process.env.ENERGY_PRIVATE="false";
 const before=Number((await sql`SELECT count(*)::int AS n FROM receipt_attempts`)[0]!.n);
 const app=await buildApp();
 try {
  for(const url of ["/api/energy/items","/api/energy/prices","/api/energy/projects.csv","/api/site/meta","/feed.xml"]){
   const r=await app.inject({method:"GET",url});assert.equal(r.statusCode,200,url);
   assert.ok(!String(r.headers["set-cookie"]??"").includes("energy_member="));
  }
  for(const url of ["/api/admin/me","/api/admin/settings"]){
   assert.equal((await app.inject({method:"GET",url})).statusCode,401,url);
  }
  for(const url of ["/api/admin/sources","/api/ingest/items"]){
   assert.equal((await app.inject({method:"POST",url,payload:{}})).statusCode,401,url);
  }
  assert.equal(Number((await sql`SELECT count(*)::int AS n FROM receipt_attempts`)[0]!.n),before);
 }finally{await app.close();delete process.env.ENERGY_PRIVATE}
});
test("region reads exclude withdrawn and unreleased records and keep nationwide policy",async()=>{
 const source="energy-filter-"+T;
 await sql`INSERT INTO sources(id,name,kind)VALUES(${source},'Test','external')`;
 const make=async(suffix:string,category:string,location:string,visibility:string="public",visible=new Date(Date.now()-1000))=>{
  const id="energy-"+T+"-"+suffix;
  await sql`INSERT INTO articles(id,source_id,identity_key,url,title,discovered_at,timeline_at,body_status)VALUES(${id},${source},${id},'https://example.com/test',${id},now(),now(),'none')`;
  const [an]=await sql`INSERT INTO analyses(article_id,input_revision,origin,relevance,category)VALUES(${id},1,'rule','pass',${category}) RETURNING id`;
  await sql`INSERT INTO publications(article_id,analysis_id,visibility,eligible,selected,title,summary,category,source_id,channel,url,discovered_at,timeline_at,sort_at,visible_after)VALUES(${id},${an!.id},${visibility},true,true,${id},'summary',${category},${source},'news','https://example.com/test',now(),now(),now(),${visible})`;
  await sql`INSERT INTO energy_item_data(article_id,input_revision,data)VALUES(${id},1,${sql.json({location:{value:location,quote:location},applicableArea:{value:location,quote:location},businesses:[],attachments:[]} as never)})`;
  return id;
 };
 const local=await make("local","tenders","河南省安阳市");const county=await make("county","tenders","林州市");const national=await make("national","policy","全国");
 const other=await make("other","tenders","郑州");const withdrawn=await make("withdrawn","tenders","安阳","withdrawn");const future=await make("future","tenders","安阳","public",new Date(Date.now()+60000));
 const r=await loadEnergy(new URLSearchParams({region:"安阳",q:"energy-"+T}));
 assert.deepEqual(new Set(r.items.map(i=>i.id)),new Set([local,county,national]));
 assert.ok(!r.items.some(i=>[other,withdrawn,future].includes(i.id)));
 await sql`UPDATE energy_item_data SET input_revision=2 WHERE article_id=${local}`;
 assert.ok(!(await loadEnergy(new URLSearchParams({region:"安阳",q:"energy-"+T}))).items.some(i=>i.id===local));
});
test("project CSV exports only tenders and neutralizes spreadsheet formulas",()=>{
 const base={id:"x",title:"  =HYPERLINK(1)",summary:null,sourceName:"Test",sourceUrl:"https://example.com",publishedAt:null,score:null,tags:[],data:null,demo:false};
 const csv=energyCsv([{...base,category:"tenders"},{...base,title:"not-project",category:"prices"}]);
 assert.ok(csv.includes("'  =HYPERLINK"));assert.ok(!csv.includes("not-project"));assert.ok(csv.startsWith("\uFEFF"));
});
