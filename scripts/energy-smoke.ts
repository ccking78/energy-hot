import{memberLogin}from"@aihot/backend/energy/auth";import{closeDb,sql}from"@aihot/backend/db";import{spawn}from"node:child_process";import assert from"node:assert/strict";
const base=process.env.SITE_URL??"http://localhost:3000";
const demoPassword=process.env.ENERGY_DEMO_PASSWORD;
if(!demoPassword)throw new Error("Set ENERGY_DEMO_PASSWORD locally before running this legacy preview script.");
const unauth=await fetch(base,{redirect:"manual"});assert.equal(unauth.status,302);assert.match(unauth.headers.get("location")!,/^\/employee\/login/);
const [before]=await sql`SELECT count(*)::int AS n FROM receipt_attempts`;
const token=await memberLogin("demo",demoPassword);assert.ok(token);
const cookie="energy_member="+token;const page=await fetch(base,{headers:{cookie}});assert.equal(page.status,200);assert.equal(page.headers.get("cache-control"),"private, no-store");
const html=await page.text();const real=process.env.ENERGY_SMOKE_REAL==="true";
if(real){
 assert.ok(html.includes("林州市县域充换电"));assert.ok(!html.includes("当前包含虚构演示记录"));
 assert.ok(!html.includes("国家能源局综合司关于公开征求"),"unresolved legacy policy stays out of formal content");
 const candidates=await fetch(base+"/?view=candidates&region=all",{headers:{cookie}});
 const candidateHtml=await candidates.text();assert.equal(candidates.status,200);
 assert.ok(candidateHtml.includes("国家能源局综合司关于公开征求"));
 assert.ok(candidateHtml.includes("系统自动复核尚未确认"));
 assert.ok(!candidateHtml.includes('id="brief-title"'),"candidates carry no formal brief");
}
else{assert.ok(html.includes("报价参考"));assert.ok(html.includes("虚构演示"));}
const query=real?"category=tenders&stage=计划&q="+encodeURIComponent("林州市县域充换电"):"category=tenders&stage=变更";
const api=await fetch(base+"/api/energy/items?"+query,{headers:{cookie}});const data=await api.json();assert.equal(data.total,1);
const csv=await fetch(base+"/api/energy/projects.csv?"+query,{headers:{cookie}});assert.equal(csv.status,200);const rows=(await csv.text()).split("\r\n");assert.equal(rows.length,2);assert.ok(rows[1].includes(real?"林州市县域充换电":"DEMO-2026-002"));
assert.equal((await fetch(base+"/api/admin/energy-budget",{headers:{cookie}})).status,401);
const [n]=await sql`SELECT count(*)::int AS n FROM receipt_attempts`;assert.equal(n!.n,before!.n,"visiting pages makes no model calls");
const child=spawn(process.execPath,["scripts/smoke.ts","--base",base],{stdio:"inherit",env:{...process.env,SMOKE_COOKIE:cookie}});
const code=await new Promise<number|null>((resolve,reject)=>{child.on("error",reject);child.on("exit",resolve)});
await closeDb();console.log("Private access, filtered CSV, stage aliases and zero-cost page views verified.");process.exit(code??1);
