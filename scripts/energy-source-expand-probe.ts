import {mkdir,writeFile} from "node:fs/promises";
import * as cheerio from "cheerio";
const dir="F:/ChatGPT/downloads/energy-hot-sources-batch3";
await mkdir(dir,{recursive:true});
const sites:Record<string,string>={
anyang:"https://ggzy.anyang.gov.cn/",
henan:"https://hnsggzyjy.henan.gov.cn/",
anyang_zfcg:"https://zfcg.henan.gov.cn/anyang/",
henan_zfcg:"https://zfcg.henan.gov.cn/",
anyang_drc:"https://fgw.anyang.gov.cn/",
henan_drc:"https://fgw.henan.gov.cn/",
henan_nea:"https://henb.nea.gov.cn/",
mrcg:"https://www.mrcg.com/",
hnygcg:"https://www.hnygcg.com/",
hnzb:"https://hnztbkhd.fgw.henan.gov.cn/",
hnzb2:"http://hndzzb.com/",
cebp:"http://www.cebpubservice.com/",
sgcc:"https://ecp.sgcc.com.cn/ecp2.0/portal/",
chng:"https://ec.chng.com.cn/",
dt:"https://www.cdt-ec.com/",
chd:"https://www.chdtp.com/pages/wzglS/homepage/index.jsp",
chn:"https://www.chnenergybidding.com.cn/",
spic:"https://ebid.espic.com.cn/",
powerchina:"https://bid.powerchina.cn/",
cgn:"https://ecp.cgnpc.com.cn/",
ctg:"https://eps.ctg.com.cn/",
sun:"https://www.sunbidding.com/",
ayzb:"https://www.ayzbcg.com/",
pv:"https://guangfu.bjx.com.cn/",
storage:"https://chuneng.bjx.com.cn/",
power:"https://news.bjx.com.cn/",
hlx:"https://www.hlxzhjy.com/"
};
const keys=Object.keys(sites);const results:unknown[]=[];
let index=0;await Promise.all(Array.from({length:3},async()=>{
while(index<keys.length){const key=keys[index++]!;try{
const url=sites[key]!;const res=await fetch(url,{signal:AbortSignal.timeout(18000)});
const html=await res.text();await writeFile(dir+"/"+key+".html",html);
const $=cheerio.load(html);const links=$("a[href]").toArray().map(e=>({title:$(e).text().replace(/\s+/g," ").trim(),href:$(e).attr("href"),parent:$(e).parent().prop("tagName"),class:$(e).parent().attr("class")})).filter(e=>e.title.length>8);
const item={key,url,status:res.status,length:html.length,title:$("title").text(),links:links.slice(0,50),scripts:$("script[src]").toArray().map(e=>$(e).attr("src"))};
results.push(item);console.log(JSON.stringify({...item,links:item.links.slice(0,8),scripts:item.scripts.slice(-5)}));
}catch(e){const item={key,url:sites[key],error:String(e)};results.push(item);console.log(JSON.stringify(item));}}}));
await writeFile(dir+"/probe.json",JSON.stringify(results,null,2));
