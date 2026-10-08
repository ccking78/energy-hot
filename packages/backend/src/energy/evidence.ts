import { z } from "zod";
import { PRICE_FACT_KEYS, type EnergyData, type EvidenceField, type PriceFacts } from "@aihot/contracts/energy";
import { finalizeEnergy, priceDisposition } from "./disposition.ts";
const Evidence=z.object({value:z.string().trim().min(1).max(1500),quote:z.string().trim().min(1).max(2500)}).nullable();
const Field=Evidence.catch(null);
const Attachment=z.object({name:z.string().max(150),url:z.string().max(2000),quote:z.string().max(2500)});
const Price=z.object({subject:Field,amount:Field,unit:Field,currency:Field,region:Field,asOf:Field,specification:Field,serviceScope:Field,taxBasis:Field,kind:Field,lot:Field,supplier:Field});
const factFields=["projectName","projectNumber","lot","scope","location","documentDeadline","bidDeadline","qualification","stage","applicableArea","effectiveDate","applicationDeadline","policyChanges"] as const;
export const EnergySchema=z.preprocess((raw)=>{
 if(raw==null)return raw;
 if(typeof raw!=="object"||Array.isArray(raw))return {reviewRequested:true,formatIssues:["energy格式异常"]};
 const record=raw as Record<string,unknown>;
 const formatIssues:string[]=[];
 const check=(value:unknown,path:string)=>{if(value!=null&&!Evidence.safeParse(value).success)formatIssues.push(path+"格式异常");};
 for(const key of factFields)check(record[key],key);
 if(record.businesses!=null){
  if(!Array.isArray(record.businesses)||record.businesses.length>12)formatIssues.push("businesses格式异常");
  else record.businesses.forEach((v,i)=>check(v,"businesses."+i));
 }
 const checkPrice=(value:unknown,path:string)=>{
  if(typeof value!=="object"||value===null||Array.isArray(value)){formatIssues.push(path+"格式异常");return;}
  for(const key of PRICE_FACT_KEYS)check((value as Record<string,unknown>)[key],path+"."+key);
 };
 if(record.price!=null)checkPrice(record.price,"price");
 if(record.prices!=null){
  if(!Array.isArray(record.prices)||record.prices.length>40)formatIssues.push("prices格式异常");
  else record.prices.forEach((v,i)=>checkPrice(v,"prices."+i));
 }
 if(record.attachments!=null&&(!Array.isArray(record.attachments)||record.attachments.length>12||record.attachments.some(v=>!Attachment.safeParse(v).success)))formatIssues.push("attachments格式异常");
 if(record.reviewRequested!=null&&typeof record.reviewRequested!=="boolean")formatIssues.push("reviewRequested格式异常");
 return {...record,formatIssues,reviewRequested:record.reviewRequested===true||formatIssues.length>0};
},z.object({
 projectName:Field,projectNumber:Field,lot:Field,scope:Field,location:Field,documentDeadline:Field,bidDeadline:Field,qualification:Field,
 stage:Field,applicableArea:Field,effectiveDate:Field,applicationDeadline:Field,policyChanges:Field,
 businesses:z.array(Field).max(12).catch([]),
 price:Price.nullable().catch(null),prices:z.array(Price.nullable().catch(null)).max(40).catch([]),
 attachments:z.array(Attachment).max(12).catch([]),formatIssues:z.array(z.string()).catch([]),
 reviewRequested:z.boolean().catch(false),
}).nullable().catch(null));
const compact=(v:string)=>v.normalize("NFKC").replace(/\s+/g,"").toLowerCase();
const aliases:Record<string,string[]>={风电:["风电","风力发电"],光伏:["光伏"],储能:["储能"],售电:["售电","电力交易","电力市场"],充电:["充电"],电网工程:["电网","高压线路","开关站","电力工程"],监理:["监理"],检测:["检测","试验"],运维:["运维","运行维护"],供应商征集:["供应商","入库"]};
export function deadlineInstant(raw:string|null):string|null {
 if(!raw)return null;
 const m=raw.match(/(\d{4})[-年/](\d{1,2})[-月/](\d{1,2})(?:日\s*|[ T]+)(\d{1,2})(?:[:：](\d{2})|时(?:([0-5]?\d)分?)?)(?!\d)/);
 if(!m)return null;
 const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]),h=Number(m[4]),mi=Number(m[5]??m[6]??0);
 if(mo<1||mo>12||d<1||h>23||mi>59)return null;
 const day=new Date(Date.UTC(y,mo-1,d));
 if(day.getUTCFullYear()!==y||day.getUTCMonth()!==mo-1||day.getUTCDate()!==d)return null;
 return new Date(Date.UTC(y,mo-1,d,h-8,mi)).toISOString();
}
export function groundedEnergy(input:z.infer<typeof EnergySchema>,material:string):EnergyData|null {
 if(!input)return null;
 const text=compact(material),missing:string[]=[],issues=[...input.formatIssues];
 const field=(raw:EvidenceField|null,path:string):EvidenceField|null=>{
  if(!raw){missing.push(path);return null;}
  if(!text.includes(compact(raw.quote))||!compact(raw.quote).includes(compact(raw.value))){
   missing.push(path);issues.push(path+"无法核对原文");return null;
  }
  return raw;
 };
 const data:any={};
 for(const key of factFields)data[key]=field(input[key],key);
 const businesses=input.businesses.map((b,i)=>field(b,"business."+i)).filter((b):b is EvidenceField=>!!b);
 data.businesses=Object.entries(aliases).filter(([,words])=>businesses.some(b=>words.some(w=>b.value.includes(w)))).map(([name])=>name);
 const rawPrices=input.prices.length?input.prices:input.price?[input.price]:[];
 data.prices=rawPrices.map((price,index)=>{
  const start=issues.length;
  const facts=Object.fromEntries(PRICE_FACT_KEYS.map(key=>[key,field(price?.[key]??null,"prices."+index+"."+key)])) as PriceFacts;
  facts.subject ??= facts.specification ?? data.projectName ?? data.scope ?? null;
  return priceDisposition(facts,index,issues.slice(start));
 });
 data.price=data.prices[0]??null;
 data.attachments=input.attachments.filter(a=>{
  try {const url=new URL(a.url);const valid=/^https?:$/.test(url.protocol)&&text.includes(compact(a.quote))&&compact(a.quote).includes(compact(a.url));if(!valid)issues.push("附件地址无法核对原文");return valid;}
  catch{issues.push("附件地址无效");return false;}
 }).map(({name,url})=>({name,url}));
 data.deadlineAt=deadlineInstant(data.bidDeadline?.value??null);
 data.missing=[...new Set(missing)];data.issues=[...new Set(issues)];
 data.reviewRequested=input.reviewRequested||issues.length>0||data.prices.some((price:EnergyData["prices"][number])=>price.disposition==="candidate");
 data.reviewStatus=data.reviewRequested?"pending":"not-needed";
 return finalizeEnergy(data);
}
