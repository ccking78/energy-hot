import "./setup.ts";
import {after,test} from "node:test";
import assert from "node:assert/strict";
import {PRICE_SOURCES} from "@aihot/industry/price-sources";
import {EnergySchema,groundedEnergy} from "@aihot/backend/energy/evidence";
import {parsePriceSource} from "@aihot/backend/energy/price-parser";
import {importPriceSource} from "@aihot/backend/energy/price-import";
import {normalizePrice,comparePrices} from "@aihot/backend/energy/price-compare";
import {loadPrices,priceCsv} from "@aihot/backend/publication/prices";
import {sql,closeDb} from "@aihot/backend/db";
import type {PriceRow} from "@aihot/contracts/prices";
after(async()=>{await closeDb();});
const source=(id:string)=>PRICE_SOURCES.find(s=>s.id===id)!;
const fields={subject:"系统",amount:"0.58",unit:"元/Wh",currency:"人民币",region:"河南",asOf:"2026-09-30",specification:"液冷2h",serviceScope:"含安装",taxBasis:"含税",kind:"成交价",lot:"一标段"};
function row(changes:Record<string,string|null>={}):PriceRow{
 const values={...fields,...changes},text=Object.values(values).filter(Boolean).join("；");
 const price=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v?{value:v,quote:v}:null]));
 const quote=groundedEnergy(EnergySchema.parse({prices:[price]}),text)!.prices[0]!;
 return {id:"test",articleId:"test",title:"test",family:"storage",sourceName:"test",sourceUrl:"https://example.com",publishedAt:"2026-09-30T00:00:00Z",checkedAt:null,dateNote:"计价日期",quote,normalized:normalizePrice(quote)};
}
test("explicit units convert without inferring capacity, currency or annual costs",()=>{
 assert.deepEqual(row().normalized,{amount:580,unit:"元/kWh",currency:"CNY"});
 assert.equal(row({amount:"580",unit:"元/kWh"}).normalized!.amount,580);
 assert.equal(row({amount:"0.4",unit:"元/度"}).normalized!.unit,"元/kWh");
 assert.equal(row({amount:"1000",unit:"元/kW"}).normalized!.amount,1);
 assert.equal(row({amount:"2",unit:"万元"}).normalized!.amount,20000);
 assert.equal(row({amount:"-0.01",unit:"元/千瓦时"}).normalized!.amount,-0.01);
 assert.equal(row({unit:"元/台",currency:"USD"}).normalized,null);
 assert.equal(row({unit:"元/MW/年"}).normalized,null);
});
test("different raw energy units can compare only with otherwise identical verified conditions",()=>{
 const result=comparePrices([row(),row({amount:"600",unit:"元/kWh",currency:"RMB"})]);
 assert.equal(result.allowed,true);assert.equal(result.difference,20);assert.equal(result.unit,"元/kWh");
 assert.equal(result.percentage,3.44828);
});
test("missing tax, different service, lot, date, family or price nature block arithmetic",()=>{
 const cases:Record<string,string|null>[]=[{taxBasis:null},{serviceScope:"不含安装"},{lot:"二标段"},{asOf:"2026-10-01"},{kind:"控制价"}];
 for(const changes of cases){
  const r=comparePrices([row(),row(changes)]);assert.equal(r.allowed,false);assert.equal(r.difference,null);assert.ok(r.reasons.length);
 }
 assert.equal(comparePrices([row(),{...row(),family:"engineering"}]).allowed,false);
 const a=row({asOf:"9.24-9.30"}),b={...a,publishedAt:"2025-09-30T00:00:00Z"};assert.equal(comparePrices([a,b]).allowed,false);
});
test("zero and negative baselines are real numeric prices without percentage claims",()=>{
 for(const amount of ["0","-1"]){const c=comparePrices([row({amount}),row()]);assert.equal(c.allowed,true);assert.equal(c.percentage,null);}
 assert.equal(comparePrices([row()]).allowed,false);
});
const charge=(amount:string)=>"安阳市文峰区 新能源环卫车辆充电服务项目 服务费控制价为 "+amount+" 元/度";
test("charging ceiling is not a public charging station price or an inferred dated quote",()=>{
 const d=parsePriceSource(source("anyang-charging"),charge("0.4"));
 assert.equal(d.data.price!.kind!.value,"服务费控制价");assert.equal(d.data.price!.asOf,null);assert.equal(d.publishedAt,null);
 assert.equal(d.data.disposition,"reference");assert.equal(d.data.price!.taxBasis,null);
 assert.throws(()=>parsePriceSource(source("anyang-charging"),"预算金额3700000元"));
});
test("InfoLink parser binds the average column, keeps tax and quote period unknown when unspecified",()=>{
 const html='<body><div class="date">September 30, 2026</div>中国区市场电芯（含税）（Wh）<table><tr><th>项目</th><th>高点</th><th>低点</th><th>均价</th></tr><tr><td>314Ah (RMB)</td><td>0.9</td><td>0.2</td><td>0.363</td></tr></table>中国区市场储能系统（Wh）<table><tr><th>项目</th><th>高点</th><th>低点</th><th>均价</th></tr><tr><td>直流侧 (2h) (RMB)</td><td>0.9</td><td>0.2</td><td>0.49</td></tr><tr><td>交流侧 (2h) (RMB)</td><td>0.9</td><td>0.2</td><td>0.58</td></tr></table></body>';
 const parsed=parsePriceSource(source("infolink-ess"),html);assert.deepEqual(parsed.data.prices.map(p=>p.amount!.value),["0.363","0.49","0.58"]);
 assert.equal(parsed.data.prices[0]!.taxBasis!.value,"含税");assert.equal(parsed.data.prices[1]!.taxBasis,null);assert.equal(parsed.data.price!.asOf,null);
 assert.throws(()=>parsePriceSource(source("infolink-ess"),html.replaceAll("均价","最低价")));
});
test("monitor parser uses only the candidate table, never opening-record duplicates or past achievements",()=>{
 const html='<body>发布时间：2026-07-20 17:04:58 辉县市电动汽车充电设施建设项目EPC总承包及监理 二标段 2026年7月15日在新乡市公共资源交易中心<table><tr><td>序号</td><td>投标人名称</td><td>投标总报价（元）</td><td>工期</td></tr><tr><td>1</td><td>丙公司</td><td>999999</td><td>全过程监理</td></tr></table><table><tr><td>序号</td><td>中标候选人名称</td><td>投标总报价（元）</td><td>工期</td></tr><tr><td>1</td><td>甲公司</td><td>100</td><td>全过程监理</td></tr><tr><td>2</td><td>乙公司</td><td>200</td><td>全过程监理</td></tr></table></body>';
 const parsed=parsePriceSource(source("henan-supervision"),html);
 assert.deepEqual(parsed.data.prices.map(p=>p.amount!.value),["100","200"]);assert.equal(parsed.data.price!.supplier!.value,"甲公司");
 assert.equal(parsed.data.price!.asOf!.value,"2026年7月15日");
});
let imported:string;
test("structured import is idempotent and makes no paid requests",async()=>{
 const [before]=await sql`SELECT count(*)::int AS n FROM receipt_attempts`;
 await sql`INSERT INTO sources(id,name,kind,enabled,site_fulltext) VALUES(${"energy-price-anyang-charging"},${"pending price source"},${"external"},false,false) ON CONFLICT(id) DO UPDATE SET config=${sql.json({} as never)}`;
 const first=await importPriceSource(source("anyang-charging"),charge("0.4"));
 imported=first.id;assert.equal(first.changed,true);assert.equal(first.quotes,1);
 assert.equal((await loadPrices(new URLSearchParams({family:"charging"}))).total,1,"a recovered source restores its family configuration");
 const second=await importPriceSource(source("anyang-charging"),charge("0.4"));assert.equal(second.id,first.id);assert.equal(second.changed,false);
 const [count]=await sql`SELECT count(*)::int AS n FROM analyses WHERE article_id=${imported}`;assert.equal(count!.n,1);
 const [after]=await sql`SELECT count(*)::int AS n FROM receipt_attempts`;assert.equal(after!.n,before!.n);
});
test("layout failure preserves the last successful price and tracks unsuccessful checks",async()=>{
 await assert.rejects(importPriceSource(source("anyang-charging"),"格式变化，没有控制价"));
 const response=await loadPrices(new URLSearchParams({family:"charging"}));assert.equal(response.total,1);assert.equal(response.rows[0]!.quote.amount!.value,"0.4");
 const state=response.sources.find(s=>s.url===source("anyang-charging").url)!;
 assert.equal(state.status,"failed");assert.ok(state.lastOkAt);
});
test("reads use the exact published snapshot; material updates invalidate old comparison IDs",async()=>{
 const prior=(await loadPrices(new URLSearchParams({family:"charging"}))).rows[0]!;
 await sql`UPDATE energy_item_data SET data=jsonb_set(data,'{prices,0,amount,value}','"999"') WHERE article_id=${imported}`;
 assert.equal((await loadPrices(new URLSearchParams({family:"charging"}))).rows[0]!.quote.amount!.value,"0.4");
 await importPriceSource(source("anyang-charging"),charge("0.5"));
 const response=await loadPrices(new URLSearchParams({family:"charging",compare:prior.id}));assert.equal(response.total,1);assert.equal(response.rows[0]!.quote.amount!.value,"0.5");
 assert.equal(response.comparison!.allowed,false);assert.ok(response.comparison!.reasons.some(r=>r.includes("更新")));
});
test("filters and CSV preserve price nature, original amount and source, protect formulas",async()=>{
 const response=await loadPrices(new URLSearchParams({family:"charging",region:"安阳",nature:"服务费控制价",q:"环卫"}));
 assert.equal(response.total,1);assert.equal((await loadPrices(new URLSearchParams({family:"charging",region:"中国"}))).total,0);
 const csv=priceCsv([{...response.rows[0]!,title:"=cmd",sourceName:"=danger"}]);
 assert.ok(csv.includes("服务费控制价"));assert.ok(csv.includes("0.5"));assert.ok(csv.includes("'=danger"));assert.ok(csv.includes(source("anyang-charging").url));
});
test("uncertain attachments stay candidates and cannot enter price CSV",async()=>{
 const input="报价明细表 单价（元） 晶硅组件 HS-210-B132DS 1731块 660 1142460\nASW100K-LT 1台 18500 18500\nASW150K-LT 6台 22800 136800";
 const result=await importPriceSource(source("ruyang-inverters"),input);assert.equal(result.disposition,"candidate");
 const formal=await loadPrices(new URLSearchParams({family:"pv"}));assert.equal(formal.total,0);
 const candidates=await loadPrices(new URLSearchParams({family:"pv",view:"candidates"}));assert.equal(candidates.total,3);
 assert.equal(priceCsv(candidates.rows).split("\r\n").length,1);assert.equal(comparePrices(candidates.rows).allowed,false);
});
test("withdrawal and release gates apply to the price list and comparison at read time",async()=>{
 await sql`UPDATE publications SET visibility='withdrawn' WHERE article_id=${imported}`;
 assert.equal((await loadPrices(new URLSearchParams({family:"charging"}))).total,0);
 await sql`UPDATE publications SET visibility='public',selected=true,visible_after=${new Date(Date.now()+3600000)} WHERE article_id=${imported}`;
 assert.equal((await loadPrices(new URLSearchParams({family:"charging"}))).total,0);
 await sql`UPDATE publications SET selected=false WHERE article_id=${imported}`;
 assert.equal((await loadPrices(new URLSearchParams({family:"charging"}))).total,1);
});
