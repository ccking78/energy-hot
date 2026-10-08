// Beijing public prices, checked 2026-10-01. Conservative reservations include unknown outcomes.
export function modelBudgetLimit(): number | null {
 const value = process.env.ENERGY_MODEL_BUDGET_CNY;
 if (value === undefined) return null;
 const amount = Number(value);
 if (!Number.isFinite(amount) || amount < 0) throw new Error("ENERGY_MODEL_BUDGET_CNY must be non-negative");
 return amount;
}
function rates(model: string, input: number, worst = false) {
 if (model === "qwen3.7-flash") return worst || input > 256000 ? [1.2,4.8] : input > 32000 ? [0.6,2.4] : [0.2,0.8];
 if (model === "qwen3.7-plus") return worst || input > 256000 ? [6,24] : [2,8];
 throw new Error("Model price is not configured for the Energy Hot monthly budget: " + model);
}
const roundUp = (amount: number) => Math.ceil(amount * 1e6) / 1e6;
export function reserveModelCost(model: string, request: unknown, maxOutput: number): number | null {
 if (modelBudgetLimit() === null) return null;
 const bytes = Buffer.byteLength(JSON.stringify(request), "utf8") + 4096;
 if (bytes > 1_000_000) throw new Error("Model input exceeds the budgeted context limit");
 const [inputRate,outputRate] = rates(model,bytes,true);
 return roundUp((bytes * inputRate! + maxOutput * outputRate!) / 1e6);
}
export function usageModelCost(model: string, usage: Record<string, unknown> | null): number | null {
 if (modelBudgetLimit() === null || !usage) return null;
 const input = Number(usage.prompt_tokens), output = Number(usage.completion_tokens);
 if (!Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) return null;
 const [inputRate,outputRate] = rates(model,input);
 return roundUp((input * inputRate! + output * outputRate!) / 1e6);
}
