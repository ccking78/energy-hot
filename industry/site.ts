export const SITE = {
  name: "Energy Hot", subject: "新能源",
  homeTitle: "Energy Hot · 报价、项目机会与每日简报",
  description: "面向新能源业务的资讯平台，关注安阳项目机会、设备工程报价及能源政策。每条信息保留原文依据，条件不明时标记待核实。",
  tagline: "找到本地机会，看清价格条件", locale: "zh-CN", defaultUrl: "http://localhost:3000",
  mcpPrefix: "energyhot", contactEmail: null as string | null,
  footerNote: "公开资讯 · 原文可追溯 · 直接阅读", icp: null as string | null,
  organization: { name: "Energy Hot", founder: null as null | { name: string; url?: string; description?: string } },
  crawlerName: "EnergyHotBot",
} as const;
export const ABOUT = {
  kicker: "关于 Energy Hot",
  headline: ["项目机会每天在变化，", "看清与你有关的几条。"] as [string, string],
  lead: "围绕公司监理、运维及新能源业务，整理 {sources} 个公开来源。无需登录即可阅读，上午提供每日约5条重点简报。",
  steps: {
    collect: "关注公开招投标、能源政策和可追溯的价格信息。",
    store: "保留每份公告和原文链接，同一项目的不同标段与阶段分别记录。",
    select: "按实际项目所在地、业务关联及信息增量筛选，缺失条件标记待核实。",
    publish: "报价和项目机会优先展示；每日约5条简报，内容不足时显示实际条数。",
  },
  maker: null as null | { name: string; greeting: string[]; avatarSourceId?: string | null; wechat?: { title: string; note: string }; feishu?: { title: string; note: string } },
  copyright: "本站提供公开资料摘要与阅读索引，原文版权归各来源所有。更正、下架或展示调整可通过",
} as const;
export function withSubject(noun: string): string { return `${SITE.subject}${noun}`; }
