import {readFile,writeFile} from "node:fs/promises";import * as cheerio from "cheerio";
const dir="F:/ChatGPT/downloads/energy-hot-sources-batch3";
const requests=[{id:"ay_index",url:"https://ggzy.anyang.gov.cn/EpointWebBuilder/rest/frontAppCustomAction/getInfoList",method:"POST",body:null},
{id:"ayzb_api",url:"https://www.ayzbcg.com/GetIndexList",method:"POST",body:null},
{id:"zfcg_search",url:"https://zfcg.henan.gov.cn/anyang/ggcx",method:"GET",body:null}];
const $=cheerio.load(await readFile(dir+"/mp_index.html","utf8"));
const link=$(".txt-box h3 a").first().attr("href");if(link)requests.push({id:"mp_redirect",url:new URL(link,"https://weixin.sogou.com").href,method:"GET",body:null});
for(const r of requests){try{const res=await fetch(r.url,{method:r.method,signal:AbortSignal.timeout(20000)});const text=await res.text();await writeFile(dir+"/"+r.id+".txt",text);const q=cheerio.load(text);console.log(JSON.stringify({id:r.id,status:res.status,url:res.url,length:text.length,body:text.slice(0,200),scripts:q("script[src]").toArray().map(e=>q(e).attr("src")),links:q("a[href]").toArray().slice(-5).map(e=>({title:q(e).text().trim(),href:q(e).attr("href")}))}));}catch(e){console.log(JSON.stringify({id:r.id,error:String(e)}));}}
