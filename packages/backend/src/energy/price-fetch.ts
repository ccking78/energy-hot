import {mkdir,writeFile} from "node:fs/promises";
import {execFile} from "node:child_process";import {promisify} from "node:util";import path from "node:path";
import {PRICE_SOURCES} from "@aihot/industry/price-sources";
import {guardedFetch} from "../lib/http-fetch.ts";import {sha256} from "../lib/ids.ts";import {sql} from "../db.ts";import {REPO_ROOT,config} from "../config.ts";
import {importPriceSource,markPriceFailure} from "./price-import.ts";
export async function refreshPriceSource(id:string){
 const source=PRICE_SOURCES.find(s=>s.id===id);if(!source)throw new Error("Unknown price source");
 const sourceId="energy-price-"+id;
 await sql`INSERT INTO sources(id,name,kind,enabled,site_fulltext,syndicate_fulltext,config)
 VALUES(${sourceId},${source.name},'external',false,false,false,${sql.json({priceFamily:source.family,url:source.url} as never)})
 ON CONFLICT(id) DO UPDATE SET config=sources.config||excluded.config`;
 try{
  const response=await guardedFetch(source.url,{timeoutMs:25000,maxBytes:12*1024*1024});if(response.status!==200)throw new Error("HTTP "+response.status);
  const hash=sha256(response.body.toString("base64"));
  const [prior]=await sql`SELECT raw_hash,status,parser_version FROM energy_price_sources WHERE source_id=${sourceId}`;
  if(prior?.raw_hash===hash&&prior.status==="ok"&&prior.parser_version==="price-v1"){
   await sql`UPDATE energy_price_sources SET checked_at=now(),last_ok_at=now(),error=null WHERE source_id=${sourceId}`;return {changed:false,unchanged:true};
  }
  let input:string;
  if(source.format==="html")input=response.text();
  else{
   const python=process.env.ENERGY_PYTHON;if(!python)throw new Error("PDF extraction needs ENERGY_PYTHON with pdfplumber");
   const dir=process.env.PRICE_DOWNLOAD_DIR??path.join(config.dataDir,"price-downloads");await mkdir(dir,{recursive:true});
   const file=path.join(dir,id+"-"+hash.slice(0,12)+".pdf");await writeFile(file,response.body);
   const {stdout}=await promisify(execFile)(python,[path.join(REPO_ROOT,"scripts/energy-price-pdf.py"),file],{encoding:"utf8",maxBuffer:5*1024*1024,timeout:180000,env:{...process.env,PYTHONIOENCODING:"utf-8"}});
   input=stdout;
  }
  const result=await importPriceSource(source,input);
  await sql`UPDATE energy_price_sources SET raw_hash=${hash} WHERE source_id=${sourceId}`;return result;
 }catch(error){await markPriceFailure(sourceId,error);throw error;}
}
