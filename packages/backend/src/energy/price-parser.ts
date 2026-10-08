import * as cheerio from "cheerio";
import { PRICE_SOURCES } from "@aihot/industry/price-sources";
import { EnergySchema, groundedEnergy } from "./evidence.ts";
import type { EnergyData, EvidenceField } from "@aihot/contracts/energy";
export type PriceSource = (typeof PRICE_SOURCES)[number];
export interface ParsedPrices { text:string; data:EnergyData; publishedAt:Date|null; period:string|null; dateNote:string }
const ev=(value:string|null|undefined,quote=value):EvidenceField|null=>value&&quote?{value,quote}:null;
/** Fixed public formats only. A changed layout fails closed before it can replace verified material. */
export function parsePriceSource(source:PriceSource,input:string):ParsedPrices {
 let text=input,tables:string[][][]=[],dateNote="报价日期",publishedAt:Date|null=null,period:string|null=null;
 if(source.format==="html"){
  const $=cheerio.load(input);$("script,style,nav,footer").remove();
  text=$("body").text().replace(/[\t ]+/g," ").replace(/\n\s*\n/g,"\n");
  tables=$("table").toArray().map(t=>$(t).find("tr").toArray().map(r=>$(r).find("td,th").toArray().map(c=>$(c).text().replace(/\s+/g," ").trim())));
  const stamp=text.match(/发布时间[：:]\s*(\d{4}-\d\d-\d\d)\s+(\d\d:\d\d:\d\d)/)?.[0];
  if(stamp)publishedAt=new Date(stamp.replace(/^[^\d]+/,"").replace(" ","T")+"+08:00");
  if(source.parser.startsWith("infolink")){
   const raw=$(".date").first().text().trim();
   if(!/^[A-Za-z]+ \d{1,2}, \d{4}$/.test(raw))throw new Error("公开表格更新日期格式变化");
   publishedAt=new Date(raw+" 00:00:00 GMT+0800");
   if(!Number.isFinite(publishedAt.getTime()))throw new Error("公开表格更新日期无效");
   dateNote="表格更新日；价格计价区间见原文";
   period=raw;
  }
 }
 const flat=text.replace(/\s+/g,"");
 const find=(pattern:RegExp)=>{const match=flat.match(pattern);if(!match)throw new Error(source.id+"：关键字段或表格结构变化");return match;};
 const prices:Record<string,EvidenceField|null>[]=[];
 const add=(fields:Record<string,EvidenceField|null>)=>prices.push(fields);
 let location:EvidenceField|null=null,projectName:EvidenceField|null=null,reviewRequested=false;
 if(source.parser==="infolink-pv"||source.parser==="infolink-ess"){
  const pv=source.parser==="infolink-pv";
  const selected=pv?[/182\*182-210mm\/210mm.*TOPCon.*\(RMB\)/]:[/314Ah.*\(RMB\)/,/直流侧.*\(2h\).*\(RMB\)/,/交流侧.*\(2h\).*\(RMB\)/];
  for(const pattern of selected){
   const table=tables.find(t=>t.some(r=>pattern.test(r[0]??"")));
   const row=table?.find(r=>pattern.test(r[0]??""));
   if(!row||!table||table[0]?.[3]!=="均价"||!/^\d+(\.\d+)?$/.test(row[3]??""))throw new Error("均价表头、行或公开金额变化");
   const subject=row[0]!,quote=row.join(" ");
   const range=pv?find(/\d{1,2}\.\d{1,2}-\d{1,2}\.\d{1,2}/)[0]:null;
   if(pv)period=period+"|"+range;
   add({subject:ev(subject),specification:ev(subject),amount:ev(row[3],quote),unit:ev(pv?"W":"Wh",pv?"（W）":"（Wh）"),currency:ev("RMB",subject),
    region:ev("中国"),kind:ev("均价"),asOf:ev(range),taxBasis:!pv&&/314Ah/.test(subject)?ev("含税","中国区市场电芯（含税）"):null,
    serviceScope:pv?ev("出厂价格（不含内陆运输费用）"):null});
  }
 }else if(source.parser==="market"){
  const stamp=flat.match(/\d{4}-\d\d-\d\d\d\d:\d\d/);
  // This is a dated statistical notice, not a continuously updating market quote.
  if(stamp)publishedAt=new Date(stamp[0].slice(0,10)+"T00:00:00+08:00");
  dateNote="历史统计区间（年份见公告正文）";
  const interval=find(/\d{1,2}月\d{1,2}日至\d{1,2}日/)[0];
  const year=find(/\d{4}年春节期间/)[0];
  period=year+" "+interval;
  location=ev("河南");
  for(const subject of ["日前市场","实时市场"]){
   const match=find(new RegExp(subject+"出清总电量[\\d.]+亿千瓦时，市场均价([\\d.]+)元/千瓦时"));
   add({subject:ev(subject,match[0]),amount:ev(match[1],match[0]),unit:ev("元/千瓦时",match[0]),currency:ev("元",match[0]),kind:ev("市场均价",match[0]),region:location,asOf:ev(interval),specification:ev(subject,match[0])});
  }
 }else if(source.parser==="epc"){
  find(/项目总预算[\d.]+万元/);const date=find(/发布时间[：:]\d{4}-\d\d-\d\d/)[0].split(/[：:]/)[1]!;
  dateNote="预算公告日期";location=ev("河南省·焦作市·市辖区");
  const specs=["光伏系统","储能","400kw充电桩","7kw充电桩","2000KVA箱式变压器"];
  const scope=find(/2\.2项目概况[：:](.+?)2\.3招标范围/)[1]!;
  for(const spec of specs){
   const m=find(new RegExp(spec+"(预算综合单价|综合单价)([\\d.]+)(元/(?:w|kWh|台))"));
   add({subject:ev(spec,m[0]),specification:ev(spec,m[0]),amount:ev(m[2],m[0]),unit:ev(m[3],m[0]),currency:ev("元",m[0]),region:location,asOf:ev(date),kind:ev(m[1],m[0]),serviceScope:ev(scope),lot:ev("一个标段")});
  }
 }else if(source.parser==="supervision"){
  const table=tables.find(t=>t[0]?.[1]==="中标候选人名称"&&t[0]?.[2]==="投标总报价（元）");
  if(!table||table.length<3)throw new Error("监理候选报价表结构变化");
  dateNote="开标、评标日期";const date=find(/\d{4}年\d{1,2}月\d{1,2}日在新乡市公共资源交易中心/)[0].split("在")[0]!;
  location=ev("辉县市");projectName=ev("辉县市电动汽车充电设施建设项目EPC总承包及监理");
  for(const row of table.slice(1)){
   if(!/^\d+(\.\d+)?$/.test(row[2]??"")||!row[3]?.includes("全过程监理"))throw new Error("监理报价行结构变化");
   add({subject:ev("监理",projectName!.value),specification:projectName,amount:ev(row[2],row.join(" ")),unit:ev("元","投标总报价（元）"),currency:ev("元","投标总报价（元）"),kind:ev("投标总报价","投标总报价（元）"),asOf:ev(date),region:location,lot:ev("二标段"),supplier:ev(row[1]),serviceScope:ev(row[3])});
  }
 }else if(source.parser==="charging"){
  const m=find(/服务费控制价为([\d.]+)(元\/度)/);
  location=ev("安阳市文峰区");dateNote="计价日期原文未明确；项目年份不等于计价日期";
  add({subject:ev("新能源环卫车辆充电服务项目"),amount:ev(m[1],m[0]),unit:ev(m[2],m[0]),currency:ev("元",m[0]),region:location,kind:ev("服务费控制价",m[0]),serviceScope:ev("新能源环卫车辆充电服务项目"),specification:null});
 }else if(source.parser==="inverters"){
  dateNote="交易背景、报价日期尚未核实";reviewRequested=true;
  const m=find(/晶硅组件(.{0,100}?)1731块(\d+(?:\.\d+)?)\s*1142460/);
  add({subject:ev("晶硅组件"),specification:ev("HS-210-B132DS"),amount:ev(m[2],m[0]),unit:ev("块",m[0]),currency:ev("元","单价（元）"),kind:ev("报价明细表")});
  for(const sku of ["ASW100K-LT","ASW150K-LT"]){
   const row=find(new RegExp(sku+"\\d+台(\\d+)\\d{5,6}"));
   // Quantities, unit prices and totals must agree; use the known column break in the original extracted line.
   const line=text.match(new RegExp(sku+"\\s+\\d+台\\s+(\\d+)\\s+(\\d+)"));
   if(!line)throw new Error("逆变器报价列断行变化");
   add({subject:ev(sku),specification:ev(sku),amount:ev(line[1],line[0]),unit:ev("台",line[0]),currency:ev("元","单价（元）"),kind:ev("报价明细表")});
  }
 }else if(source.parser==="ops"){
  dateNote="评审日期；五年服务总价";const date=find(/评审日期[：:]\d{4}年\d{1,2}月\d{1,2}日/)[0].split(/[：:]/)[1]!;
  location=ev("方城县");
  const pages=text.split(/【第\d+页】/).filter(v=>v.trim());
  for(const [index,subject] of ["低压运维服务","全区域高压运维服务"].entries()){
   const page=pages[index]??"";const m=page.match(/([\d]+\.\d{2})\s+金额\s+元/);
   if(!m)throw new Error("运维中标金额列结构变化");
   add({subject:ev(subject),specification:ev(subject),amount:ev(m[1],m[0]),unit:ev("元",m[0]),currency:ev("元",m[0]),kind:ev("中标金额"),region:location,asOf:ev(date),lot:ev(index===0?"第三标段":"第四标段"),serviceScope:ev("五年","服务期：五年")});
  }
 }
 if(!prices.length)throw new Error("未找到可核对的报价");
 const data=groundedEnergy(EnergySchema.parse({prices,location,projectName,reviewRequested}),text)!;
 if(data.issues.length)throw new Error("原文证据核对失败："+data.issues.join("；"));
 if(reviewRequested)data.issues.push("缺少主公告、成交阶段和报价日期，交易背景未确认");
 return {text,data,publishedAt,period,dateNote};
}
