import {config} from "../config.ts";import{sql}from"../db.ts";import{sha256}from"./ids.ts";
export const SESSION_COOKIE="aihot_admin";
export interface AdminPrincipal{userId:number|null;name:string;csrf:string;dev:boolean}
export function parseCookies(header:string|undefined):Record<string,string>{
 const out:Record<string,string>={};for(const part of(header??"").split(";")){const i=part.indexOf("=");if(i>0){try{out[part.slice(0,i).trim()]=decodeURIComponent(part.slice(i+1).trim())}catch{/* malformed cookies are ignored */}}}return out;
}
export async function sessionPrincipal(cookieHeader:string|undefined):Promise<AdminPrincipal|null>{
 const token=parseCookies(cookieHeader)[SESSION_COOKIE];
 if(token){const[row]=await sql<{user_id:number;csrf_token:string;name:string|null;email:string|null}[]>`SELECT s.user_id,s.csrf_token,u.display_name AS name,u.email FROM admin_sessions s JOIN admin_users u ON u.id=s.user_id WHERE s.id_hash=${sha256(token)} AND s.expires_at>now()`;
 if(row)return{userId:row.user_id,name:row.name??row.email??"admin:"+row.user_id,csrf:row.csrf_token,dev:false};}
 if(config.devAdmin&&config.environmentName!=="production")return{userId:null,name:config.devAdmin.displayName,csrf:"dev",dev:true};
 return null;
}
