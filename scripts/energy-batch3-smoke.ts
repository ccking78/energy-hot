import assert from "node:assert/strict";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {memberLogin} from "@aihot/backend/energy/auth";
import {sql,closeDb} from "@aihot/backend/db";
import {spawn} from "node:child_process";
const base="http://localhost:3000";
const existing=await readFile("scripts/energy-smoke.ts","utf8"),match=existing.match(/memberLogin\("demo","([^"]+)"\)/);assert.ok(match);
const token=await memberLogin("demo",match[1]!);assert.ok(token);const headers={cookie:"energy_member="+token};
const [before]=await sql`SELECT count(*)::int AS n FROM receipt_attempts`;
for(const path of ["/updates","/prices","/"]){const response=await fetch(base+path,{redirect:"manual"});assert.equal(response.status,302);}
for(const path of ["/api/energy/updates","/api/energy/items","/api/energy/projects.csv"]){const response=await fetch(base+path,{redirect:"manual"});assert.equal(response.status,401);}
async function json(path:string){const r=await fetch(base+path,{headers});assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store");return r.json();}
const updates=await json("/api/energy/updates");
assert.equal(updates.sources.length,27);assert.ok(updates.sources.every((s:any)=>s.status==="ok"));
assert.ok(updates.sources.filter((s:any)=>s.indexOnly).length===3);
assert.ok(updates.gaps.some((s:any)=>s.name.includes("国家电网")));
assert.equal(updates.sources.find((s:any)=>s.id==="energy-anyang").url,"https://ggzy.anyang.gov.cn/");
const formal=await json("/api/energy/items?region=all");
assert.ok(formal.total>=10);for(let page=1;page<=Math.ceil(formal.total/20);page++){const items=page===1?formal:await json("/api/energy/items?region=all&page="+page);assert.ok(!items.items.some((s:any)=>String(s.sourceName).includes("公众号")));}
const candidate=await json("/api/energy/items?region=all&view=candidates");
assert.ok(candidate.total>=30);
const csv=await fetch(base+"/api/energy/projects.csv?region=all&view=candidates",{headers});assert.equal(csv.status,200);const text=await csv.text();
assert.ok(!text.includes("公众号检索线索"));
const rows=text.split("\r\n");assert.ok(rows.length>1);
const originalPrice=await json("/api/energy/prices?q="+encodeURIComponent("InfoLink"));
assert.equal(originalPrice.total,4);assert.ok(originalPrice.rows.every((r:any)=>r.quote.disposition!=="candidate"));
const restrictedPrice=await json("/api/energy/prices?view=candidates&q="+encodeURIComponent("汝阳"));
assert.equal(restrictedPrice.total,3);assert.ok(restrictedPrice.rows.every((r:any)=>r.quote.disposition==="candidate"));
for(const path of ["/updates","/?region=all","/?view=candidates&region=all","/prices"]){const r=await fetch(base+path,{headers});assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store");}
const [after]=await sql`SELECT count(*)::int AS n FROM receipt_attempts`;assert.equal(after!.n,before!.n,"page reads add no paid calls");
await mkdir("F:/ChatGPT/outputs",{recursive:true});
await writeFile("F:/ChatGPT/outputs/EnergyHot_第三批_正式项目_20261002.csv",text,"utf8");
console.log(JSON.stringify({sources:updates.sources.length,collected:updates.sources.reduce((a:number,s:any)=>a+s.collected,0),formal:updates.formal,candidates:updates.candidates,projects:rows.length-1,paidCallsAdded:0,unauthorizedBlocked:true}));
const child=spawn(process.execPath,["scripts/smoke.ts","--base",base],{stdio:"inherit",env:{...process.env,SMOKE_COOKIE:headers.cookie}});
const code=await new Promise<number|null>((resolve,reject)=>{child.on("error",reject);child.on("exit",resolve)});await closeDb();process.exit(code??1);
