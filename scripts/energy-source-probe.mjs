import {writeFile,mkdir} from "node:fs/promises";import * as cheerio from "cheerio";
const dir="F:/ChatGPT/temp/energy-hot-sources";await mkdir(dir,{recursive:true});
const sites={henan:"https://hnsggzyjy.henan.gov.cn/",anyang:"https://ggzy.anyang.gov.cn/",nea:"https://www.nea.gov.cn/",henan_drc:"https://fgw.henan.gov.cn/"};
await Promise.all(Object.entries(sites).map(async([key,url])=>{try{
const res=await fetch(url,{signal:AbortSignal.timeout(20000)});const html=await res.text();await writeFile(dir+"/"+key+".html",html);
const $=cheerio.load(html);const a=$("a[href]").toArray().filter(e=>$(e).text().trim().length>12);
console.log(JSON.stringify({key,status:res.status,length:html.length,links:a.slice(0,20).map(e=>({title:$(e).text().trim().slice(0,110),href:$(e).attr("href"),parent:$(e).parent().attr("class"),grandparent:$(e).parent().parent().attr("class")}))}));
}catch(e){console.log(JSON.stringify({key,error:String(e)}))}}));
