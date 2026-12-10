import type {StockSupply,StockProduct} from '@/types';
import {roundStockQuantity} from '@/lib/stock-precision';
import {structuredFreight} from '@/lib/operation/stock-freight';
import {receiptDocumentConsistent} from '@/lib/operation/purchase-receipt';
export function reviewPurchaseIntegration(supply:StockSupply,products:ReadonlyMap<string,StockProduct>){
 const seen=new Set<string>();
 const rows=supply.items.map(item=>{
  const product=item.stock_product_id?products.get(item.stock_product_id):undefined;
  const linked=Boolean(product&&product.unit===item.unit);
  const issue=!item.id||seen.has(item.id)?'Identificação duplicada ou ausente':!linked?'Vínculo ou unidade precisa de revisão':!Number.isFinite(item.quantity)||item.quantity<=0||roundStockQuantity(item.quantity)<=0?'Quantidade inválida':'';
  seen.add(item.id);
  return {id:item.id,name:item.name,linked,issue,priceKnown:typeof item.total_price==='number'&&Number.isFinite(item.total_price)&&item.total_price>=0};
 });
 const freightPending=structuredFreight(supply)&&!supply.freight_posted_at;
 const receiptMismatch=!receiptDocumentConsistent(supply);
 const productsTotal=rows.every(r=>r.priceKnown)?Math.round(supply.items.reduce((sum,i)=>sum+(i.total_price??0),0)*100)/100:null;
 const amounts=[supply.products_amount,supply.transport_amount??0,supply.other_costs??0,supply.total_amount];
 const financialMismatch=amounts.some(v=>!Number.isFinite(v)||v<0)||Math.abs(Math.round((amounts[0]+amounts[1]+amounts[2])*100)-Math.round(amounts[3]*100))>1||(productsTotal!==null&&Math.abs(Math.round(productsTotal*100)-Math.round(amounts[0]*100))>1);
 return {rows,linked:rows.filter(r=>r.linked).length,issues:rows.filter(r=>r.issue),unknownPrices:rows.filter(r=>!r.priceKnown).length,freightPending,financialMismatch,receiptMismatch,ready:supply.status==='recebido'&&!supply.stock_integrated_at&&!supply.stock_reversed_at&&rows.length>0&&rows.every(r=>!r.issue)&&!freightPending&&!receiptMismatch};
}
