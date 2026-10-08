import {readFile,writeFile} from "node:fs/promises";import {fetchWebList} from "@aihot/backend/sources/web-list";import {fetchJsonList} from "@aihot/backend/sources/json-list";import {assertSupportedConfig} from "@aihot/backend/sources/config-keys";import {closeDb} from "@aihot/backend/db";import type {SourceRow} from "@aihot/backend/sources/types";
const {sources}=JSON.parse(await readFile("industry/sources.json","utf8"));const results:unknown[]=[];
let index=0;await Promise.all(Array.from({length:3},async()=>{while(index<sources.length){const s={enabled:true,cursor:null,fail_count:0,participation_mode:"editorial",...sources[index++]} as SourceRow;
try{assertSupportedConfig(s.kind,s.config);const all=s.config.listingPages;const cfg=all?{...s.config,listingPages:all.slice(0,s.id==="energy-anyang"?1:2)}:s.config;
const rows=await (s.kind==="json_list"?fetchJsonList({...s,config:cfg}):fetchWebList({...s,config:cfg}));const item={id:s.id,count:rows.length,sample:rows.slice(0,4),titles:rows.map(r=>r.title)};results.push(item);console.log(JSON.stringify(item));}
catch(e){const item={id:s.id,error:String(e)};results.push(item);console.log(JSON.stringify(item));}}}));
await writeFile("F:/ChatGPT/downloads/energy-hot-sources-batch3/catalog-check.json",JSON.stringify(results,null,2));await closeDb();
