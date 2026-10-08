import {energyUpdateTick} from "@aihot/backend/energy/updates";import {closeDb} from "@aihot/backend/db";import {stopBoss} from "@aihot/backend/jobs/queue";
import {existsSync} from "node:fs";
const requestedStop=()=>!!process.env.ENERGY_LOCAL_STOP_FILE&&existsSync(process.env.ENERGY_LOCAL_STOP_FILE);
let stopping=false;process.on("SIGINT",()=>{stopping=true});process.on("SIGTERM",()=>{stopping=true});
try{
 do{console.log(JSON.stringify(await energyUpdateTick({maxTasks:process.argv.includes("--once")?60:3})));
 if(process.argv.includes("--once")||stopping||requestedStop())break;
 await new Promise<void>(resolve=>{const done=()=>{clearTimeout(timer);process.off("SIGINT",done);process.off("SIGTERM",done);resolve()};const timer=setTimeout(done,60000);process.once("SIGINT",done);process.once("SIGTERM",done);});
 }while(!stopping&&!requestedStop());
}finally{await stopBoss();await closeDb();}
