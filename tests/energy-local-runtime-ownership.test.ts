import test from "node:test";
import assert from "node:assert/strict";
import {controllerIsAlive} from "../scripts/lib/energy-local.ts";

test("a live unrelated Node process cannot keep a stale local controller active",async()=>{
 assert.equal(await controllerIsAlive(process.pid),false);
});
test("an absent controller process is offline",async()=>{
 assert.equal(await controllerIsAlive(2147483647),false);
});
