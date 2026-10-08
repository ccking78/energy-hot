export const PRICE_FAMILIES={electricity:"电力交易",charging:"充电费用",pv:"光伏设备",storage:"储能",engineering:"工程服务"} as const;
export const PRICE_GAPS={
 electricity:"已接入官方历史统计；连续当期电力行情暂缺。",
 charging:"已接入安阳环卫充电服务费控制价；公众充电站实时电费、服务费暂缺。",
 pv:"已接入组件公开均价；逆变器附件缺少交易背景，暂列候选。",
 storage:"已接入电芯及直流侧、交流侧系统参考均价；品牌、交付条件仍需补充。",
 engineering:"已接入 EPC 综合预算、监理投标报价及运维中标总价；独立施工、安装单价暂缺。"
} as const;
