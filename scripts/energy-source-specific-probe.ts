import {mkdir,writeFile,readFile} from "node:fs/promises";import * as cheerio from "cheerio";
const dir="F:/ChatGPT/downloads/energy-hot-sources-batch3";await mkdir(dir,{recursive:true});
const urls:Record<string,string>={
ay_trade_js:"https://ggzy.anyang.gov.cn/ayggzy/js/tradelist.js",
ayzb_public_js:"https://www.ayzbcg.com/js/apppublic.js",
hnzb_pv:"https://hnztbkhd.fgw.henan.gov.cn/xxfbcms/search/bulletin.html?dates=300&categoryId=88&page=1&showStatus=1&word="+encodeURIComponent("光伏"),
dt_bundle:"https://www.cdt-ec.com/portal/assets/index-DLE8WBlK.js",
zfcg_bid:"https://zfcg.henan.gov.cn/anyang/list2?pageNo=1&pageSize=16&gglx=7",
zfcg_intent:"https://zfcg.henan.gov.cn/anyang/list2?pageNo=1&pageSize=16&gglx=11",
ctg_page2:"https://eps.ctg.com.cn/cms/channel/1ywgg1/index_2.htm",
sun_page2:"https://www.sunbidding.com/jzbgg/index_2.jhtml",
bjx_bid:"https://chuneng.bjx.com.cn/zhaobiao/",
mp_index:"https://weixin.sogou.com/weixin?type=2&query="+encodeURIComponent("安阳 光伏 招标")
};
let index=0;const keys=Object.keys(urls);const results:unknown[]=[];
await Promise.all(Array.from({length:3},async()=>{while(index<keys.length){const key=keys[index++]!;
try{const res=await fetch(urls[key]!,{signal:AbortSignal.timeout(20000)});const html=await res.text();await writeFile(dir+"/"+key+".html",html);const $=cheerio.load(html);
const links=$("a[href]").toArray().map(e=>({title:$(e).text().replace(/\s+/g," ").trim(),href:$(e).attr("href"),parent:$(e).parent().prop("tagName"),class:$(e).parent().attr("class")})).filter(e=>e.title.length>6);
const item={key,url:urls[key],status:res.status,length:html.length,title:$("title").text(),links};results.push(item);console.log(JSON.stringify({...item,links:links.slice(-7)}));}
catch(e){const item={key,error:String(e)};results.push(item);console.log(JSON.stringify(item));}}}));
await writeFile(dir+"/specific.json",JSON.stringify(results,null,2));
