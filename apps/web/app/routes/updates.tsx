import {data as withHeaders,useLoaderData} from "react-router";import type {Route} from "./+types/updates";import {apiGet} from "../lib/api.server";
type Status={next:string;latest:{slot:string;status:string}|null;formal:number;candidates:number;sources:{id:string;name:string;url:string|null;collected:number;waiting:number;checkedAt:string|null;lastOkAt:string|null;status:string;indexOnly:boolean}[];tasks:{target:string;status:string;attempts:number;next_retry_at:string|null;outcome:string|null}[];gaps:{name:string;url:string|null;note:string}[];budget:{used:number;limit:number|null;modelsEnabled:boolean}};
export async function loader({request}:Route.LoaderArgs){return withHeaders(await apiGet<Status>("/api/energy/updates",{signal:request.signal}),{headers:{"Cache-Control":"private, no-store"}})}
export function headers({loaderHeaders}:Route.HeadersArgs){return loaderHeaders}
export function meta(){return [{title:"Energy Hot · 来源与更新"},{name:"robots",content:"noindex"}]}
const date=(s:string|null)=>s?new Date(s).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"尚未检查";
const labels:Record<string,string>={running:"正在更新",ok:"已完成",partial:"部分资料尚未完成",superseded:"已合并至下一轮"};
export default function Updates(){const d=useLoaderData<typeof loader>();return <div className="energy-home">
 <header className="energy-header"><div><span className="energy-eyebrow">来源 · 自动更新</span><h1>信息从哪里来</h1><p>每天北京时间 08:00、16:00 更新；启动后补跑最近一轮。</p></div><a className="energy-export" href="/">工作资讯 ↗</a></header>
 <section className="energy-brief"><h2>{d.formal} 条正式资讯 · {d.candidates} 条候选信息</h2><p>已收集 {d.sources.reduce((n,s)=>n+s.collected,0)} 条材料 · 待自动处理 {d.sources.reduce((n,s)=>n+s.waiting,0)} 条。</p><p>最近一轮：{d.latest?date(d.latest.slot)+" · "+labels[d.latest.status]:"尚未运行"}；下一轮：{date(d.next)}</p>
 <p>电脑与更新程序需要保持运行。失败来源自动重试，保留上次成功资料。检查时间不代表公告发布日期。</p>
 <p>本月模型估算：¥{d.budget.used.toFixed(4)} / ¥{d.budget.limit??"未配置"}。</p>
 <a href="/?region=all">全部地区资讯 ↗</a> · <a href="/?region=all&view=candidates">查看候选线索 ↗</a> · <a href="/prices">价格参考 ↗</a></section>
 <h2>已配置来源（{d.sources.length}）</h2><div className="energy-cards">{d.sources.map(s=><article className="energy-card" key={s.id}>
 <h3>{s.name}</h3><p>{s.status==="ok"?"最近读取成功":s.status==="pending"?"等待首次更新":"读取失败，保留上次资料"}{s.indexOnly?" · 仅有公开搜索线索":""}</p>
 <p>已收集 {s.collected} 条 · 待自动处理 {s.waiting} 条</p><p className="energy-note">最近检查：{date(s.checkedAt)}<br/>最近成功：{date(s.lastOkAt)}</p>
 {s.url&&<a href={s.url} target="_blank" rel="noopener noreferrer">打开来源 ↗</a>}</article>)}</div>
 <h2>尚未接通的渠道</h2><div className="energy-cards">{d.gaps.map(s=><article className="energy-card" key={s.name}><h3>{s.name}</h3><p>{s.note}</p>{s.url&&<a href={s.url} target="_blank" rel="noopener noreferrer">打开公开入口 ↗</a>}</article>)}</div>
 <details className="price-coverage"><summary>本轮更新进度</summary>{d.tasks.map(t=><p key={t.target}>{d.sources.find(s=>s.id===(t.target.startsWith("price:")?"energy-price-"+t.target.slice(6):t.target.replace(/^[^:]+:/,"")))?.name??"自动内容处理"}：{t.status==="ok"?(t.outcome==="partial"?"部分处理失败，将自动重试":t.outcome==="limited"?"本轮额度已用完，余下资料下轮继续":"完成"):t.status==="failed"?(t.attempts>=3?"本轮失败，下一轮再次尝试":"失败，等待自动重试"):t.status==="running"?"进行中":"等待更新"}{t.next_retry_at?" · "+date(t.next_retry_at):""}</p>)}</details></div>}
