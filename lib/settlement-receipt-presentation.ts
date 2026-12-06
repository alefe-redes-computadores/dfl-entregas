/** Pure presentation: never changes rates, cash authority or financial snapshots. */
export function receiptCounts(orders:number,visits:number,routes?:number){
 const parts=[orders+' '+(orders===1?'pedido':'pedidos')];
 if(visits!==orders)parts.push(visits+' '+(visits===1?'visita remunerável':'visitas remuneráveis'));
 if(routes!==undefined)parts.push(routes+' '+(routes===1?'rota':'rotas'));
 return parts.join(' · ');
}
export function receiptRouteHeading(label:string,orders:number,visits:number){return label.toUpperCase()+' · '+receiptCounts(orders,visits).toUpperCase();}
export const RECEIPT_PAGE_ROWS=52;
