import assert from "node:assert/strict";
import path from "node:path";
import {readFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import {sql,closeDb} from "@aihot/backend/db";
const base=process.argv[2]??"http://localhost:3000";
const accounts=JSON.parse(await readFile(path.resolve(import.meta.dirname,"../.data/local-runtime/accounts.json"),"utf8")) as {members:{username:string;password:string}[]};
let checks=0;
const request=(p:string,init:RequestInit={})=>fetch(new URL(p,base),{...init,redirect:"manual",signal:AbortSignal.timeout(20000)});
const checked=(condition:unknown,message:string)=>{assert.ok(condition,message);checks++;};
const receipts=async()=>Number((await sql`SELECT count(*)::int AS n FROM receipt_attempts WHERE origin='live'`)[0]!.n);
const initial=await receipts();
let cookie="";
try {
 for(const p of ["/","/prices","/updates","/all","/daily"]){
  const r=await request(p);checked(r.status===302&&r.headers.get("location")?.startsWith("/employee/login"),"Anonymous page "+p);
 }
 for(const p of ["/api/energy/items","/api/energy/prices","/api/energy/projects.csv","/feed.xml","/llms.txt","/api/site/meta"]){
  const r=await request(p);checked(r.status===401,"Anonymous outlet "+p);checked(/private|no-store/.test(r.headers.get("cache-control")??""),"Private cache "+p);
 }
 for(const p of ["/terms","/privacy"]){
  const r=await request(p);const text=await r.text();checked(r.status===200&&text.includes("试用版1.1")&&!text.includes("模板"),"Anonymous notice "+p);
 }
 const loginPage=await request("/employee/login");checked((await loginPage.text()).includes('href="/privacy"'),"Login notice link");
 const attempt=async(username:string,password:string,origin:string)=>request("/api/employee/password",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",origin},body:new URLSearchParams({username,password,return:"/"})});
 const blocked=await attempt(accounts.members[0]!.username,accounts.members[0]!.password,"https://evil.example");checked(blocked.status===403,"Cross-site login blocked");
 const demo=await attempt("demo","disabled-demo-password",base);checked(!demo.headers.get("set-cookie")&&(demo.headers.get("location")??"").includes("wrong"),"Demo login disabled");
 for(const account of accounts.members){
  const r=await attempt(account.username,account.password,base);const setCookie=r.headers.get("set-cookie")??"";cookie=setCookie.split(";")[0]!;
  checked(r.status===303&&cookie.startsWith("energy_member="),"Trial member login");
  checked(setCookie.includes("HttpOnly")&&setCookie.includes("SameSite=Lax"),"Cookie protections");
  if(base.startsWith("https:"))checked(setCookie.includes("Secure"),"HTTPS cookie");
  const headers={cookie};
  const home=await request("/",{headers});checked(home.status===200&&(await home.text()).includes("工作资讯"),"Authenticated home");
  checked(/private.*no-store/.test(home.headers.get("cache-control")??""),"Authenticated no cache");
  const admin=await request("/api/admin/me",{headers});checked(admin.status===401,"Employee cannot enter admin");
  const price=await request("/api/energy/prices",{headers});checked(price.status===200,"Real price reference");
  const csv=await request("/api/energy/projects.csv?region=all",{headers});checked(csv.status===200&&(await csv.text()).includes("项目"),"Project CSV");
  const evilLogout=await request("/api/employee/logout",{method:"POST",headers:{...headers,origin:"https://evil.example"}});checked(evilLogout.status===403,"Cross-site logout blocked");
  const logout=await request("/api/employee/logout",{method:"POST",headers:{...headers,origin:base}});checked(logout.status===303,"Logout completes");
  const old=await request("/api/employee/session",{headers});checked(old.status===401,"Logout revokes server session");
 }
 const account=accounts.members[0]!;const again=await attempt(account.username,account.password,base);cookie=(again.headers.get("set-cookie")??"").split(";")[0]!;
 checked(await receipts()===initial,"Page reads create no paid calls");
 console.log(JSON.stringify({base,checks,authenticatedAccounts:2,paidCallsAdded:0}));
 await new Promise<void>((resolve,reject)=>{
  const child=spawn(process.execPath,["scripts/smoke.ts","--base",base],{cwd:path.resolve(import.meta.dirname,".."),env:{...process.env,SMOKE_COOKIE:cookie},stdio:"inherit",windowsHide:true});
  child.on("error",reject);child.on("exit",code=>code===0?resolve():reject(new Error("Site smoke failed")));
 });
 await request("/api/employee/logout",{method:"POST",headers:{cookie,origin:base}});
}finally{await closeDb();}
