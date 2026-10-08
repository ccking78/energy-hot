// Demonstrations only: refuse to write outside *_preview, and never call a model.
import{sql,closeDb}from"@aihot/backend/db";import{hashPassword}from"@aihot/backend/energy/auth";
import{EnergySchema,groundedEnergy}from"@aihot/backend/energy/evidence";
const db=new URL(process.env.DATABASE_URL!).pathname;if(!db.endsWith("_preview"))throw new Error("Preview database required");
const demoPassword=process.env.ENERGY_DEMO_PASSWORD;
if(!demoPassword)throw new Error("Set ENERGY_DEMO_PASSWORD locally before running this legacy preview script.");
const source="energy-demo-local";await sql`INSERT INTO sources(id,name,kind,enabled,site_fulltext)VALUES(${source},'虚构演示来源','external',false,false) ON CONFLICT(id)DO NOTHING`;
await sql`INSERT INTO energy_members(username,display_name,password_hash)VALUES('demo','体验用户',${hashPassword(demoPassword)}) ON CONFLICT(username)DO UPDATE SET password_hash=EXCLUDED.password_hash`;
const fields=(pairs:Record<string,string>)=>Object.fromEntries(Object.entries(pairs).map(([k,value])=>[k,{value,quote:value}]));
const date=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const project={projectName:"【演示】安阳风电场开关站运行维护项目",projectNumber:"DEMO-2026-001",lot:"运行维护一标段",scope:"开关站设备巡视、维护及应急处理",location:"河南省安阳市",stage:"招标公告",documentDeadline:"2026年10月10日17时00分",bidDeadline:"2026年10月15日09时00分",qualification:"电力工程相关资质及类似项目业绩，具体以公告为准"};
const rows=[
 {id:"energy-demo-price",category:"prices",title:"【演示】光伏组件公开报价，计价条件可核对",summary:"用于演示价格卡片。620W单晶组件示例报价为0.58元/W，河南安阳出厂口径，含13%增值税；该价格完全虚构。",raw:{price:fields({amount:"0.58",unit:"W",currency:"元",region:"河南省安阳市",asOf:date,specification:"620W单晶组件",serviceScope:"出厂不含运输",taxBasis:"含13%增值税",kind:"公开报价"}),businesses:[{value:"光伏",quote:"光伏"}]}},
 {id:"energy-demo-tender",category:"tenders",title:project.projectName,summary:"虚构示例展示项目范围、标段、文件获取与投标时间、资格要求。公司证书与业绩尚未核实，因此保留资格待核实状态。",raw:{...fields(project),businesses:[{value:"风电",quote:"风电"},{value:"运行维护",quote:"运行维护"}]}},
 {id:"energy-demo-policy",category:"policy",title:"【演示】全国储能并网管理文件，保留全国适用政策",summary:"演示安阳筛选下仍可阅读全国适用的储能政策。文件名称、适用范围和时间均为虚构示例。",raw:fields({applicableArea:"全国",effectiveDate:"2026年11月1日",policyChanges:"新增储能并网运行记录要求"})},
 {id:"energy-demo-missing",category:"prices",title:"【演示】储能系统报价条件缺失，暂不比较",summary:"示例报价0.80元/Wh，原文未说明含税口径与服务范围，系统保留缺失提示。这是虚构报价，不可用于采购。",raw:{price:fields({amount:"0.80",unit:"Wh",currency:"元",region:"河南省安阳市",asOf:date,specification:"储能系统",kind:"公开报价"})}},
 {id:"energy-demo-change",category:"tenders",title:"【演示】安阳市政工程监理项目投标时间变更",summary:"虚构变更示例：投标时间调整至10月20日09时，具体变更事项可展开原文依据；资质和业绩仍需人工核实。",raw:fields({...project,projectName:"【演示】安阳市政工程监理项目",projectNumber:"DEMO-2026-002",lot:"市政监理一标段",scope:"市政道路工程施工监理",qualification:"市政工程监理相关资质及类似项目业绩，具体以公告为准",stage:"变更公告",bidDeadline:"2026年10月20日09时00分",policyChanges:"投标时间调整至2026年10月20日09时00分"})}
];
for(const row of rows){
 const material=JSON.stringify(row.raw);const data=groundedEnergy(EnergySchema.parse(row.raw),material)!;
 // JSON escaping is not original prose; quotes in these simple fixture values stay unchanged.
 await sql`INSERT INTO articles(id,source_id,identity_key,url,title,body_text,discovered_at,timeline_at,published_at,body_status,processing_state)VALUES(${row.id},${source},${row.id},'https://example.invalid/demo',${row.title},${material},now(),now(),now(),'ok','analyzed') ON CONFLICT(id)DO UPDATE SET discovered_at=now(),timeline_at=now(),published_at=now()`;
 let [an]=await sql`SELECT id FROM analyses WHERE article_id=${row.id} ORDER BY id DESC LIMIT 1`;
 if(!an)[an]=await sql`INSERT INTO analyses(article_id,input_revision,origin,relevance,category,title_zh,summary_zh,score,selected)VALUES(${row.id},1,'rule','pass',${row.category},${row.title},${row.summary},80,true) RETURNING id`;
 await sql`INSERT INTO energy_item_data(article_id,input_revision,data)VALUES(${row.id},1,${sql.json(data as never)}) ON CONFLICT(article_id)DO UPDATE SET data=EXCLUDED.data`;
 await sql`INSERT INTO publications(article_id,analysis_id,eligible,selected,title,summary,category,tags,score,source_id,channel,url,published_at,discovered_at,timeline_at,sort_at,visible_after)VALUES(${row.id},${an!.id},true,true,${row.title},${row.summary},${row.category},${data.businesses},80,${source},'news','https://example.invalid/demo',now(),now(),now(),now(),now()-interval '1 minute') ON CONFLICT(article_id)DO UPDATE SET summary=EXCLUDED.summary,published_at=now(),timeline_at=now(),sort_at=now(),visible_after=now()-interval '1 minute'`;
 await sql`INSERT INTO pool_search(article_id,direct)VALUES(${row.id},${row.title+" "+row.summary}) ON CONFLICT(article_id)DO UPDATE SET direct=EXCLUDED.direct`;
}
console.log("5 clearly marked demonstration records and a local preview user are ready.");await closeDb();
