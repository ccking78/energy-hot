import { AsyncLocalStorage } from "node:async_hooks";
type Context = { cookie: string };
const key = Symbol.for("energy-hot.request-context");
const shared = globalThis as typeof globalThis & { [key: symbol]: AsyncLocalStorage<Context> };
export const requestContext = shared[key] ??= new AsyncLocalStorage<Context>();
