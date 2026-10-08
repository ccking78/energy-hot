import {readFileSync} from "node:fs";import {sql,closeDb} from "@aihot/backend/db";import {assertSupportedConfig} from "@aihot/backend/sources/config-keys";
const {sources}=JSON.parse(readFileSync("industry/sources.json","utf8"));
for(const s of sources){assertSupportedConfig(s.kind,s.config);await sql`INSERT INTO sources(id,name,kind,tier,interval_minutes,first_party,site_fulltext,syndicate_fulltext,enabled,participation_mode,config,tags)
 VALUES(${s.id},${s.name},${s.kind},${s.tier},480,${s.first_party},false,false,true,'editorial',${sql.json(s.config)},${s.tags??[]})
 ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,tier=excluded.tier,first_party=excluded.first_party,config=excluded.config,interval_minutes=480,site_fulltext=false,syndicate_fulltext=false,updated_at=now()`;}
console.log(JSON.stringify({configured:sources.length}));await closeDb();
