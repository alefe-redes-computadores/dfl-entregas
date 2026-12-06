/** Pure presentation: never changes rates, cash authority or financial snapshots. */
export function receiptCounts(orders:number,visits:number,routes?:number){
 const parts=[orders+' '+(orders===1?'pedido':'pedidos')];
 if(visits!==orders)parts.push(visits+' '+(visits===1?'visita remunerável':'visitas remuneráveis'));
 if(routes!==undefined)parts.push(routes+' '+(routes===1?'rota':'rotas'));
 return parts.join(' · ');
}
export function receiptRouteHeading(label:string,orders:number,visits:number){return label.toUpperCase()+' · '+receiptCounts(orders,visits).toUpperCase();}
/** Keep each bitmap within 4096px and preserve every row. */
export const RECEIPT_PAGE_ROWS=72;
export const RECEIPT_DETAIL_BUDGET=2450;
export function receiptImagePages<T extends {type:string}>(rows:readonly T[]):T[][]{
 const pages:T[][]=[];let page:T[]=[],height=0;
 for(const row of rows){const cost=row.type==='header'?46:'meta' in row?52:40;
  if(page.length&&(height+cost>RECEIPT_DETAIL_BUDGET||page.length>=RECEIPT_PAGE_ROWS)){pages.push(page);page=[];height=0;}
  page.push(row);height+=cost;
 }
 if(page.length||!pages.length)pages.push(page);return pages;
}
