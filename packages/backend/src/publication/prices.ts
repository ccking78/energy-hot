import type { EnergyData } from "@aihot/contracts/energy";
import type { PriceFamily,PriceRow,PriceResponse } from "@aihot/contracts/prices";
import { PRICE_FAMILIES,PRICE_GAPS } from "@aihot/industry/price-coverage";
import { PRICE_SOURCES } from "@aihot/industry/price-sources";
import { ENERGY } from "@aihot/industry/energy";
import { sql } from "../db.ts";
import { listedCondition,candidateListedCondition } from "./scope.ts";
import { finalizeEnergy } from "../energy/disposition.ts";
import { comparePrices,normalizePrice } from "../energy/price-compare.ts";
/** Every price surface reads the exact released publication snapshot, including CSV and comparison. */
export async function loadPrices(params:URLSearchParams,options:{now?:Date;exportAll?:boolean}={}):Promise<PriceResponse>{
 const now=options.now??new Date(),view=params.get("view")==="candidates"?"candidates" as const:"items" as const;
 const filters={family:params.get("family")??"",region:params.get("region")??"all",nature:params.get("nature")??"",q:(params.get("q")??"").slice(0,150),view};
 const scope=view==="candidates"?candidateListedCondition(now):listedCondition(now);
 const materials=await sql<any[]>`SELECT p.article_id,p.analysis_id,p.title,p.url,p.published_at,s.id AS source_id,s.name,s.config,
 coalesce(snapshot.data,legacy.data) AS data,state.checked_at,state.date_note
 FROM publications p JOIN sources s ON s.id=p.source_id
 LEFT JOIN analyses an ON an.id=p.analysis_id
 LEFT JOIN energy_analysis_data snapshot ON snapshot.analysis_id=p.analysis_id
 LEFT JOIN energy_item_data legacy ON legacy.article_id=p.article_id AND legacy.input_revision=an.input_revision
 LEFT JOIN energy_price_sources state ON state.source_id=s.id
 WHERE ${scope} AND (snapshot.data IS NOT NULL OR legacy.data IS NOT NULL)
 ORDER BY p.published_at DESC NULLS LAST,p.article_id LIMIT 5001`;
 const all:PriceRow[]=[];
 for(const m of materials.slice(0,5000)){
  const d=finalizeEnergy(m.data as EnergyData);
  for(const quote of d.prices){
   const configured=m.config?.priceFamily;
   const family:PriceFamily|null=Object.hasOwn(PRICE_FAMILIES,configured)?configured:null;
   all.push({id:m.article_id+":"+m.analysis_id+":"+quote.ordinal,articleId:m.article_id,title:m.title,sourceName:m.name,sourceUrl:m.url,
    family,quote:d.disposition==="candidate"?{...quote,disposition:"candidate",comparable:false,comparisonKey:null,issues:[...quote.issues,...d.issues]}:quote,publishedAt:m.published_at?.toISOString()??null,checkedAt:m.checked_at?.toISOString()??null,
    dateNote:m.date_note??"报价日期",normalized:normalizePrice(quote)});
  }
 }
 const coverage=(Object.keys(PRICE_FAMILIES) as PriceFamily[]).map(family=>({family,count:all.filter(r=>r.family===family).length,gap:PRICE_GAPS[family]}));
 const matching=all.filter(r=>(!filters.family||r.family===filters.family)
  &&(filters.region==="all"||(filters.region==="河南"?["河南",...ENERGY.henanCities,...ENERGY.anyangAreas]:filters.region==="安阳"?[...ENERGY.anyangAreas]:[filters.region]).some(v=>(r.quote.region?.value??"").includes(v)))
  &&(!filters.nature||(r.quote.kind?.value??"").includes(filters.nature))
  &&(!filters.q||[r.title,...Object.values(r.quote).filter(v=>typeof v==="object"&&v!==null&&"value" in v).map(v=>(v as {value:string}).value)].join(" ").toLowerCase().includes(filters.q.toLowerCase())));
 const page=Math.min(1000,Math.max(1,Math.floor(Number(params.get("page"))||1)));
 const chosen=[...new Set(params.getAll("compare"))].slice(0,4);
 let comparison=chosen.length?comparePrices(chosen.map(id=>all.find(r=>r.id===id)).filter((r):r is PriceRow=>!!r)):null;
 if(comparison&&comparison.rows.length!==chosen.length)comparison={...comparison,allowed:false,difference:null,percentage:null,unit:null,reasons:[...comparison.reasons,"部分报价已更新、撤回或不在当前可见范围，请重新选择"]};
 const states=await sql<any[]>`SELECT source_id,status,checked_at,last_ok_at,error FROM energy_price_sources`;
 const sources=PRICE_SOURCES.map(s=>{const state=states.find(x=>x.source_id==="energy-price-"+s.id);return{name:s.name,url:s.url,status:state?.status??"not-connected",checkedAt:state?.checked_at?.toISOString()??null,lastOkAt:state?.last_ok_at?.toISOString()??null,error:state?.error??null};});
 return {rows:matching.slice(options.exportAll?0:(page-1)*20,options.exportAll?5000:page*20),total:matching.length,page,pageCount:Math.max(1,Math.ceil(matching.length/20)),truncated:materials.length>5000,filters,coverage,sources,comparison};
}
function csv(value:unknown){const t=String(value??"");return '"'+(/^[\s]*[=+@\-]/.test(t)?"'":"")+t.replace(/"/g,'""')+'"';}
export function priceCsv(rows:PriceRow[]){
 const header=["类别","报价对象","原文金额","单位","币种","规范化金额","规范化单位","价格性质","地区","计价日期","日期说明","规格","服务范围","税费口径","标段","报价方","可计算差价","缺少条件","发布日期","来源检查时间","来源","原文链接"];
 const safe=rows.filter(r=>r.quote.disposition!=="candidate");
 return "\uFEFF"+[header,...safe.map(r=>{const p=r.quote;return [r.family?PRICE_FAMILIES[r.family]:"未分类",p.subject?.value,p.amount?.value,p.unit?.value,p.currency?.value,r.normalized?.amount,r.normalized?.unit,p.kind?.value,p.region?.value,p.asOf?.value,r.dateNote,p.specification?.value,p.serviceScope?.value,p.taxBasis?.value,p.lot?.value,p.supplier?.value,p.comparable?"条件齐全":"条件不齐",p.missing.join("；"),r.publishedAt,r.checkedAt,r.sourceName,r.sourceUrl];})].map(row=>row.map(csv).join(",")).join("\r\n");
}
