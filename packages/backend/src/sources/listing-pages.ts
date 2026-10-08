import type {SourceRow} from "./types.ts";
import {FetchError} from "./types.ts";
/** The same parser reads each explicit public page. A failed page prevents advancing the cursor. */
export async function listingPages(source:SourceRow,read:(source:SourceRow)=>Promise<import("./types.ts").Candidate[]>){
 const pages=source.config.listingPages;
 if(pages===undefined)return read(source);
 if(!Array.isArray(pages)||!pages.length||pages.length>30)throw new FetchError("listingPages must contain 1–30 public pages");
 const result=[];
 for(const page of pages){
  if(!page||typeof page.url!=="string"||Object.keys(page).some(k=>!["url","bodyJson"].includes(k)))throw new FetchError("invalid listing page");
  const config:SourceRow["config"]={...source.config,url:page.url,listingPages:undefined};
  if(page.bodyJson!==undefined)config.bodyJson=page.bodyJson;
  result.push(...await read({...source,config}));
 }
 return result;
}
