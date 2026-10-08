import type {EnergyData} from "@aihot/contracts/energy";
// Financial figures, dates and eligibility conditions come only from verified fields.
export function groundedSummary(category:string|null,data:EnergyData|null,title:string):string|null{
 if(!data)return null;
 const clauses:string[]=[];
 if(category==="tenders"){
  clauses.push(data.stage?.value??"公告阶段见原文");
  if(data.scope)clauses.push("范围："+data.scope.value);
  if(data.location)clauses.push("地点："+data.location.value);
  clauses.push("文件获取截止："+(data.documentDeadline?.value??"原文未明确"));
  clauses.push("投标截止或开标："+(data.bidDeadline?.value??"原文未明确"));
  if(data.qualification&&data.qualification.value.length<=180)clauses.push("资格条款节选："+data.qualification.value);
  clauses.push("完整资格、业绩及正式时间以原文为准，公司条件待核实");
 }else if(category==="policy"){
  clauses.push(title.includes("征求意见")?"本次为征求意见，非正式生效文件":"政策状态及具体内容以原文为准");
  if(data.policyChanges)clauses.push(data.policyChanges.value);
  if(data.applicableArea)clauses.push("适用范围："+data.applicableArea.value);
  clauses.push("生效时间："+(data.effectiveDate?.value??"原文未明确"));
  if(data.applicationDeadline)clauses.push("意见反馈或申报期限："+data.applicationDeadline.value);
 }else if(category==="prices"){
  const prices=data.prices??(data.price?[data.price]:[]);
  if(!prices.length)clauses.push("尚未提取可核对的报价，系统保留为候选");
  for(const p of prices.slice(0,3)){
   const fields=[p.subject?.value??p.specification?.value??"对象未明确",
    "金额："+(p.amount?.value??"未明确")+" "+(p.unit?.value??"单位未明确"),
    "性质："+(p.kind?.value??"未明确"),"期间："+(p.asOf?.value??"未明确")];
   if(p.supplier)fields.push("报价方："+p.supplier.value);
   if(p.lot)fields.push("标段："+p.lot.value);
   clauses.push(fields.join("，"));
  }
  if(prices.length>3)clauses.push("另有"+(prices.length-3)+"条报价，见明细");
  if(!data.comparable)clauses.push("比较条件未齐全，不据此排高低或判断涨跌");
 }else return null;
 return clauses.join("；")+"。";
}
