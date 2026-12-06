import type { StockSupplyUnit } from '@/types';
export function confirmedLooseRatio(base:StockSupplyUnit,ratio?:number):number|null {
 return (base==='pct'||base==='cx'||base==='fardo') && Number.isInteger(ratio) && Number(ratio)>=2 && Number(ratio)<=1000 ? Number(ratio):null;
}
export function contentFactor(base:StockSupplyUnit,content:StockSupplyUnit,ratio?:number):number|null {
 if(base===content)return 1;
 if((base==='kg'&&content==='g')||(base==='l'&&content==='ml'))return 1000;
 if((base==='g'&&content==='kg')||(base==='ml'&&content==='l'))return .001;
 if(content==='un')return confirmedLooseRatio(base,ratio);
 return null;
}
export function contentToBase(value:number,base:StockSupplyUnit,content:StockSupplyUnit,ratio?:number):number {
 const factor=contentFactor(base,content,ratio);
 return factor!==null&&Number.isFinite(value)?value/factor:NaN;
}
export function baseToContent(value:number,base:StockSupplyUnit,content:StockSupplyUnit,ratio?:number):number {
 const factor=contentFactor(base,content,ratio);
 return factor!==null&&Number.isFinite(value)?value*factor:NaN;
}
export function physicalPurchaseContent(value:number,base:StockSupplyUnit,ratio?:number):string {
 const factor=confirmedLooseRatio(base,ratio);
 return factor===null?`${value.toLocaleString('pt-BR',{maximumFractionDigits:3})} ${base}`:`${(value*factor).toLocaleString('pt-BR',{maximumFractionDigits:3})} un · ${value.toLocaleString('pt-BR',{maximumFractionDigits:3})} ${base} base`;
}

/** Physical equivalence preview only. Quantities and historical ledger stay in
 * their original accounting unit; no implied historical package conversion. */
export function looseEquivalencePreview(base:StockSupplyUnit,ratio:number,quantities:{current:number;minimum:number;ideal:number;cost:number}) {
 const factor=confirmedLooseRatio(base,ratio);
 if(factor===null||!Object.values(quantities).every(n=>Number.isFinite(n)&&n>=0))return null;
 const {current,minimum,ideal,cost}=quantities;
 return {factor,currentUnits:current*factor,minimumUnits:minimum*factor,idealUnits:ideal*factor,unitCost:cost/factor,valuation:current*cost};
}
