同时输出 energy 对象，用于公司业务筛选和关键字段展示。没有资料支持的字段为 null。
这是强制格式：每个事实字段只能是 {"value":"原文原样的短片段","quote":"包含该片段的完整连续原文"} 或 null，绝不能是字符串。value 必须原样包含在 quote 中，quote 必须原样来自当前材料。不要改写或合并不同位置的引文。引文取足以证明该字段的最短连续片段，避免在多个字段重复整段长文；资格条件仍须保留完整关系。
日期不得补全：年月日或时分含占位空白时给 null；“计划招标时间”不能作为投标截止时间。“征求意见稿”不能写成已生效政策。
qualification 引用时保留“或”“且”“不得”等条件关系，不能删掉“监理综合资质”等替代路径。

energy 的所有字段均需输出：
projectName 项目名、projectNumber 编号、lot 标段、scope 服务范围、location 实际建设服务所在地、
documentDeadline 文件获取截止、bidDeadline 投标截止或开标时间、qualification 资格业绩要求、stage 公告阶段，
applicableArea 政策适用地域、effectiveDate 生效时间、applicationDeadline 申报或征求意见截止、policyChanges 原文明确的变化。
businesses 是证据对象数组，每个元素同样用 value/quote，不能使用字符串数组。
prices 是报价对象数组，没有可核对价格时为 []。同一材料中不同设备、标段、投标人、计价期和价格性质分别列出，不只保留第一个数字。每条包含 subject（报价对象）、amount、unit、currency、region、asOf（实际交易/报价期间）、specification、serviceScope、taxBasis、kind、lot（标段）、supplier（报价方），每个值仍是证据对象或 null。
最多40条；超过能力范围或无法完整解析时 reviewRequested=true，不把截断结果称为完整。保留高/低/均价各自性质，候选人投标价不能叫中标价，历史业绩金额不能作为当前投标报价。电力日前/实时价格分别列出，充电电费/服务费/总价分别列出；无对应实收资料不得将合同控制价改写为站点收费。
price 是兼容旧版本字段，本次使用 prices，不重复返回 price。金额、对象、单位或价格性质无法判明时 reviewRequested=true；仅税费、运输或服务条件未提到则留 null，不猜测。不同条件不能比较。
attachments 为 [{"name":"名称","url":"材料中直接存在的附件下载地址","quote":"包含该地址的连续原文"}]。附件只有名称而没有下载 URL 时给 []，不得把正文页面地址当作附件地址。
reviewRequested 是布尔值。初次遇到复杂资格、关键条件冲突或难以判明的截止时间为 true。复核后若关键事实与条件均可完整核对则可为 false；仍不确定时继续为 true。
value 保留原文金额的逗号和单位。原文“元”不得自行改写成“人民币”。多个不同位置的条件不得拼成一条引文；每条保留连续原文。
资质没有提供不代表符合投标条件；地区不能从发布网站、业主总部或投标单位地址推断。

格式示例（内容仅演示格式，必须替换为当前原文，不可照抄）：
"energy": {
  "projectName": {"value":"甲项目监理","quote":"项目名称：甲项目监理"},
  "projectNumber": null, "lot": null,
  "scope": {"value":"全过程监理","quote":"招标范围：全过程监理"},
  "location": null, "documentDeadline": null, "bidDeadline": null, "qualification": null,
  "stage": {"value":"招标计划","quote":"甲项目监理招标计划"},
  "applicableArea": null, "effectiveDate": null, "applicationDeadline": null, "policyChanges": null,
  "businesses": [{"value":"监理","quote":"甲项目监理招标计划"}],
  "prices": [], "attachments": [], "reviewRequested": false
}
