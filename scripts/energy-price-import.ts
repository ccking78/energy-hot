import {mkdir,readFile,writeFile} from "node:fs/promises";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import { PRICE_SOURCES } from "@aihot/industry/price-sources";
import { guardedFetch } from "@aihot/backend/lib/http-fetch";
import {importPriceSource,markPriceFailure} from "@aihot/backend/energy/price-import";
import {sql,closeDb} from "@aihot/backend/db";
const args=process.argv.slice(2),cache=args.includes("--cache");
const dir=process.env.PRICE_DOWNLOAD_DIR??"F:/ChatGPT/downloads/energy-hot-prices-20261002";
await mkdir(dir,{recursive:true});
let failures=0;
for(const source of PRICE_SOURCES){
 try{
  let input:string;
  if(cache)input=await readFile(dir+"/"+source.id+(source.format==="pdf"?".txt":".html"),"utf8");
  else{
   const result=await guardedFetch(source.url,{timeoutMs:25000,maxBytes:12*1024*1024});
   if(result.status!==200)throw new Error("HTTP "+result.status);
   const file=dir+"/"+source.id+"."+source.format;await writeFile(file,result.body);
   if(source.format==="html")input=result.text();
   else{
    const python=process.env.ENERGY_PYTHON;if(!python)throw new Error("PDF 提取需要配置 ENERGY_PYTHON（含 pdfplumber）");
    const {stdout}=await promisify(execFile)(python,["scripts/energy-price-pdf.py",file],{encoding:"utf8",maxBuffer:5*1024*1024,env:{...process.env,PYTHONIOENCODING:"utf-8"}});
    input=stdout;await writeFile(dir+"/"+source.id+".txt",input);
   }
  }
  console.log(JSON.stringify({source:source.id,...await importPriceSource(source,input)}));
 }catch(error){
  failures++;
  // A fetch failure also records freshness; the last good snapshot remains available.
  await sql`INSERT INTO sources(id,name,kind,enabled,site_fulltext) VALUES(${"energy-price-"+source.id},${source.name},'external',false,false) ON CONFLICT DO NOTHING`;
  await markPriceFailure("energy-price-"+source.id,error);
  console.error(source.id+": "+String(error));
 }
}
await closeDb();process.exitCode=failures?1:0;
