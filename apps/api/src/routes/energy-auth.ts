import type { FastifyInstance } from "fastify";
import { memberLogin, memberLogout, memberPrincipal, MEMBER_COOKIE, safeMemberReturn } from "@aihot/backend/energy/auth";
import { cookie } from "@aihot/backend/admin/auth";
import { config } from "@aihot/backend/config";
import {memberOriginAllowed,memberCookieSecure} from "@aihot/backend/energy/access";
const attempts = new Map<string,number[]>();
function limited(ip: string): boolean {
 const now=Date.now(); let blocked=false;
 for (const [key,limit] of [[ip,10],["all",50]] as const) {
  const list=(attempts.get(key)??[]).filter(x=>now-x<900000); list.push(now); attempts.set(key,list); blocked ||= list.length>limit;
 }
 if (attempts.size>5000) attempts.clear();
 return blocked;
}
export function registerEnergyAuth(app: FastifyInstance) {
 app.addHook("onRequest",async (req,reply)=>{
  if (process.env.ENERGY_PRIVATE !== "true") return;
  reply.header("Cache-Control","private, no-store").header("X-Accel-Expires","0");
  const pathname=new URL(req.url,"http://api.local").pathname;
  if (["/favicon.ico","/icon.png","/icon-192.png","/apple-icon.png","/manifest.webmanifest"].includes(pathname)) return;
  if (/^\/api\/(auth(?:\/|$)|employee(?:\/|$)|admin(?:\/|$)|health$|ingest(?:\/|$))/.test(pathname)) return;
  if (!await memberPrincipal(req.headers.cookie)) return reply.code(401).send({code:"unauthorized",detail:"请先登录员工账号"});
 });
 app.addHook("onSend",async (_req,reply,payload)=>{
  if (process.env.ENERGY_PRIVATE === "true") reply.header("Cache-Control","private, no-store").header("X-Accel-Expires","0");
  return payload;
 });
 app.get("/api/employee/session",async (req,reply)=>{
  const user=await memberPrincipal(req.headers.cookie);
  return reply.header("Cache-Control","no-store").code(user?200:401).send(user??{code:"unauthorized"});
 });
 app.post("/api/employee/password",async (req,reply)=>{
  const b=(req.body??{}) as Record<string,string>; const target=safeMemberReturn(String(b.return??"/"));
  const fail=(reason:string)=>reply.redirect("/employee/login?"+new URLSearchParams({error:reason,return:target}),303);
  if (!memberOriginAllowed(req.headers.origin,config.siteUrl,process.env.ENERGY_LOCAL_ORIGIN)) return reply.code(403).send({code:"forbidden"});
  if (limited(req.ip)) return fail("too-many");
  const token=await memberLogin(String(b.username??"").slice(0,80),String(b.password??""));
  if (!token) return fail("wrong");
  reply.header("Set-Cookie",cookie(MEMBER_COOKIE,token,7*86400,memberCookieSecure(req.headers.origin,config.siteUrl,process.env.ENERGY_LOCAL_ORIGIN))).header("Cache-Control","no-store");
  return reply.redirect(target,303);
 });
 app.post("/api/employee/logout",async (req,reply)=>{
  if (!memberOriginAllowed(req.headers.origin,config.siteUrl,process.env.ENERGY_LOCAL_ORIGIN)) return reply.code(403).send({code:"forbidden"});
  await memberLogout(req.headers.cookie);
  return reply.header("Set-Cookie",cookie(MEMBER_COOKIE,"",0,memberCookieSecure(req.headers.origin,config.siteUrl,process.env.ENERGY_LOCAL_ORIGIN))).redirect("/employee/login",303);
 });
}
