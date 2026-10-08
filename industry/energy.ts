export const ENERGY = {
 defaultRegion: "安阳", surroundingRegions: [] as string[],
 // County/city names verified against 河南省人民政府公报 2025-24, pp. 2–4:
 // https://xcoss.henan.gov.cn/typtfile/20260116/4b01cf5ec75444d8b5e1b5d9c92b2ca7.pdf
 anyangAreas:["安阳","林州市","汤阴县","内黄县","滑县"],
 henanCities:["郑州","开封","洛阳","平顶山","安阳","鹤壁","新乡","焦作","濮阳","许昌","漯河","三门峡","南阳","商丘","信阳","周口","驻马店","济源"],
 businesses: ["风电", "光伏", "储能", "售电", "充电", "电网工程", "监理", "检测", "运维", "供应商征集"],
 stages: ["计划", "文件预公示", "资格预审", "招标", "变更", "候选人", "中标成交", "合同履约", "流标终止", "重新采购"],
 dailyLimit: 5, monthlyModelBudgetCny: 20,
} as const;
