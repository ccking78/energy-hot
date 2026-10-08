export const CATEGORIES = [
 { key: "prices", label: "报价", section: "设备与工程报价", guide: "电力交易、充电服务、光伏储能设备及工程安装监理运维价格，区分报价、预算、控制价与成交价" },
 { key: "tenders", label: "招投标", section: "项目机会与变化", guide: "项目计划、资格预审、新招标、变更、候选人、中标成交、合同、终止及重新采购" },
 { key: "policy", label: "政策", section: "能源政策", guide: "备案审批、资源开发、并网消纳、充电设施及储能政策的发布、生效、修订和征求意见" },
 { key: "industry", label: "企业动向", section: "企业与项目", guide: "业主开发商与运营商的投资新建投产、供应商征集、合作及实际经营变化" },
] as const;
export const ITEM_TYPES = ["price_update", "tender_notice", "project_change", "policy_update", "company_event", "opinion_analysis", "tutorial_explainer"] as const;
export const CATEGORY_TAGS = ["价格/报价", "招投标", "项目变化", "政策/监管", "企业动向", "技术/实践", "观点/分析", "其他"] as const;
export const TOPIC_TAGS = ["风电", "光伏", "储能", "售电", "充电", "电网工程", "监理", "检测", "运维", "供应商征集", "安阳", "河南", "全国"] as const;
export const ENTITY_TAGS = ["国家能源局", "河南省发改委", "国家电网"] as const;
export const TAG_SYNONYMS: Readonly<Record<string, string>> = {
 报价: "价格/报价", 价格: "价格/报价", 中标: "项目变化", 招标: "招投标", 采购: "招投标",
 政策: "政策/监管", 监管: "政策/监管", 法规: "政策/监管", 企业: "企业动向", 行业: "企业动向",
 公司动态: "企业动向", 运维服务: "运维", 充电桩: "充电", 充电站: "充电", 电力工程: "电网工程",
};
export const CATEGORY_BY_ITEM_TYPE: Readonly<Record<string, string>> = {
 price_update: "价格/报价", tender_notice: "招投标", project_change: "项目变化", policy_update: "政策/监管",
 company_event: "企业动向", opinion_analysis: "观点/分析", tutorial_explainer: "技术/实践",
};
export const ENTITIES: Record<string, { name: string; displayTag: string | null; aliases: string[] }> = {
 nea: { name: "国家能源局", displayTag: "国家能源局", aliases: ["国家能源局", "NEA"] },
 "henan-drc": { name: "河南省发改委", displayTag: "河南省发改委", aliases: ["河南省发展和改革委员会", "河南省发改委"] },
 "state-grid": { name: "国家电网", displayTag: "国家电网", aliases: ["国家电网", "国网", "State Grid"] },
};
export const IDENTITY_LEXICON: ReadonlyArray<{ id: string; name: string; patterns: RegExp[] }> = [
 { id: "nea", name: "国家能源局", patterns: [/国家能源局/] },
 { id: "henan-drc", name: "河南省发改委", patterns: [/河南省?(发展和改革委员会|发改委)/] },
 { id: "state-grid", name: "国家电网", patterns: [/国家电网|国网|State Grid/i] },
];
export const PUBLISHER_DOMAINS: ReadonlyArray<{ entityId: string; domains: readonly string[] }> = [
 { entityId: "nea", domains: ["nea.gov.cn"] },
 { entityId: "henan-drc", domains: ["fgw.henan.gov.cn"] },
];
export const IDENTITY_CONTEXT_ALIASES: ReadonlyArray<{ entityId: string; pattern: RegExp }> = [];
