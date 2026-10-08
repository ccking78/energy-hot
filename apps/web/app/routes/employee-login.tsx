import { redirect, useSearchParams } from "react-router";
export function loader() { if(process.env.ENERGY_PRIVATE!=="true")throw redirect("/");return null; }
export function meta() { return [{title:"员工登录 · Energy Hot"},{name:"robots",content:"noindex"}]; }
export function headers() { return {"Cache-Control":"private, no-store"}; }
export default function EmployeeLogin() {
 const [params]=useSearchParams(); const error=params.get("error");
 return <main className="energy-login"><div className="energy-login-card"><span className="energy-eyebrow">公司内部资讯</span><h1>Energy <em>Hot</em></h1><p>找到本地机会，看清价格条件。</p>
 <form method="post" action="/api/employee/password">
 <input type="hidden" name="return" value={params.get("return")??"/"}/>
 <label>员工账号<input name="username" autoComplete="username" maxLength={80} required placeholder="请输入员工账号"/></label>
 <label>密码<input name="password" type="password" autoComplete="current-password" maxLength={256} required placeholder="请输入密码"/></label>
 {error&&<p role="alert" className="energy-error">{error==="too-many"?"尝试次数过多，请15分钟后重试。":"账号或密码不正确，或账号已停用。"}</p>}
 <button className="energy-primary" type="submit">登录并阅读</button></form><p className="energy-login-legal"><a href="/terms">使用规则</a> · <a href="/privacy">隐私说明</a></p><a href="/admin/login">管理员入口</a></div></main>;
}
