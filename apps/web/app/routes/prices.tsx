import {data as withHeaders,useLoaderData} from "react-router";
import {useState} from "react";
import type {Route} from "./+types/prices";
import type {PriceResponse,PriceRow} from "@aihot/contracts/prices";
import type {EvidenceField} from "@aihot/contracts/energy";
import {PRICE_FAMILIES} from "@aihot/industry/price-coverage";
import {apiGet} from "../lib/api.server";
export async function loader({request}:Route.LoaderArgs){
 return withHeaders(await apiGet<PriceResponse>("/api/energy/prices"+new URL(request.url).search,{signal:request.signal}),{headers:{"Cache-Control":"private, no-store"}});
}
export function headers({loaderHeaders}:Route.HeadersArgs){return loaderHeaders}
export function meta(){return[{title:"价格参考 · Energy Hot"},{name:"robots",content:"noindex"}]}
const labels:Record<string,string>={subject:"报价对象",amount:"金额",unit:"单位",currency:"币种",region:"地区",asOf:"计价日期",specification:"规格",serviceScope:"服务范围",taxBasis:"税费口径",kind:"价格性质",lot:"标段",supplier:"报价方"};
const date=(v:string|null)=>v?new Date(v).toLocaleDateString("zh-CN",{timeZone:"Asia/Shanghai"}):"原文未明确";
function value(field:EvidenceField|null){return field?.value??"原文未明确"}
function unit(row:PriceRow){const p=row.quote,u=p.unit?.value??"单位未明确";return /元|人民币|USD|CNY|¥/.test(u)?u:((p.currency?.value==="RMB"?"元":p.currency?.value??"币种未明确")+"/"+u)}
function Evidence({row}:{row:PriceRow}){
 return <details className="price-evidence"><summary>查看条件与原文依据</summary><dl className="energy-fields">{(["amount","unit","currency","asOf","region","specification","serviceScope","taxBasis","kind","lot","supplier"] as const).map(key=><div className="energy-fact" key={key}><dt>{labels[key]}</dt><dd>{value(row.quote[key])}{row.quote[key]&&<blockquote>{row.quote[key]!.quote}</blockquote>}</dd></div>)}</dl></details>;
}
export default function Prices(){
 const data=useLoaderData<typeof loader>();
 return <PriceView key={JSON.stringify([data.filters,data.page,data.comparison?.rows.map(r=>r.id)])} data={data}/>;
}
function PriceView({data}:{data:PriceResponse}){
 const f=data.filters;
 const initial=data.comparison?.rows.map(r=>r.id)??[];
 const [selected,setSelected]=useState(initial);
 const query=new URLSearchParams(Object.entries(f));const link=(changes:Record<string,string>)=>"/prices?"+new URLSearchParams({...f,...changes});
 const pageHref=(page:number)=>{const q=new URLSearchParams(query);q.set("page",String(page));selected.forEach(id=>q.append("compare",id));return "/prices?"+q;};
 const comparison=data.comparison;
 return <div className="energy-home price-home">
 <header className="energy-header"><div><span className="energy-eyebrow">新能源 · 公开报价</span><h1>价格，看清再比较</h1><p>保留原文金额、日期与服务条件，按同一口径计算差价。</p></div><a className="energy-export" href="/?region=all">工作资讯 ↗</a></header>
 <nav className="price-families" aria-label="价格类别"><a href={link({family:""})} aria-current={!f.family?"page":undefined}>全部类别</a>{Object.entries(PRICE_FAMILIES).map(([key,label])=><a key={key} href={link({family:key})} aria-current={f.family===key?"page":undefined}>{label}<small>{data.coverage.find(c=>c.family===key)?.count??0}</small></a>)}</nav>
 <details className="price-coverage" open><summary>当前覆盖与缺口</summary>{data.coverage.filter(c=>!f.family||c.family===f.family).map(c=><p key={c.family}><b>{PRICE_FAMILIES[c.family]}</b> · {c.gap}</p>)}
 <p className="energy-note">来源检查时间表示最近读取时间，不代表行情日期。历史统计、预算和投标报价均保留原有性质。</p></details>
 {data.sources.some(s=>s.status==="failed")&&<p className="energy-demo-banner" role="status">有来源读取失败，当前保留上次成功记录。请留意计价日期和来源检查时间。</p>}
 <nav className="energy-pagination" aria-label="价格状态"><a href={link({view:"items"})} aria-current={f.view==="items"?"page":undefined}>已核实的参考</a><a href={link({view:"candidates"})} aria-current={f.view==="candidates"?"page":undefined}>待核实候选</a></nav>
 <form method="get" className="energy-filter-panel"><input type="hidden" name="family" value={f.family}/><input type="hidden" name="view" value={f.view}/>
 <div className="energy-search"><label className="sr-only" htmlFor="price-search">搜索报价对象、规格与报价方</label><input id="price-search" name="q" defaultValue={f.q} maxLength={150} placeholder="搜索规格、项目或报价方"/><button className="energy-primary">筛选</button></div>
 <div className="energy-filters"><label>地区<select name="region" defaultValue={f.region}><option value="all">全部地区</option><option value="安阳">安阳</option><option value="河南">河南全省</option><option value="中国">中国市场</option></select></label><label>价格性质<select name="nature" defaultValue={f.nature}><option value="">全部性质</option>{["均价","综合单价","投标总报价","服务费控制价","中标金额","报价明细表"].map(n=><option key={n}>{n}</option>)}</select></label></div>
 </form>
 {f.view==="candidates"&&<p className="energy-demo-banner">关键交易背景尚未核实，仅在候选列表展示，不进入正式简报和报价导出。</p>}
 <div className="energy-result-heading"><h2>{f.view==="candidates"?"候选报价":"报价参考"} <small>{data.total} 条</small></h2>{f.view==="items"&&<a className="energy-export" href={"/api/energy/prices.csv?"+query}>导出当前筛选 CSV ↓</a>}</div>
 {data.truncated&&<p role="status">记录超过读取上限，请缩小来源范围后再导出。</p>}
 {comparison&&<section className="price-comparison" aria-labelledby="comparison-title"><h2 id="comparison-title">并排比较</h2><p role="status">{comparison.allowed?"条件一致，可按规范化单位计算差价。":"仅并排查看，暂不计算差价："+comparison.reasons.join("；")+"。"}</p>
 {comparison.rows.length>0&&<div className="price-table-scroll" tabIndex={0} aria-label="报价条件对照表"><table><thead><tr><th scope="col">条件</th>{comparison.rows.map((r,i)=><th scope="col" key={r.id}>{i+1}. {r.quote.subject?.value??r.title}</th>)}</tr></thead><tbody>
 <tr><th scope="row">原文报价</th>{comparison.rows.map(r=><td key={r.id}>{value(r.quote.amount)} {unit(r)}</td>)}</tr>
 <tr><th scope="row">单位换算</th>{comparison.rows.map(r=><td key={r.id}>{r.normalized?r.normalized.amount.toLocaleString("zh-CN",{maximumFractionDigits:6})+" "+r.normalized.unit:"暂不换算"}</td>)}</tr>
 {(["kind","asOf","specification","region","serviceScope","taxBasis","lot","supplier"] as const).map(key=><tr key={key}><th scope="row">{labels[key]}</th>{comparison.rows.map(r=><td key={r.id}>{value(r.quote[key])}</td>)}</tr>)}
 <tr><th scope="row">来源</th>{comparison.rows.map(r=><td key={r.id}><a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{r.sourceName} ↗</a></td>)}</tr></tbody></table></div>}
 {comparison.allowed&&comparison.difference!==null&&<p className="price-delta">第 2 条相对第 1 条：差价 {comparison.difference.toLocaleString("zh-CN",{maximumFractionDigits:6})} {comparison.unit}{comparison.percentage!==null?"（"+comparison.percentage+"%）":"；基准为零或负数，不计算百分比"}。该差价不代表行情涨跌。</p>}
 <a href={link({})}>清空比较</a></section>}
 <form method="get" id="price-comparison" className="price-select-form">{Object.entries(f).map(([key,v])=><input key={key} type="hidden" name={key} value={v}/>)}<input type="hidden" name="page" value={data.page}/>
 <div className="price-select-bar"><span>选择 2–4 条并排查看；税费、日期、规格等条件一致时计算差价。</span><button className="energy-primary" disabled={selected.length<2||selected.length>4}>并排查看（{selected.length}）</button></div>
 {selected.filter(id=>!data.rows.some(r=>r.id===id)).map(id=><input key={id} type="hidden" name="compare" value={id}/>)}
 <div className="price-cards">{data.rows.map(row=><article className="energy-card price-card" key={row.id}>
 <div className="energy-card-top"><span className="energy-badge energy-prices">{row.family?PRICE_FAMILIES[row.family]:"报价"}</span><span>{value(row.quote.kind)}</span><label className="price-check"><input type="checkbox" name="compare" value={row.id} checked={selected.includes(row.id)} disabled={!selected.includes(row.id)&&selected.length>=4} onChange={e=>setSelected(prev=>e.target.checked?[...prev,row.id]:prev.filter(id=>id!==row.id))}/>对照</label></div>
 <h3>{row.quote.subject?.value??row.title}</h3><p className="price-source-title">{row.title}</p>
 <div className="energy-price"><strong>{value(row.quote.amount)}</strong><span>{unit(row)}</span></div>
 {row.normalized&&row.normalized.unit!==unit(row)&&<p className="energy-note">单位换算：{row.normalized.amount.toLocaleString("zh-CN",{maximumFractionDigits:6})} {row.normalized.unit}</p>}
 <p className="price-context">{value(row.quote.region)} · {row.quote.asOf?row.quote.asOf.value:"计价日期未明确"}</p><p className="energy-note">{row.dateNote}</p>
 <p className="energy-note">{row.quote.comparable?"比较条件齐全":("仅供参考 · 缺少"+row.quote.missing.filter(k=>!["lot","supplier","subject"].includes(k)).map(k=>labels[k]??k).join("、"))}</p>
 {row.quote.supplier&&<p className="energy-note">报价方：{row.quote.supplier.value}</p>}
 <Evidence row={row}/>
 <footer><span>{row.sourceName}<br/>发布：{date(row.publishedAt)} · 检查：{date(row.checkedAt)}</span><a href={row.sourceUrl} target="_blank" rel="noopener noreferrer">原文 ↗</a></footer>
 </article>)}</div></form>
 {!data.rows.length&&<div className="energy-empty-card"><h3>暂无符合条件的报价</h3><p>可调整筛选条件；暂缺的数据不会以推测价格补齐。</p><a href="/prices">查看全部报价</a></div>}
 {data.pageCount>1&&<nav className="energy-pagination" aria-label="报价分页">{data.page>1&&<a href={pageHref(data.page-1)}>上一页</a>}<span>{data.page} / {data.pageCount}</span>{data.page<data.pageCount&&<a href={pageHref(data.page+1)}>下一页</a>}</nav>}
 <details className="price-sources"><summary>来源与连接状态（{data.sources.filter(s=>s.status==="ok").length}/{data.sources.length}）</summary><ul>{data.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.name} ↗</a> · {s.status==="ok"?"读取成功":s.status==="failed"?"读取失败，保留上次记录":"尚未接入"} · 最近成功 {date(s.lastOkAt)}</li>)}</ul></details>
 </div>;
}
