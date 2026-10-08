import { sql } from "../db.ts";
import { sha256 } from "../lib/ids.ts";
import { upsertMaterial } from "../content/materials.ts";
import { publishArticleTx } from "../publication/publish.ts";
import { groundedSummary } from "./summary.ts";
import { parsePriceSource, type PriceSource } from "./price-parser.ts";
const VERSION="price-v1";
/** No model calls: supported structured formats are evidence-checked, revisioned and published atomically. */
export async function importPriceSource(source:PriceSource,input:string,now=new Date()) {
 const sourceId="energy-price-"+source.id;
 await sql`INSERT INTO sources(id,name,kind,participation_mode,enabled,site_fulltext,syndicate_fulltext,config)
 VALUES(${sourceId},${source.name},'external','editorial',false,false,false,${sql.json({priceFamily:source.family,url:source.url} as never)})
 ON CONFLICT(id) DO UPDATE SET name=excluded.name,config=sources.config || excluded.config`;
 try{
  const parsed=parsePriceSource(source,input);
  const result=await sql.begin(async tx=>{
   const material=await upsertMaterial({sourceId,url:source.url,title:source.title,identityKey:"price:"+source.id+(parsed.period?":"+parsed.period:""),
    bodyText:parsed.text,bodyStatus:"ok",publishedAt:parsed.publishedAt,language:"zh",via:"import",discoveredAt:now,backfill:"verified-price-source"},tx);
   const [article]=await tx`SELECT revision FROM articles WHERE id=${material.articleId} FOR UPDATE`;
   const [existing]=await tx`SELECT id FROM analyses WHERE article_id=${material.articleId} AND input_revision=${article!.revision} AND origin='rule' AND output->>'priceParser'=${VERSION}`;
   let changed=false;
   if(!existing){
    const summary=groundedSummary("prices",parsed.data,source.title);
    const [an]=await tx`INSERT INTO analyses(article_id,input_revision,origin,relevance,category,title_zh,summary_zh,selected,output)
     VALUES(${material.articleId},${article!.revision},'rule','pass','prices',${source.title},${summary},false,${tx.json({priceParser:VERSION} as never)}) RETURNING id`;
    await tx`INSERT INTO energy_analysis_data(analysis_id,article_id,input_revision,data,disposition)
     VALUES(${an!.id},${material.articleId},${article!.revision},${tx.json(parsed.data as never)},${parsed.data.disposition})`;
    await tx`INSERT INTO energy_item_data(article_id,input_revision,data) VALUES(${material.articleId},${article!.revision},${tx.json(parsed.data as never)})
     ON CONFLICT(article_id) DO UPDATE SET input_revision=excluded.input_revision,data=excluded.data,updated_at=now()`;
    await publishArticleTx(tx,material.articleId,{now,releasedAt:now});changed=true;
   }
   await tx`INSERT INTO energy_price_sources(source_id,checked_at,last_ok_at,status,error,parser_version,content_hash,article_id,date_note)
    VALUES(${sourceId},${now},${now},'ok',null,${VERSION},${sha256(input)},${material.articleId},${parsed.dateNote})
    ON CONFLICT(source_id) DO UPDATE SET checked_at=excluded.checked_at,last_ok_at=excluded.last_ok_at,status='ok',error=null,
     parser_version=excluded.parser_version,content_hash=excluded.content_hash,article_id=excluded.article_id,date_note=excluded.date_note`;
   return {id:material.articleId,changed,quotes:parsed.data.prices.length,disposition:parsed.data.disposition};
  });
  return result;
 }catch(error){await markPriceFailure(sourceId,error,now);throw error;}
}
export async function markPriceFailure(sourceId:string,error:unknown,now=new Date()){
 await sql`INSERT INTO energy_price_sources(source_id,checked_at,status,error) VALUES(${sourceId},${now},'failed',${String(error).slice(0,500)})
 ON CONFLICT(source_id) DO UPDATE SET checked_at=excluded.checked_at,status='failed',error=excluded.error`;
}
