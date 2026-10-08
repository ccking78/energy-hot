import assert from "node:assert/strict";
import path from "node:path";
import {spawn} from "node:child_process";
import {sql,closeDb} from "@aihot/backend/db";
const base=process.argv[2]??"http://localhost:3000";
let checks=0;
const request=(p:string,init:RequestInit={})=>fetch(new URL(p,base),{...init,redirect:"manual",signal:AbortSignal.timeout(20000)});
const checked=(condition:unknown,message:string)=>{assert.ok(condition,message);checks++;};
const receipts=async()=>Number((await sql`SELECT count(*)::int AS n FROM receipt_attempts WHERE origin='live'`)[0]!.n);
const initial=await receipts();
try {
 for(const p of ["/","/prices","/updates","/all","/daily"]){
  const r=await request(p);const html=await r.text();
  checked(r.status===200,"Anonymous page "+p);
  checked(!html.includes('action="/api/employee/logout"'),"No employee logout "+p);
  checked(!r.headers.get("set-cookie")?.includes("energy_member="),"No employee session "+p);
 }
 for(const p of ["/api/energy/items","/api/energy/prices","/api/energy/projects.csv","/feed.xml","/llms.txt","/api/site/meta"]){
  const r=await request(p);checked(r.status===200,"Anonymous outlet "+p);
 }
 for(const p of ["/terms","/privacy"]){
  const r=await request(p);const html=await r.text();checked(r.status===200&&html.includes("试用版1.1"),"Current notice "+p);
 }
 const old=await request("/employee/login?return=//evil.example");checked(old.status===302&&old.headers.get("location")==="/","Old login link opens home");
 const admin=await request("/admin/sources");checked(admin.status===302&&admin.headers.get("location")?.startsWith("/admin/login"),"Admin page requires login");
 for(const p of ["/api/admin/me","/api/admin/settings"]){
  const r=await request(p);checked(r.status===401,"Admin API requires login "+p);
 }
 const write=await request("/api/admin/sources",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
 checked(write.status===401,"Anonymous admin write blocked");
 const ingest=await request("/api/ingest/items",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
 checked(ingest.status===401,"Anonymous ingest blocked");
 await new Promise<void>((resolve,reject)=>{
  const env={...process.env};delete env.SMOKE_COOKIE;
  const child=spawn(process.execPath,["scripts/smoke.ts","--base",base],{cwd:path.resolve(import.meta.dirname,".."),env,stdio:"inherit",windowsHide:true});
  child.on("error",reject);child.on("exit",code=>code===0?resolve():reject(new Error("Anonymous site smoke failed")));
 });
 checked(await receipts()===initial,"Anonymous browsing creates no paid calls");
 console.log(JSON.stringify({base,checks,anonymous:true,paidCallsAdded:0}));
}finally{await closeDb();}
