export function memberOriginAllowed(origin:string|undefined,siteUrl:string,localOrigin?:string):boolean {
 if (!origin) return true;
 if (origin===new URL(siteUrl).origin) return true;
 if (!localOrigin) return false;
 try { const u=new URL(localOrigin);return u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname)&&u.origin===origin; } catch {return false;}
}
export function memberCookieSecure(origin:string|undefined,siteUrl:string,localOrigin?:string):boolean {
 return siteUrl.startsWith("https:")&&!(localOrigin&&origin===localOrigin&&memberOriginAllowed(origin,siteUrl,localOrigin));
}
