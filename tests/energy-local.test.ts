import {tag} from "./setup.ts";
import assert from "node:assert/strict";
import {test,after} from "node:test";
import {memberOriginAllowed,memberCookieSecure} from "@aihot/backend/energy/access";
import {saveMember,setMemberEnabled,memberLogin,memberPrincipal} from "@aihot/backend/energy/auth";
import {closeDb} from "@aihot/backend/db";
import {stopBoss} from "@aihot/backend/jobs/queue";
import {managedChild,restoreDatabaseName,scrubLog,dayKey} from "../scripts/lib/energy-local.ts";
const T=tag();
after(async()=>{await stopBoss();await closeDb()});
test("temporary public origin accepts local desktop login without admitting other websites",()=>{
 const site="https://test-energy.trycloudflare.com",local="http://localhost:3000";
 assert.equal(memberOriginAllowed(site,site,local),true);
 assert.equal(memberOriginAllowed(local,site,local),true);
 assert.equal(memberOriginAllowed("https://evil.example",site,local),false);
 assert.equal(memberOriginAllowed("null",site,local),false);
 assert.equal(memberOriginAllowed("https://evil.example",site,"https://evil.example"),false);
 assert.equal(memberCookieSecure(site,site,local),true);
 assert.equal(memberCookieSecure(local,site,local),false);
 assert.equal(memberCookieSecure(undefined,site,local),true);
});
test("password reset and account disable revoke all prior employee sessions",async()=>{
 const user="local-"+T,p1="Initial-test-password-2026",p2="Updated-test-password-2026";
 await saveMember(user,"Test employee",p1);const token=await memberLogin(user,p1);assert.ok(token);
 assert.ok(await memberPrincipal("energy_member="+token));
 await saveMember(user,"Test employee",p2);
 assert.equal(await memberPrincipal("energy_member="+token),null);assert.equal(await memberLogin(user,p1),null);
 const next=await memberLogin(user,p2);assert.ok(next);
 await setMemberEnabled(user,false);
 assert.equal(await memberPrincipal("energy_member="+next),null);assert.equal(await memberLogin(user,p2),null);
 await setMemberEnabled(user,true);assert.equal(await memberPrincipal("energy_member="+next),null);
});
test("restore and retained-file operations reject production targets and paths outside their directory",()=>{
 assert.throws(()=>restoreDatabaseName("energy_hot_preview"));
 assert.throws(()=>restoreDatabaseName("energy_hot_test;DROP DATABASE x"));
 assert.equal(restoreDatabaseName("energy_hot_restore_test"),"energy_hot_restore_test");
 assert.throws(()=>managedChild("F:/managed","../outside"));
 assert.throws(()=>managedChild("F:/managed","."));
});
test("logs redact provider secrets and database credentials and use the Beijing day",()=>{
 const env={MODEL_API_KEY:"private-key-value",ADMIN_PASSWORD:"private-password-value"};
 const line=scrubLog("private-key-value private-password-value postgres://u:secret@127.0.0.1/db",env);
 assert.ok(!line.includes("private-"));assert.ok(!line.includes("u:secret"));
 assert.equal(dayKey(new Date("2026-10-01T17:00:00Z")),"2026-10-02");
});
