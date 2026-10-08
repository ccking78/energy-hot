/** Entry points verified on 2026-10-02; these are coverage gaps, never claimed as connected sources. */
export const SOURCE_GAPS=[
 {name:"国家电网 ECP2.0",url:"https://ecp.sgcc.com.cn/ecp2.0/portal/",note:"公开入口为动态页面，本批尚未接入公告列表"},
 {name:"华能电子商务平台",url:"https://ec.chng.com.cn/",note:"公开请求返回访问校验，尚未接通"},
 {name:"大唐电子商务平台",url:"https://www.cdt-ec.com/",note:"公开入口为动态页面，尚未接入公告列表"},
 {name:"华电电子商务平台",url:"https://www.chdtp.com/pages/wzglS/homepage/index.jsp",note:"入口可读，公告列表尚未接通"},
 {name:"国家能源集团招标网",url:"https://www.chnenergybidding.com.cn/",note:"本批请求未取得公告正文"},
 {name:"国家电投电子采购平台",url:"https://ebid.espic.com.cn/",note:"公开入口为动态页面，尚未接入公告列表"},
 {name:"中国电建阳光采购网",url:"https://bid.powerchina.cn/",note:"公开入口为动态页面，尚未接入公告列表"},
 {name:"中广核电子商务平台",url:"https://ecp.cgnpc.com.cn/",note:"入口可读，公告列表尚未接通"},
 {name:"中原招采网",url:"https://www.zybtp.com/",note:"本批网络访问未成功"},
 {name:"公众号原文",url:"https://weixin.sogou.com/",note:"公开搜索可发现文章线索，原文跳转遇访问校验；未核实正文的线索仅进入候选"},
 {name:"付费招标数据库",url:null,note:"问卷提到此渠道，目前没有可使用的订阅账号"}
] as const;
