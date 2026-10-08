export interface EvidenceField { value: string; quote: string }
export type EnergyDisposition = "ready" | "reference" | "candidate";
export const PRICE_FACT_KEYS = ["subject","amount","unit","currency","region","asOf","specification","serviceScope","taxBasis","kind","lot","supplier"] as const;
export type PriceFacts = Record<typeof PRICE_FACT_KEYS[number], EvidenceField|null>;
export interface EnergyPrice extends PriceFacts {
 ordinal: number; disposition: EnergyDisposition; missing: string[]; issues: string[];
 comparable: boolean; comparisonKey: string|null;
}
export interface EnergyData {
 projectName: EvidenceField|null; projectNumber: EvidenceField|null; lot: EvidenceField|null; scope: EvidenceField|null;
 location: EvidenceField|null; documentDeadline: EvidenceField|null; bidDeadline: EvidenceField|null; qualification: EvidenceField|null;
 stage: EvidenceField|null; applicableArea: EvidenceField|null; effectiveDate: EvidenceField|null; applicationDeadline: EvidenceField|null;
 policyChanges: EvidenceField|null; businesses: string[];
 prices: EnergyPrice[]; price: EnergyPrice|null;
 attachments: Array<{name:string;url:string}>; missing:string[]; issues:string[]; reviewRequested:boolean; reviewStatus:"not-needed"|"pending"|"reviewed"|"unavailable";
 disposition: EnergyDisposition; deadlineAt: string|null; comparable: boolean; comparisonKey:string|null;
}
export interface EnergyItem { id:string; title:string; summary:string|null; sourceName:string; sourceUrl:string; category:string|null;
 publishedAt:string|null; score:number|null; tags:string[]; data:EnergyData|null; demo:boolean }
export interface EnergyResponse { items:EnergyItem[]; total:number; page:number; pageCount:number; daily:EnergyItem[];
 freshness:string; refreshAt?:string|null; demo:boolean; filters:{region:string;business:string;category:string;stage:string;deadline:string;q:string;view:"items"|"candidates"} }
