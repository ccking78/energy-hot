import {sql,closeDb} from "@aihot/backend/db";
console.log(JSON.stringify(await sql`SELECT a.id,a.title,a.url,a.processing_state,EXISTS(SELECT 1 FROM publications p WHERE p.article_id=a.id) AS published FROM articles a WHERE a.source_id='energy-sun' AND a.url ~ '/index(_[0-9]+)?[.]jhtml$'`));await closeDb();
