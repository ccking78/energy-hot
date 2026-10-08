// Explicit, bounded connectivity check; never run by page reads or the background worker.
import {z} from "zod";
import {chatJson} from "@aihot/backend/providers/llm";
import {energyBudget} from "@aihot/backend/energy/budget";
import {sql,closeDb} from "@aihot/backend/db";
const before=await energyBudget();
process.env.ENERGY_MODEL_BUDGET_CNY=String(Math.min(before.limit??20,before.used+1));
let succeeded=0;
try{
 for(const model of ["qwen3.7-flash","qwen3.7-plus"]){
  const result=await chatJson({model,purpose:"energy_connectivity",subject:"energy:connectivity:20261002:"+model,promptVersion:"energy-connectivity-v1",system:'Return a JSON object with the single boolean property "ok".',user:'Return {"ok":true}. Request nonce: '+crypto.randomUUID(),schema:z.object({ok:z.literal(true)}),maxTokens:512,timeoutMs:45000});
  succeeded++;
  console.log(JSON.stringify({model,ok:result.data.ok,reused:result.reused,usage:result.usage}));
 }
 const samples=await sql`SELECT id,source_id,title,body_status,length(coalesce(body_text,'')) AS body_chars,published_at FROM articles WHERE source_id NOT LIKE 'energy-demo-%' AND title ~ '(电|监理|储能|能源|风|光伏)' ORDER BY body_status='ok' DESC,published_at DESC NULLS LAST LIMIT 12`;
 console.log(JSON.stringify({publicCandidates:samples}));
}catch(error){
 let message=String(error);
 for(const secret of [process.env.DASHSCOPE_API_KEY,process.env.LLM_API_KEY])if(secret)message=message.replaceAll(secret,"[hidden]");
 console.log(JSON.stringify({ok:false,error:message.slice(0,500)}));
 process.exitCode=1;
}finally{
 const after=await energyBudget();
 console.log(JSON.stringify({succeeded,callsAdded:after.calls-before.calls,estimatedCnyAdded:after.used-before.used,uncertainCny:after.uncertain}));
 await closeDb();
}
