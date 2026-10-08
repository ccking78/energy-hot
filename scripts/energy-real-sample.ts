// Three public notices, explicitly processed in the local preview only. No scheduled work.
import {mkdir,writeFile} from "node:fs/promises";
import {sql,closeDb} from "@aihot/backend/db";
import {stopBoss} from "@aihot/backend/jobs/queue";
import {extractArticleBody} from "@aihot/backend/content/extract";
import {analyzeArticle} from "@aihot/backend/editorial/analyze";
import {energyBudget} from "@aihot/backend/energy/budget";
if(!new URL(process.env.DATABASE_URL!).pathname.endsWith("_preview"))throw new Error("Preview database required");
const ids=["g27hr9twt45es6stvrrysesl0","e3jti6c7uqjwb34imuq4x21gz","w7qr2iogd7oid9ns0bl23vqro"];
const before=await energyBudget();
process.env.ENERGY_MODEL_BUDGET_CNY=String(Math.min(before.limit??20,before.used+1));
const samples=[];
try{
 for(const id of ids){
  console.log(JSON.stringify({phase:"starting",id}));
  await extractArticleBody(id,false);
  const [a]=await sql`SELECT title,url,body_text,body_status FROM articles WHERE id=${id}`;
  if(!a||a.body_status!=="ok"){console.log(JSON.stringify({id,status:"body-unconfirmed"}));continue;}
  const result=await analyzeArticle(id);
  const [e]=await sql`SELECT data,model,reviewed_model FROM energy_item_data WHERE article_id=${id}`;
  const item={id,title:a.title,url:a.url,body:a.body_text,result,data:e?.data??null,model:e?.model??null,reviewedModel:e?.reviewed_model??null};
  samples.push(item);
  await mkdir(".data",{recursive:true});
  await writeFile(".data/energy-model-samples.json",JSON.stringify(samples,null,2));
  console.log(JSON.stringify({id,title:a.title,selected:result?.output?.selected,score:result?.output?.score,category:result?.output?.category,model:e?.model,reviewedModel:e?.reviewed_model,summary:result?.output?.summaryZh,data:e?.data}));
 }
}catch(error){
 let message=String(error);
 for(const secret of [process.env.DASHSCOPE_API_KEY,process.env.LLM_API_KEY])if(secret)message=message.replaceAll(secret,"[hidden]");
 console.log(JSON.stringify({ok:false,error:message.slice(0,500)}));process.exitCode=1;
}finally{
 const after=await energyBudget();
 console.log(JSON.stringify({samples:samples.length,callsAdded:after.calls-before.calls,estimatedCnyAdded:after.used-before.used,uncertainCny:after.uncertain}));
 await stopBoss();await closeDb();
}
