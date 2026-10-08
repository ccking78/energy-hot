import "./setup.ts";import {test,after} from "node:test";import assert from "node:assert/strict";
import {sql,closeDb} from "@aihot/backend/db";import {energySlot,nextEnergySlot,energyUpdateTick} from "@aihot/backend/energy/updates";import {listingPages} from "@aihot/backend/sources/listing-pages";import {fromHtml} from "@aihot/backend/sources/web-list";import {discoveryHints} from "@aihot/backend/energy/discovery";import type {SourceRow} from "@aihot/backend/sources/types";import {fetchJsonList} from "@aihot/backend/sources/json-list";import {stub} from "./setup.ts";
after(closeDb);
const s:SourceRow={id:"update-test",name:"test",kind:"web_list",config:{url:"https://example.com/"},tier:"T1",participation_mode:"editorial",first_party:true,enabled:true,interval_minutes:480,cursor:null,fail_count:0};
test("Beijing 08/16 boundaries and startup before 08:00 merge into the latest slot",()=>{
 const cases=[["2026-10-02T07:59:59+08:00","2026-10-01T08:00:00.000Z","2026-10-02T00:00:00.000Z"],["2026-10-02T08:00:00+08:00","2026-10-02T00:00:00.000Z","2026-10-02T08:00:00.000Z"],["2026-10-02T16:00:00+08:00","2026-10-02T08:00:00.000Z","2026-10-03T00:00:00.000Z"]];
 for(const [now,latest,next] of cases){assert.equal(energySlot(new Date(now!)).toISOString(),latest);assert.equal(nextEnergySlot(new Date(now!)).toISOString(),next);}
});
test("explicit listing pages are bounded, preserve each page's URL/body and fail without partial commit",async()=>{
 const read:string[]=[];
 const result=await listingPages({...s,config:{...s.config,listingPages:[{url:"https://example.com/a"},{url:"https://example.com/b",bodyJson:{pn:50}}]}},async page=>{read.push(page.config.url);return [{url:page.config.url,title:JSON.stringify(page.config.bodyJson??{})}];});
 assert.equal(result.length,2);assert.deepEqual(read,["https://example.com/a","https://example.com/b"]);assert.equal(result[1]!.title,'{"pn":50}');
 await assert.rejects(()=>listingPages({...s,config:{listingPages:Array(31).fill({url:"https://example.com/"})}},async()=>[]));
 await assert.rejects(()=>listingPages({...s,config:{listingPages:[{url:"https://example.com/a"},{url:"https://example.com/b"}]}},async p=>{if(p.config.url.endsWith("b"))throw new Error("HTTP 500");return [];}),/500/);
});
test("quoted CMS links use a literal pattern, never execute javascript; full title attributes replace truncation",()=>{
 const rows=fromHtml('<table><tr><td><a title="完整光伏招标公告" href="javascript:urlOpen(\'https://example.com/notice/1\')">完整光伏...</a></td><td>2026-10-01</td></tr></table>',"https://example.com/",{...s,config:{itemSelector:"tr",linkSelector:"a",titleFromAttribute:true,linkHrefPattern:"^javascript:urlOpen\\('([^']+)'\\)$",publishedAtRegex:"([0-9]{4}-[0-9]{2}-[0-9]{2})",allowUrlPrefixes:["https://example.com/notice/"]}});
 assert.equal(rows[0]?.title,"完整光伏招标公告");assert.equal(rows[0]?.url,"https://example.com/notice/1");
 assert.equal(fromHtml('<a href="javascript:alert(1)">光伏招标</a>',"https://example.com/",s).length,0);
 assert.equal(fromHtml('<a href="/jbggg/index.jhtml">变更公告</a><a href="/jbggg/index_2.jhtml">下一页</a>',"https://example.com/",s).length,0);
});
test("public JSON pages POST their own cursor and retain Beijing date-time",async()=>{
 const {config}=await import("@aihot/backend/config");const previous=config.allowPrivateNetworkFetch;config.allowPrivateNetworkFetch=true;
 const cursors:number[]=[];const local=await stub((_hit,req)=>{const pn=JSON.parse(req.body).pn;cursors.push(pn);return {result:{records:[{id:pn,title:"光伏公告",webdate:"2026-10-01 18:39:46"}]}};});
 try{const rows=await fetchJsonList({...s,kind:"json_list",config:{url:local.url,method:"POST",bodyJson:{pn:0},itemsPath:"result.records",titlePaths:["title"],urlTemplate:local.url+"/notice/{id}",publishedAtPath:"webdate",listingPages:[{url:local.url,bodyJson:{pn:0}},{url:local.url,bodyJson:{pn:50}}]}});
 assert.deepEqual(cursors,[0,50]);assert.equal(rows.length,2);assert.equal(rows[0]!.publishedAt!.toISOString(),"2026-10-01T10:39:46.000Z");}finally{config.allowPrivateNetworkFetch=previous;await local.close();}
});
test("公众号索引保留账号和索引日期，不把链接或摘要价格当作正文",()=>{
 const rows=discoveryHints('<div class="txt-box"><h3><a href="/link?x=1">安阳 光伏 招标</a></h3><p class="txt-info">摘要0.4元/度</p><div class="s-p"><span class="all-time-y2">公开账号</span><script>timeConvert(\'1790904600\')</script></div></div>');
 assert.equal(rows.length,1);assert.equal(rows[0]!.account,"公开账号");assert.equal(rows[0]!.title,"安阳光伏招标");assert.equal(rows[0]!.publishedAt!.getTime(),1790904600000);
 assert.equal(discoveryHints("<h1>请输入验证码</h1>").length,0);
});
test("disabled valve writes no slots and performs no external work",async()=>{
 const prior=process.env.COLLECT_ENABLED;process.env.COLLECT_ENABLED="false";let calls=0;
 try{assert.equal((await energyUpdateTick({now:new Date("2040-01-01T08:00:00+08:00"),targets:["test"],run:async()=>{calls++;}})).status,"disabled");assert.equal(calls,0);}finally{process.env.COLLECT_ENABLED=prior;}
});
test("durable slots run once, retry failed targets only, and startup supersedes older pending slots",async()=>{
 const prior=process.env.COLLECT_ENABLED;process.env.COLLECT_ENABLED="true";const now=new Date("2041-01-01T08:00:00+08:00");let good=0,bad=0;
 try{
 const run=async(t:string)=>{if(t==="good"){good++;return {ok:true};}if(++bad===1)throw new Error("temporary");return {ok:true};};
 const first=await energyUpdateTick({now,targets:["good","bad"],maxTasks:3,run});assert.equal(first.status,"running");
 await energyUpdateTick({now:new Date(now.getTime()+60000),targets:["good","bad"],run});assert.equal(good,1);assert.equal(bad,1);
 const retry=await energyUpdateTick({now:new Date(now.getTime()+6*60000),targets:["good","bad"],run});assert.equal(retry.status,"ok");assert.equal(good,1);assert.equal(bad,2);
 await energyUpdateTick({now:new Date(now.getTime()+7*60000),targets:["good","bad"],run});assert.equal(good,1);
 await energyUpdateTick({now:new Date("2041-01-02T09:00:00+08:00"),targets:["remaining"],maxTasks:0,run});
 await energyUpdateTick({now:new Date("2041-01-05T10:00:00+08:00"),targets:["latest"],run});
 const [old]=await sql`SELECT status FROM energy_update_tasks WHERE slot='2041-01-02T00:00:00Z' AND target='remaining'`;assert.equal(old!.status,"superseded");
 const [latest]=await sql`SELECT count(*)::int AS n FROM energy_update_slots WHERE slot>'2041-01-02T00:00:00Z'`;assert.equal(latest!.n,1);
 }finally{process.env.COLLECT_ENABLED=prior;await sql`DELETE FROM energy_update_tasks WHERE slot>='2040-01-01'`;await sql`DELETE FROM energy_update_slots WHERE slot>='2040-01-01'`;}
});
test("interrupted leases recover after expiry; a second process cannot overlap the active update",async()=>{
 const prior=process.env.COLLECT_ENABLED;process.env.COLLECT_ENABLED="true";const at=new Date("2042-01-01T08:00:00+08:00");
 try{
 await energyUpdateTick({now:at,targets:["recover"],maxTasks:0});
 await sql`UPDATE energy_update_tasks SET status='running',attempts=1,lease_until=${new Date(at.getTime()-1)} WHERE slot=${energySlot(at)}`;
 let calls=0;await energyUpdateTick({now:at,targets:["recover"],run:async()=>{calls++;return {};}});assert.equal(calls,1);
 const conn=await sql.reserve();try{await conn`SELECT pg_advisory_lock(284207,3)`;assert.equal((await energyUpdateTick({now:at,targets:[],run:async()=>{throw new Error("overlap")}})).status,"busy");}finally{await conn`SELECT pg_advisory_unlock(284207,3)`;conn.release();}
 }finally{process.env.COLLECT_ENABLED=prior;await sql`DELETE FROM energy_update_tasks WHERE slot>='2040-01-01'`;await sql`DELETE FROM energy_update_slots WHERE slot>='2040-01-01'`;}
});
