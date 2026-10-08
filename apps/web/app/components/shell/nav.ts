import type {ReactNode} from "react";
import { IconApps, IconBolt, IconDoc, IconHeart, IconHistory, IconList } from "../icons";
export interface NavItem {to:string;label:string;icon:(p:{size?:number})=>ReactNode;end?:boolean;changelog?:boolean}
export const SIDEBAR:Array<{title:string;items:NavItem[]}>= [
 {title:"每日工作",items:[{to:"/",label:"工作资讯",icon:IconBolt,end:true},{to:"/prices",label:"价格参考",icon:IconList},{to:"/all",label:"全部资讯",icon:IconList},{to:"/daily",label:"每日简报",icon:IconDoc}]},
 {title:"更多",items:[{to:"/about",label:"关于 Energy Hot",icon:IconHeart},{to:"/changelog",label:"更新日志",icon:IconHistory,changelog:true}]}
];
export const TABBAR:NavItem[]=[{to:"/",label:"工作资讯",icon:IconBolt,end:true},{to:"/prices",label:"价格",icon:IconList},{to:"/daily",label:"简报",icon:IconDoc},{to:"/more",label:"更多",icon:IconApps,changelog:true}];
export const MORE_PATHS=["/more","/about","/changelog","/terms","/privacy"];
export function tabIsActive(item:NavItem,pathname:string){if(item.end)return pathname===item.to;if(item.to==="/more")return MORE_PATHS.some(p=>pathname===p||pathname.startsWith(p+"/"));if(item.to==="/daily")return /^\/(daily|weekly|monthly)(\/|$)/.test(pathname);return pathname===item.to||pathname.startsWith(item.to+"/")}
