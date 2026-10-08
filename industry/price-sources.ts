export const PRICE_SOURCES = [
  {
    "id": "infolink-pv",
    "name": "InfoLink 光伏公开参考",
    "family": "pv",
    "format": "html",
    "url": "https://www.infolink-group.com/spot-price/cn/",
    "title": "InfoLink 光伏组件公开参考",
    "parser": "infolink-pv"
  },
  {
    "id": "infolink-ess",
    "name": "InfoLink 储能公开参考",
    "family": "storage",
    "format": "html",
    "url": "https://www.infolink-group.com/spot-price-energy-storage/cn/",
    "title": "InfoLink 储能公开参考",
    "parser": "infolink-ess"
  },
  {
    "id": "henan-market",
    "name": "河南能源监管办",
    "family": "electricity",
    "format": "html",
    "url": "https://henb.nea.gov.cn/dtyw/jgdt/202602/t20260226_296699.html",
    "title": "河南春节电力市场公开统计",
    "parser": "market"
  },
  {
    "id": "henan-epc",
    "name": "河南省公共资源交易中心",
    "family": "engineering",
    "format": "html",
    "url": "https://hnsggzyjy.henan.gov.cn/jyxx/002001/002001001/20260716/3997dfd8-a65e-444d-a19c-4679d31f66ce.html",
    "title": "焦作光储充 EPC 预算",
    "parser": "epc"
  },
  {
    "id": "henan-supervision",
    "name": "河南省公共资源交易中心",
    "family": "engineering",
    "format": "html",
    "url": "https://hnsggzyjy.henan.gov.cn/jyxx/002001/002001003/20260720/98d10f8b-db03-4a6e-962d-1e458ca25d3b.html",
    "title": "辉县充电项目监理候选报价",
    "parser": "supervision"
  },
  {
    "id": "anyang-charging",
    "name": "河南省政府采购网",
    "family": "charging",
    "format": "pdf",
    "url": "https://zfcg.henan.gov.cn/cmsweb81e27e/anyang/rootfiles/2026/02/10/350ac5618df44d47926933fd15a1e233.pdf",
    "title": "安阳环卫车辆充电服务费控制价",
    "parser": "charging"
  },
  {
    "id": "ruyang-inverters",
    "name": "河南省政府采购网",
    "family": "pv",
    "format": "pdf",
    "url": "https://lysybq.zfcg.henan.gov.cn/cmsweb81e27e/nas/webfile2024/ruyang/rootfiles/2025/07/14/bceb91f00eac45dbbcdf3c3d3c50f446.pdf",
    "title": "汝阳公开设备报价附件（交易背景待核实）",
    "parser": "inverters"
  },
  {
    "id": "fangcheng-ops",
    "name": "河南省政府采购网",
    "family": "engineering",
    "format": "pdf",
    "url": "https://zfcg.henan.gov.cn/cmsweb81e27e/nanyang/rootfiles/2025/09/04/f1b81f866d6e4079942cd890a1c70509.pdf",
    "title": "方城光伏运维服务中标总价",
    "parser": "ops"
  }
] as const;
