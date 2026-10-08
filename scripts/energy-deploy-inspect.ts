import {sql,closeDb} from "@aihot/backend/db";
try {console.log(JSON.stringify({pendingReceipts:await sql`SELECT count(*)::int AS n FROM receipt_attempts WHERE status='pending'`,runningTasks:await sql`SELECT count(*)::int AS n FROM energy_update_tasks WHERE status='running'`,accounts:await sql`SELECT username,enabled FROM energy_members`}));}finally{await closeDb();}
