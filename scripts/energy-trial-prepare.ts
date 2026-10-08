import {randomBytes} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import path from "node:path";
import {sql,closeDb} from "@aihot/backend/db";
import {saveMember,setMemberEnabled} from "@aihot/backend/energy/auth";
const root=path.resolve(import.meta.dirname,".."),dir=path.join(root,".data/local-runtime");
await mkdir(dir,{recursive:true});
const file=path.join(dir,"accounts.json");
type Accounts={members:{username:string;name:string;password:string}[];adminPassword:string};
let accounts:Accounts;
try {accounts=JSON.parse(await readFile(file,"utf8")) as Accounts;} catch(e) {
 if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;
 accounts={members:[{username:"trial_owner",name:"测试负责人",password:randomBytes(18).toString("base64url")},{username:"trial_manager",name:"管理层试用",password:randomBytes(18).toString("base64url")}],adminPassword:randomBytes(24).toString("base64url")};
 await writeFile(file,JSON.stringify(accounts,null,2),{flag:"wx",mode:0o600});
}
for(const m of accounts.members) {
 const [existing]=await sql`SELECT id FROM energy_members WHERE username=${m.username}`;
 if(!existing)await saveMember(m.username,m.name,m.password);
}
await setMemberEnabled("demo",false);
await sql`DELETE FROM energy_sessions WHERE expires_at<=now()`;
await sql`DELETE FROM admin_sessions WHERE expires_at<=now() OR user_id IN(SELECT id FROM admin_users WHERE email='admin@local')`;
const output=path.resolve(root,"../../outputs/EnergyHot_第四批_试用账户_仅本地保管.md");
await mkdir(path.dirname(output),{recursive:true});
await writeFile(output,"# Energy Hot试用账户\n\n仅在本地保管，请分别交给对应使用者，不要发送到公开群或提交到代码仓库。两个账户均为员工阅读权限，不能进入管理后台。\n\n"+accounts.members.map(m=>"## "+m.name+"\n\n账号："+m.username+"\n\n密码："+m.password+"\n").join("\n")+"\n## 项目管理员\n\n入口：/admin/login\n\n管理员密码："+accounts.adminPassword+"\n\n员工账号的停用和重置由本地账户管理脚本执行；退出登录会撤销当前会话。\n",{mode:0o600});
console.log("Trial accounts prepared; demo access disabled; credentials saved locally.");
await closeDb();
