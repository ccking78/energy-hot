import {sql,closeDb} from "@aihot/backend/db";
console.log(JSON.stringify(await sql`SELECT a.id,a.title,a.source_id,a.published_at,a.processing_state FROM articles a WHERE a.title ~ '重卡|光储充换' ORDER BY a.published_at DESC LIMIT 15`));
console.log(JSON.stringify(await sql`SELECT a.id,a.title,a.url,an.id AS analysis_id,e.data->'issues' AS issues FROM articles a JOIN analyses an ON an.article_id=a.id JOIN energy_analysis_data e ON e.analysis_id=an.id WHERE e.disposition='candidate' AND a.source_id='energy-anyang' ORDER BY an.id DESC LIMIT 8`));
await closeDb();
