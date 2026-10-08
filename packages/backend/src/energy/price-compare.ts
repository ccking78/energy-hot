import type { EnergyPrice } from "@aihot/contracts/energy";
import type { PriceRow, PriceComparison } from "@aihot/contracts/prices";
const compact=(value:string)=>value.normalize("NFKC").replace(/\s+/g,"").toLowerCase();
export const PRICE_LABELS:Record<string,string>={subject:"报价对象",amount:"金额",unit:"计价单位",currency:"币种",region:"地区",asOf:"计价日期",specification:"规格",serviceScope:"服务范围",taxBasis:"税费口径",kind:"价格性质",lot:"标段",supplier:"报价方"};
/** Convert only explicit units in the same currency. No exchange rates, inferred capacity or annualisation. */
export function normalizePrice(p:EnergyPrice):PriceRow["normalized"]{
 const raw=p.amount?.value.replace(/[,，]/g,"")??"";
 if(!/^-?\d+(\.\d+)?$/.test(raw))return null;
 let amount=Number(raw);if(!Number.isFinite(amount)||!p.unit)return null;
 const currency=compact(p.currency?.value??"");
 if(!["人民币","元","rmb","cny","¥","￥"].includes(currency))return null;
 let unit=compact(p.unit.value).replace(/^(人民币|rmb|cny|¥|￥)/,"元");
 if(unit==="万元"){amount*=10000;unit="元";}
 else if(unit==="元/wh"||unit==="wh"){amount*=1000;unit="元/kWh";}
 else if(["元/kwh","kwh","元/千瓦时","千瓦时","元/度","度"].includes(unit))unit="元/kWh";
 else if(["元/kw","kw"].includes(unit)){amount/=1000;unit="元/W";}
 else if(["元/w","w"].includes(unit))unit="元/W";
 else if(unit==="元")unit="元";
 else if(["台","块","套"].includes(unit))unit="元/"+unit;
 else if(/^元\/(台|块|套)$/.test(unit)){}
 else return null;
 return {amount:Number(amount.toPrecision(12)),unit,currency:"CNY"};
}
export function comparePrices(rows:PriceRow[]):PriceComparison {
 const reasons:string[]=[];
 if(rows.length<2||rows.length>4)reasons.push("请选择 2 至 4 条报价");
 for(const row of rows){
  if(row.quote.disposition==="candidate")reasons.push("候选报价不可计算差价");
  if(!row.quote.comparable)reasons.push(...row.quote.missing.filter(k=>!["supplier","lot","subject"].includes(k)).map(k=>"缺少"+(PRICE_LABELS[k]??k)));
  if(!row.normalized)reasons.push("计价单位或币种无法安全换算");
 }
 if(rows.length>=2){
  const base=rows[0]!;
  const fields=["subject","region","asOf","specification","serviceScope","taxBasis","kind","lot"] as const;
  for(const row of rows.slice(1)){
   if(base.family!==row.family)reasons.push("价格类别不同");
   if(base.normalized?.unit!==row.normalized?.unit||base.normalized?.currency!==row.normalized?.currency)reasons.push("计价单位或币种不同");
   for(const key of fields)if(compact(base.quote[key]?.value??"")!==compact(row.quote[key]?.value??""))reasons.push((PRICE_LABELS[key]??key)+"不同");
   // Partial dates cannot merge across years or unknown publication years.
   if(base.quote.asOf&&!/\d{4}/.test(base.quote.asOf.value)){
    const year=(v:string|null)=>v?new Date(new Date(v).getTime()+8*3600000).getUTCFullYear():null;
    const a=year(base.publishedAt),b=year(row.publishedAt);
    if(!a||!b||a!==b)reasons.push("计价年份未明确或不同");
   }
  }
 }
 const allowed=reasons.length===0;
 // Pairwise change is first selected -> second selected; more rows are shown without a single misleading delta.
 const difference=allowed&&rows.length===2?Number((rows[1]!.normalized!.amount-rows[0]!.normalized!.amount).toPrecision(12)):null;
 const percentage=difference!==null&&rows[0]!.normalized!.amount>0?Number((difference/rows[0]!.normalized!.amount*100).toPrecision(6)):null;
 return {rows,allowed,reasons:[...new Set(reasons)],difference,percentage,unit:allowed?rows[0]?.normalized?.unit??null:null};
}
