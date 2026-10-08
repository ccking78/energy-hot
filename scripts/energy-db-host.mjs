import EmbeddedPostgres from "../../energy-hot-tools/node_modules/embedded-postgres/dist/index.js";
import {existsSync} from "node:fs";
const pg=new EmbeddedPostgres({databaseDir:"F:/ChatGPT/work/energy-hot-tools/pg-data",user:"postgres",password:"energy_local_test_only",port:55439,persistent:true,onLog:()=>{},onError:(e)=>console.error(String(e))});
if(!existsSync("F:/ChatGPT/work/energy-hot-tools/pg-data/PG_VERSION"))await pg.initialise();
await pg.start();
for(const db of ["energy_hot_test","energy_hot_preview"]){try{await pg.createDatabase(db)}catch(e){if(!String(e).includes("already exists"))throw e}}
console.log("Local PostgreSQL ready at 127.0.0.1:55439");
const timer=setInterval(()=>{},60000);
const stop=async()=>{clearInterval(timer);await pg.stop();process.exit(0)};
process.on("SIGINT",stop);process.on("SIGTERM",stop);
