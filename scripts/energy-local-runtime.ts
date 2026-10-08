import {backupLocal,restoreBackup,readEnvironment,runtimeState,controllerIsAlive,requestStop,runRuntime} from "./lib/energy-local.ts";
const action=process.argv[2]??"status";
if(action==="run")await runRuntime(process.argv.includes("--external"),process.argv.includes("--without-updates"));
else if(action==="status"){
 const state=await runtimeState();
 const active=state&&["running","starting","stopping"].includes(state.phase);
 console.log(JSON.stringify(active&&!await controllerIsAlive(state.pid)?{...state,phase:"offline",url:null,error:"Local controller is no longer running. Start the external launcher to recover."}:state,null,2));
}
else if(action==="stop"){await requestStop();console.log("Stop requested; in-flight update work will finish before database shutdown.");}
else if(action==="backup")console.log(JSON.stringify(await backupLocal(await readEnvironment(".env.preview"),process.argv.includes("--force"))));
else if(action==="restore-test"){
 const [directory,name]=process.argv.slice(3);if(!directory||!name)throw new Error("Supply a managed backup directory and a new *_test database name");
 await restoreBackup(directory,name,await readEnvironment(".env.preview"));console.log("Backup restored into isolated test database.");
}else throw new Error("Actions: run / status / stop / backup / restore-test");
