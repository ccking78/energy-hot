import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PRICE_SOURCES} from "@aihot/industry/price-sources";
import {parsePriceSource} from "@aihot/backend/energy/price-parser";
import {importPriceSource} from "@aihot/backend/energy/price-import";
import {loadPrices,priceCsv} from "@aihot/backend/publication/prices";
import {sql,closeDb} from "@aihot/backend/db";
const amounts:Record<string,string[]>={
 "infolink-pv":["0.723"],"infolink-ess":["0.363","0.49","0.58"],"henan-market":["0.108","0.059"],
 "henan-epc":["2.9","1200","72000","3450","401930"],
 "henan-supervision":["1710443","1702000","1701830","1688888","1705275","1695000","1712165","1696663","1695000","1700000"],
 "anyang-charging":["0.4"],"ruyang-inverters":["660","18500","22800"],"fangcheng-ops":["10623308.75","4427985.45"]
};
const dir="F:/ChatGPT/downloads/energy-hot-prices-20261002";
const [before]=await sql`SELECT count(*)::int AS attempts FROM receipt_attempts`;
const [analyses]=await sql`SELECT count(*)::int AS n FROM analyses WHERE article_id IN(SELECT id FROM articles WHERE source_id LIKE 'energy-price-%')`;
for(const source of PRICE_SOURCES){
 const input=await readFile(dir+"/"+source.id+(source.format==="pdf"?".txt":".html"),"utf8");
 const parsed=parsePriceSource(source,input);
 assert.deepEqual(parsed.data.prices.map(p=>p.amount!.value),amounts[source.id]);
 assert.equal(parsed.data.issues.length,source.id==="ruyang-inverters"?1:0);
 const imported=await importPriceSource(source,input);assert.equal(imported.changed,false);
 console.log(source.id+": "+imported.quotes+" verified source amounts; repeat import unchanged");
}
const formal=await loadPrices(new URLSearchParams(),{exportAll:true});assert.equal(formal.total,24);
assert.deepEqual(formal.coverage.map(c=>[c.family,c.count]),[["electricity",2],["charging",1],["pv",1],["storage",3],["engineering",17]]);
assert.ok(formal.rows.every(r=>r.quote.disposition==="reference"&&!r.quote.comparable));
const uncertain=await loadPrices(new URLSearchParams({view:"candidates"}),{exportAll:true});assert.equal(uncertain.total,3);
assert.ok(uncertain.rows.every(r=>r.quote.disposition==="candidate"));
assert.equal(priceCsv(uncertain.rows).split("\r\n").length,1);
assert.equal(priceCsv(formal.rows).split("\r\n").length,25);
const monitor=await loadPrices(new URLSearchParams({q:"监理"}));assert.equal(monitor.total,10);
const pair=new URLSearchParams({family:"engineering"});pair.append("compare",monitor.rows[0]!.id);pair.append("compare",monitor.rows[1]!.id);
const comparison=(await loadPrices(pair)).comparison!;assert.equal(comparison.allowed,false);assert.equal(comparison.difference,null);assert.ok(comparison.reasons.includes("缺少税费口径"));
const [after]=await sql`SELECT count(*)::int AS attempts FROM receipt_attempts`;
const [end]=await sql`SELECT count(*)::int AS n FROM analyses WHERE article_id IN(SELECT id FROM articles WHERE source_id LIKE 'energy-price-%')`;
assert.equal(after!.attempts,before!.attempts);assert.equal(end!.n,analyses!.n);
console.log(JSON.stringify({formal:formal.total,candidates:uncertain.total,duplicateAnalyses:0,paidRequestsAdded:0}));
await closeDb();
