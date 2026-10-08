import { PRICE_FACT_KEYS, type EnergyData, type EnergyDisposition, type EnergyPrice, type PriceFacts } from "@aihot/contracts/energy";

const compact = (value:string) => value.normalize("NFKC").replace(/\s+/g,"").toLowerCase();
const comparisonFields = ["subject","unit","currency","region","asOf","specification","serviceScope","taxBasis","kind","lot"] as const;

/** Quote certainty and comparability are separate; a missing tax condition is a reference, not a fabricated price. */
export function priceDisposition(facts:PriceFacts, ordinal:number, issues:string[]=[]):EnergyPrice {
 const missing = PRICE_FACT_KEYS.filter(key => !facts[key]);
 const knownObject = facts.subject ?? facts.specification;
 const core = !!knownObject && !!facts.amount && /^-?\d+(\.\d+)?$/.test(facts.amount.value.replace(/[,，]/g,"")) && !!facts.unit && !!facts.kind;
 const amount = facts.amount ? Number(facts.amount.value.replace(/[,，]/g,"")) : NaN;
 const complete = ["amount","unit","currency","region","asOf","specification","serviceScope","taxBasis","kind"].every(key => !!facts[key as keyof PriceFacts]);
 const comparable = core && !issues.length && complete && Number.isFinite(amount);
 const disposition:EnergyDisposition = !core || issues.length ? "candidate" : comparable ? "ready" : "reference";
 return {...facts,ordinal,missing,issues,disposition,comparable,
  comparisonKey:comparable ? JSON.stringify(comparisonFields.map(key => facts[key] ? compact(facts[key]!.value) : null)) : null};
}

/** Also adapts pre-v2 single-price snapshots, keeping the public result consistent with the stored publication version. */
export function finalizeEnergy(data:EnergyData):EnergyData {
 const input = data.prices?.length ? data.prices : data.price ? [data.price] : [];
 const prices = input.map((price,index) => {
  const facts = Object.fromEntries(PRICE_FACT_KEYS.map(key => [key,price[key]??null])) as PriceFacts;
  facts.subject ??= facts.specification ?? data.projectName ?? data.scope ?? null;
  return priceDisposition(facts,index,price.issues??[]);
 });
 const reviewStatus = data.reviewStatus ?? "not-needed";
 const reviewRequested = data.reviewRequested === true;
 const uncertain = reviewRequested || reviewStatus === "pending" || reviewStatus === "unavailable" || prices.some(p => p.disposition === "candidate");
 const disposition:EnergyDisposition = uncertain ? "candidate" : prices.some(p => p.disposition === "reference") ? "reference" : "ready";
 return {...data,prices,price:prices[0]??null,issues:data.issues??[],missing:data.missing??[],attachments:data.attachments??[],
  reviewRequested,reviewStatus,disposition,
  comparable:prices.length>0&&prices.every(p=>p.comparable),
  comparisonKey:prices.length===1 ? prices[0]!.comparisonKey : null};
}
