import type { EnergyPrice } from "./energy.ts";
export type PriceFamily="electricity"|"charging"|"pv"|"storage"|"engineering";
export interface PriceRow {
 id:string; articleId:string; title:string; sourceName:string; sourceUrl:string; family:PriceFamily|null;
 publishedAt:string|null; checkedAt:string|null; dateNote:string; quote:EnergyPrice;
 normalized:{amount:number;unit:string;currency:string}|null;
}
export interface PriceComparison { rows:PriceRow[]; allowed:boolean; reasons:string[]; difference:number|null; percentage:number|null; unit:string|null }
export interface PriceResponse {
 rows:PriceRow[];total:number;page:number;pageCount:number;truncated:boolean;
 filters:{family:string;region:string;nature:string;q:string;view:"items"|"candidates"};
 coverage:Array<{family:PriceFamily;count:number;gap:string}>;
 sources:Array<{name:string;url:string;status:string;checkedAt:string|null;lastOkAt:string|null;error:string|null}>;
 comparison:PriceComparison|null;
}
