import type { FastifyInstance } from "fastify";
import {loadUpdates} from "@aihot/backend/publication/updates";
import {loadPrices,priceCsv} from "@aihot/backend/publication/prices";
import { loadEnergy, energyCsv } from "@aihot/backend/publication/energy";
export function registerEnergy(app:FastifyInstance) {
 app.get("/api/energy/updates",async(_req,reply)=>reply.header("Cache-Control","private, no-store").send(await loadUpdates()));
 app.get("/api/energy/prices",async(req,reply)=>reply.header("Cache-Control","private, no-store").send(await loadPrices(new URL(req.url,"http://energy.local").searchParams)));
 app.get("/api/energy/prices.csv",async(req,reply)=>{
  const params=new URL(req.url,"http://energy.local").searchParams;params.set("view","items");params.delete("compare");
  const data=await loadPrices(params,{exportAll:true});
  if(data.truncated||data.total>5000)return reply.code(422).send({error:"导出最多5000条，请缩小范围。"});
  return reply.type("text/csv; charset=utf-8").header("Content-Disposition","attachment; filename=energy-hot-prices.csv").header("Cache-Control","private, no-store").send(priceCsv(data.rows));
 });
 app.get("/api/energy/items",async(req,reply)=>reply.header("Cache-Control","private, no-store").send(await loadEnergy(new URL(req.url,"http://energy.local").searchParams)));
 app.get("/api/energy/projects.csv",async(req,reply)=>{
  const params=new URL(req.url,"http://energy.local").searchParams;params.set("category","tenders");params.set("view","items");
  const data=await loadEnergy(params,{exportAll:true});
  if(data.total>5000)return reply.code(422).send({error:"请缩小筛选范围，每次最多导出5000个项目。"});
  return reply.type("text/csv; charset=utf-8").header("Content-Disposition","attachment; filename=energy-hot-projects.csv").header("Cache-Control","private, no-store").send(energyCsv(data.items));
 });
}
