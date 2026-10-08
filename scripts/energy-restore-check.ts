import assert from "node:assert/strict";
import postgres from "postgres";
const name=process.argv[2];if(!name||!/^energy_hot_[a-z0-9_]+_test$/.test(name))throw new Error("New restore-test database required");
const u=new URL(process.env.DATABASE_URL!);u.pathname="/"+name;
const restored=postgres(u.href,{max:1}),original=postgres(process.env.DATABASE_URL!,{max:1});
const tables=["articles","energy_item_data","energy_members","receipt_attempts","sources"];
try{
 const counts:Record<string,number>={};
 for(const table of tables){
  const [actual]=await restored.unsafe("SELECT count(*)::int AS n FROM "+table);
  const [expected]=await original.unsafe("SELECT count(*)::int AS n FROM "+table);
  assert.equal(actual!.n,expected!.n,"Restored count for "+table);counts[table]=Number(actual!.n);
 }
 console.log(JSON.stringify({restoredDatabase:name,verifiedCounts:counts}));
}finally{await restored.end();await original.end();}
