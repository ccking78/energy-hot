import {sql} from "../db.ts";
import {modelBudgetLimit} from "../providers/energy-cost.ts";
export async function energyBudget() {
 const [r]=await sql`SELECT coalesce(sum(energy_reserved_cny),0) AS used, coalesce(sum(energy_reserved_cny) FILTER(WHERE status IN('pending','unknown')),0) AS uncertain,count(*)::int AS calls FROM receipt_attempts WHERE origin='live' AND energy_reserved_cny IS NOT NULL AND started_at>=(date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai')`;
 const limit=modelBudgetLimit();const used=Number(r!.used);
 return {limit,used,uncertain:Number(r!.uncertain),calls:r!.calls as number,remaining:limit===null?null:Math.max(0,limit-used),month:new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit"}).format(new Date()),modelsEnabled:process.env.MODEL_CALLS_ENABLED!=="false"};
}
