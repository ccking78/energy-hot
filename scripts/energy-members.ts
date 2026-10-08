// Password is read locally and never printed.
import {closeDb} from "@aihot/backend/db";
import {saveMember,setMemberEnabled} from "@aihot/backend/energy/auth";
const [username,displayName=username]=process.argv.slice(2),password=process.env.ENERGY_MEMBER_PASSWORD;
if(!username)throw new Error("Provide an employee account name");
try {
 if(process.argv.includes("--disable"))await setMemberEnabled(username,false);
 else {
  if(!password)throw new Error("Set ENERGY_MEMBER_PASSWORD locally to create or reset an account");
  await saveMember(username,displayName!,password);
 }
 console.log("Employee account updated: "+username);
}finally{await closeDb();}
