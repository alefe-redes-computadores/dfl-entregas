import type {StockPurchaseCoverage} from '@/lib/stock-purchase-coverage';
/** Só itens que ainda precisam ser comprados são exportados. */
export function formatStockPurchaseNeedList(rows:readonly StockPurchaseCoverage[]):string {
 const useful=rows.filter(r=>r.state==='need'&&Number.isFinite(r.remaining)&&r.remaining>0);
 if(!useful.length)return 'Nenhuma falta pendente de compra.';
 const amount=(value:number)=>value.toLocaleString('pt-BR',{maximumFractionDigits:4});
 // Parte pedida só aparece quando existe; zero não informa nada.
 return ['🛒 *Faltas para comprar*','',...useful.map(r=>`• ${r.name}: *${amount(r.remaining)} ${r.unit}*${r.pending>0?` (faltam ${amount(r.missing)}; ${amount(r.pending)} já em pedido)`:''}`),'','_Confira embalagens antes de comprar._'].join('\n');
}
export function filterStockPurchaseCoverage(rows:readonly StockPurchaseCoverage[],search:string,mode:'all'|'need'|'covered'){
 const clean=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const query=clean(search.trim());
 return rows.filter(r=>(mode==='all'?r.state!=='ok':r.state===mode)&&(!query||clean(r.name).includes(query)));
}
