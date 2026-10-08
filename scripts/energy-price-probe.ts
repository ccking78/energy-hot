import {mkdir,writeFile} from "node:fs/promises";
import * as cheerio from "cheerio";
import {guardedFetch} from "@aihot/backend/lib/http-fetch";
import {PRICE_SOURCES} from "@aihot/industry/price-sources";
const dir="F:/ChatGPT/downloads/energy-hot-prices-20261002";await mkdir(dir,{recursive:true});
const results=await Promise.allSettled(PRICE_SOURCES.map(async(source)=>{
 const response=await guardedFetch(source.url,{timeoutMs:25000,maxBytes:12*1024*1024});
 if(response.status!==200)throw new Error(source.id+": HTTP "+response.status);
 await writeFile(dir+"/"+source.id+"."+source.format,response.body);
 if(source.format==="html"){
  const $=cheerio.load(response.text());$("script,style,nav,footer").remove();
  const text=$("body").text().replace(/[\t ]+/g," ").replace(/\n\s*\n/g,"\n");
  await writeFile(dir+"/"+source.id+".txt",text);
  await writeFile(dir+"/"+source.id+"-tables.json",JSON.stringify($("table").toArray().map(t=>$(t).find("tr").toArray().map(r=>$(r).find("td,th").toArray().map(c=>$(c).text().replace(/\s+/g," ").trim()))),null,2));
 }
 return {id:source.id,bytes:response.body.length,url:response.url};
}));
for(let i=0;i<results.length;i++)console.log(JSON.stringify({id:PRICE_SOURCES[i]!.id,...results[i],reason:results[i]!.status==="rejected"?String((results[i] as PromiseRejectedResult).reason):undefined}));
