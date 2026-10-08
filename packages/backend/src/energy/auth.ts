import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { sql } from "../db.ts";
import { sha256 } from "../lib/ids.ts";
import { parseCookies, sessionPrincipal } from "../lib/session.ts";
export const MEMBER_COOKIE = "energy_member";
export function hashPassword(password: string): string {
 if (password.length < 12) throw new Error("员工密码至少12位");
 const salt = randomBytes(16).toString("hex");
 return salt + ":" + scryptSync(password,salt,64).toString("hex");
}
export function checkPassword(password: string, hash: string): boolean {
 const [salt,stored] = hash.split(":");
 if (!salt || !stored || password.length > 256) return false;
 const given = scryptSync(password,salt,64);
 const expected = Buffer.from(stored,"hex");
 return expected.length === given.length && timingSafeEqual(expected,given);
}
export function safeMemberReturn(raw: string): string {
 try {
  const target = new URL(raw,"http://energy.local");
  if (target.origin !== "http://energy.local" || !raw.startsWith("/") || raw.includes("\\") || raw.startsWith("//") || /^\/(api|employee\/login)(\/|\?|$)/.test(target.pathname)) return "/";
  return target.pathname + target.search;
 } catch { return "/"; }
}
export async function saveMember(username:string,displayName:string,password:string) {
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(username)||password.length>256)throw new Error("Invalid employee credentials");
 const hash=hashPassword(password);
 await sql.begin(async tx=>{
  const [row]=await tx<{id:number}[]>`INSERT INTO energy_members(username,display_name,password_hash)VALUES(${username},${displayName},${hash}) ON CONFLICT(username)DO UPDATE SET password_hash=EXCLUDED.password_hash,display_name=EXCLUDED.display_name,enabled=true RETURNING id`;
  await tx`DELETE FROM energy_sessions WHERE member_id=${row!.id}`;
 });
}
export async function setMemberEnabled(username:string,enabled:boolean) {
 await sql.begin(async tx=>{
  const [row]=await tx<{id:number}[]>`UPDATE energy_members SET enabled=${enabled} WHERE username=${username} RETURNING id`;
  if(row&&!enabled)await tx`DELETE FROM energy_sessions WHERE member_id=${row.id}`;
 });
}
export async function memberLogin(username: string, password: string) {
 const [row] = await sql<{ id: number; password_hash: string }[]>`SELECT id,password_hash FROM energy_members WHERE username = ${username} AND enabled`;
 const fake = "00000000000000000000000000000000:" + "00".repeat(64);
 if (!checkPassword(password,row?.password_hash ?? fake) || !row) return null;
 const token = randomBytes(32).toString("base64url");
 await sql`INSERT INTO energy_sessions (token_hash,member_id,expires_at) VALUES (${sha256(token)},${row.id},${new Date(Date.now()+7*86400000)})`;
 return token;
}
export async function memberPrincipal(header: string | undefined): Promise<{ name: string; admin: boolean } | null> {
 const token = parseCookies(header)[MEMBER_COOKIE];
 if (token) {
  const [row] = await sql<{ display_name: string }[]>`SELECT m.display_name FROM energy_sessions s JOIN energy_members m ON m.id=s.member_id WHERE s.token_hash=${sha256(token)} AND s.expires_at>now() AND m.enabled`;
  if (row) return { name: row.display_name, admin: false };
 }
 const admin = await sessionPrincipal(header);
 return admin ? { name:admin.name, admin:true } : null;
}
export async function memberLogout(header: string | undefined) {
 const token = parseCookies(header)[MEMBER_COOKIE];
 if (token) await sql`DELETE FROM energy_sessions WHERE token_hash=${sha256(token)}`;
}
