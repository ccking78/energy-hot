import {sql,closeDb} from "@aihot/backend/db";
try {await sql`DELETE FROM energy_sessions WHERE expires_at<=now()`;await sql`DELETE FROM admin_sessions WHERE expires_at<=now()`;console.log("Expired local sessions cleared.");}finally{await closeDb();}
