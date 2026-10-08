import {readFile,writeFile} from "node:fs/promises";import {parseEnv} from "node:util";
const file="industry/sources.json";let content=await readFile(file,"utf8");await writeFile(file,content.replace(/^\uFEFF/,""));
const preview=parseEnv(await readFile(".env.preview","utf8")),model=parseEnv(await readFile(".env.model-test","utf8"));
const fields=["DASHSCOPE_API_KEY","DASHSCOPE_BASE_URL","LLM_API_KEY","LLM_BASE_URL","LLM_MODEL","LLM_EXTRA_JSON","PREFILTER_MODEL","SCORE_MODEL","UNDERSTAND_MODEL","STRUCTURE_MODEL","SUMMARIZE_MODEL","ENERGY_REVIEW_MODEL"];
const settings={...preview};for(const field of fields)if(model[field])settings[field]=model[field];
Object.assign(settings,{COLLECT_ENABLED:"true",MODEL_CALLS_ENABLED:"true",ENERGY_UPDATE_ENABLED:"true",ENERGY_MODEL_BUDGET_CNY:"20",ENERGY_ANALYSIS_BATCH:"80",JINA_BODY_FALLBACK:"false",COLLECT_SKIP_JINA:"true",PRICE_DOWNLOAD_DIR:"F:/ChatGPT/downloads/energy-hot-price-updates",ENERGY_PYTHON:"C:/Users/张楚岚/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe"});
await writeFile(".env.updates",Object.entries(settings).map(([k,v])=>k+"="+JSON.stringify(v)).join("\n")+"\n",{mode:0o600});
console.log("Private update configuration prepared; monthly cap 20 CNY, one processing call allowance 1 CNY");
