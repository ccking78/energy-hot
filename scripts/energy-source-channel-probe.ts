import {mkdir,writeFile,readFile} from "node:fs/promises";import * as cheerio from "cheerio";
const dir="F:/ChatGPT/downloads/energy-hot-sources-batch3";await mkdir(dir,{recursive:true});
const urls:Record<string,string>={
henan_retry:"https://hnsggzyjy.henan.gov.cn/",
hnzb_list:"https://hnztbkhd.fgw.henan.gov.cn/xxfbcms/search/bulletin.html?dates=300&categoryId=88&page=1&showStatus=1&word="+encodeURIComponent("安阳"),
zy:"https://www.zybtp.com/",
ayzb_js:"https://www.ayzbcg.com/js/index.js",
dt_js:"https://www.cdt-ec.com/assets/index-DLE8WBlK.js",
chd_list:"https://www.chdtp.com",
anyang_plan:"https://ggzy.anyang.gov.cn/ayggzy/jyxx/001001/001001001/tradelist.html",
sun_list:"https://www.sunbidding.com/jzbgg/index.jhtml",
ctg_list:"https://eps.ctg.com.cn/cms/channel/1ywgg1/index.htm",
zfcg_list:"https://zfcg.henan.gov.cn/anyang/list2?pageNo=1&pageSize=16&gglx=3",
in_en:"https://chuneng.in-en.com/",
solarbe:"https://cn.solarbe.com/",
henan_nea_list:"https://henb.nea.gov.cn/dtyw/jgdt/",
sun_detail:"https://www.sunbidding.com/zfcqgg/67429.jhtml"
};
let index=0;const keys=Object.keys(urls);const results:unknown[]=[];
await Promise.all(Array.from({length:3},async()=>{while(index<keys.length){const key=keys[index++]!;
try{const res=await fetch(urls[key]!,{signal:AbortSignal.timeout(22000)});const html=await res.text();await writeFile(dir+"/"+key+".html",html);const $=cheerio.load(html);
const links=$("a[href]").toArray().map(e=>({title:$(e).text().replace(/\s+/g," ").trim(),href:$(e).attr("href"),parent:$(e).parent().prop("tagName"),class:$(e).parent().attr("class")})).filter(e=>e.title.length>5);
const item={key,url:urls[key],status:res.status,length:html.length,title:$("title").text(),links,scripts:$("script[src]").toArray().map(e=>$(e).attr("src"))};results.push(item);console.log(JSON.stringify({...item,links:links.slice(0,6)}));}
catch(e){const item={key,error:String(e)};results.push(item);console.log(JSON.stringify(item));}}}));
await writeFile(dir+"/channels.json",JSON.stringify(results,null,2));
