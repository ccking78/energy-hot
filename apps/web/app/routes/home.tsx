import { data as withHeaders, useLoaderData } from "react-router";
import type { Route } from "./+types/home";
import type { EnergyItem, EnergyResponse, EvidenceField, EnergyPrice } from "@aihot/contracts/energy";
import { ENERGY } from "@aihot/industry/energy";
import { apiGet,releaseBoundCache } from "../lib/api.server";
const labels:Record<string,string>={prices:"报价",tenders:"招投标",policy:"政策",industry:"企业动向"};
export async function loader({request}:Route.LoaderArgs) {
 const u=new URL(request.url);
 const upstream=new Headers();
 const data=await apiGet<EnergyResponse>("/api/energy/items"+u.search,{signal:request.signal,responseHeaders:upstream});
 return withHeaders({...data,loginRequired:process.env.ENERGY_PRIVATE==="true"},{headers:process.env.ENERGY_PRIVATE==="true"?{"Cache-Control":"private, no-store"}:releaseBoundCache(data.refreshAt??null,60,Date.now(),upstream)});
}
export function headers({loaderHeaders}:Route.HeadersArgs){return loaderHeaders}
export function meta(){return [{title:"Energy Hot · 工作资讯"},{name:"robots",content:"noindex"}]}
function Field({label,field}:{label:string;field:EvidenceField|null|undefined}) {
 return <div className="energy-fact"><dt>{label}</dt><dd>{field?.value??"原文未明确"}{field&&<details><summary>原文依据</summary><blockquote>{field.quote}</blockquote></details>}</dd></div>;
}
function priceUnit(price:EnergyPrice) {
 const unit=price.unit?.value;
 if(!unit)return "单位待核实";
 if(/元|人民币|美元|CNY|USD|¥|￥/.test(unit))return unit;
 const currency=price.currency?.value;
 return currency ? (["人民币","CNY"].includes(currency)?"元":currency)+" / "+unit : unit;
}
function Item({item}:{item:EnergyItem}){
 const d=item.data; const p=d?.price;const prices=d?.prices??(p?[p]:[]);
 return <article className="energy-card" id={"item-"+item.id}>
 <div className="energy-card-top"><span className={"energy-badge energy-"+item.category}>{labels[item.category??""]??"资讯"}</span><span>{d?.location?.value??d?.applicableArea?.value??p?.region?.value??"地区待核实"}</span>{item.demo&&<span className="energy-demo-label">演示</span>}</div>
 <h3>{item.title}</h3><p className="energy-summary">{item.summary}</p>
 {item.category==="prices"&&<><p className="energy-note">{prices.length} 条原文报价</p>{prices.map(p=><div key={p.ordinal}><h4>{p.subject?.value??p.specification?.value??"报价对象待核实"}</h4><div className="energy-price"><strong>{p?.amount?.value??"价格待核实"}</strong><span>{priceUnit(p)}</span></div>
 <p className="energy-note">{p?.comparable?"价格条件齐全；仅可与条件完全一致的报价比较。":"条件未齐全，暂不比较或判断涨跌。"}</p>
 <dl className="energy-fields"><Field label="规格" field={p?.specification}/><Field label="价格性质" field={p?.kind}/><Field label="日期" field={p?.asOf}/><Field label="含税口径" field={p?.taxBasis}/><Field label="服务范围" field={p?.serviceScope}/><Field label="地区" field={p?.region}/><Field label="标段" field={p?.lot}/><Field label="报价方" field={p?.supplier}/></dl></div>)}</>}
 {item.category==="tenders"&&<><div className="energy-tender-line"><span>{d?.stage?.value??"阶段待核实"}</span><b>资格待核实</b></div>
 <dl className="energy-fields"><Field label="项目编号" field={d?.projectNumber}/><Field label="标段" field={d?.lot}/><Field label="采购范围" field={d?.scope}/><Field label="文件获取截止" field={d?.documentDeadline}/><Field label="投标截止 / 开标" field={d?.bidDeadline}/><Field label="资格与业绩" field={d?.qualification}/></dl></>}
 {item.category==="policy"&&<dl className="energy-fields"><Field label="适用范围" field={d?.applicableArea}/><Field label="实施时间" field={d?.effectiveDate}/><Field label="申报截止" field={d?.applicationDeadline}/></dl>}
 {d?.policyChanges&&<dl className="energy-fields"><Field label="本次变化" field={d.policyChanges}/></dl>}
 {d?.disposition==="candidate"?<p className="energy-note">系统自动复核尚未确认关键字段，此信息仅列为候选，不进入正式资讯和简报。</p>:null}
 <footer><span>{item.sourceName} · {item.publishedAt?new Date(item.publishedAt).toLocaleDateString("zh-CN",{timeZone:"Asia/Shanghai"}):"发布日期待核实"}</span>
 {item.demo?<span>虚构示例</span>:<a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">查看原文 ↗</a>}</footer>
 {!item.demo&&d?.attachments.map(a=><a className="energy-attachment" href={a.url} target="_blank" rel="noopener noreferrer" key={a.url}>附件：{a.name} ↗</a>)}
 </article>
}
export default function Home(){
 const data=useLoaderData<typeof loader>();const f=data.filters;
 const query=new URLSearchParams(Object.entries(f).filter(([,v])=>v)); const href=(page:number)=>{const q=new URLSearchParams(query);q.set("page",String(page));return "/?"+q};
 return <div className="energy-home">
 <header className="energy-header"><div><span className="energy-eyebrow">新能源 · 工作资讯</span><h1>今天，值得关注</h1><p>本地项目优先，报价条件看得清。</p></div>{data.loginRequired&&<form method="post" action="/api/employee/logout"><button className="energy-text-button">退出登录</button></form>}</header>
 {data.demo&&<div className="energy-demo-banner" role="status">当前包含虚构演示记录，仅用于体验页面与筛选，不代表真实项目、报价或政策。</div>}
 <nav className="energy-pagination" aria-label="信息状态"><a href="/prices">价格参考</a><a href="/updates">来源与更新</a><a href="/?view=items" aria-current={f.view==="items"?"page":undefined}>正式资讯</a><a href="/?view=candidates&region=all" aria-current={f.view==="candidates"?"page":undefined}>候选信息</a></nav>
 {f.view==="candidates"&&<p className="energy-note">系统自动复核尚未确认的信息保留于此，不进入正式资讯和简报。</p>}
 {f.view!=="candidates"&&<section className="energy-brief" aria-labelledby="brief-title"><div className="energy-section-title"><h2 id="brief-title">每日简报</h2><span>当前筛选 · 最近24小时 · 最多5条</span></div>
 {data.daily.length?<ol>{data.daily.map(i=><li key={i.id}><span className="energy-brief-category">{labels[i.category??""]}</span><a href={data.items.some(item=>item.id===i.id)?"#item-"+i.id:"/items/"+encodeURIComponent(i.id)}>{i.title}</a>{i.demo&&<small>演示</small>}</li>)}</ol>:<p className="energy-empty">当前没有符合条件的近期精选。可调整地区或查看下方全部资讯。</p>}</section>}
 <section aria-label="筛选资讯" className="energy-filter-panel">
 <form method="get"><input type="hidden" name="view" value={f.view}/><div className="energy-search"><label htmlFor="energy-search" className="sr-only">搜索标题和摘要</label><input id="energy-search" name="q" defaultValue={f.q} placeholder="搜索项目、设备、政策关键词" maxLength={150}/><button className="energy-primary">筛选</button></div>
 <div className="energy-filters">
 <label>地区<select name="region" defaultValue={f.region}><option value="安阳">安阳</option>{ENERGY.surroundingRegions.map(r=><option key={r}>{r}</option>)}<option value="河南">河南全省</option><option value="all">全部地区</option></select></label>
 <label>业务<select name="business" defaultValue={f.business}><option value="">全部业务</option>{ENERGY.businesses.map(b=><option key={b}>{b}</option>)}</select></label>
 <label>类型<select name="category" defaultValue={f.category}><option value="">全部类型</option>{Object.entries(labels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
 <label>公告阶段<select name="stage" defaultValue={f.stage}><option value="">全部阶段</option>{ENERGY.stages.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>投标 / 开标<select name="deadline" defaultValue={f.deadline}><option value="">不限截止状态</option><option value="upcoming">尚未截止</option><option value="24h">24小时内截止</option><option value="expired">已截止</option></select></label>
 </div></form><p className="energy-filter-hint">项目按实际所在地筛选；全国及河南适用政策会保留。截止状态仅对原文明确到时分的日期生效。</p></section>
 <div className="energy-result-heading"><h2>{f.view==="candidates"?"候选信息":"工作资讯"} <small>{data.total} 条</small></h2>{f.view!=="candidates"&&<a className="energy-export" href={"/api/energy/projects.csv?"+query}>导出筛选项目 CSV ↓</a>}</div>
 {data.items.some(i=>i.category==="prices")&&<section aria-label="报价参考"><h3 className="energy-list-subtitle">报价参考</h3><div className="energy-cards">{data.items.filter(i=>i.category==="prices").map(i=><Item key={i.id} item={i}/>)}</div></section>}
 {data.items.some(i=>i.category!=="prices")&&<h3 className="energy-list-subtitle">项目、政策与企业动态</h3>}
 <div className="energy-cards">{data.items.length?data.items.filter(i=>i.category!=="prices").map(i=><Item key={i.id} item={i}/>):<div className="energy-empty-card"><h3>暂无符合筛选条件的资讯</h3><p>来源正在接入，或本次筛选没有结果。尚未核实地区的项目不会自动归入安阳。</p><a href="/?region=all">查看全部地区</a></div>}</div>
 {data.pageCount>1&&<nav className="energy-pagination" aria-label="资讯分页">{data.page>1&&<a href={href(data.page-1)}>上一页</a>}<span>{data.page} / {data.pageCount}</span>{data.page<data.pageCount&&<a href={href(data.page+1)}>下一页</a>}</nav>}
 <p className="energy-bottom-note">仅提供公开信息整理；投标条件及报价口径以原文和附件为准。</p>
 </div>;
}
