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
export const RECEIPT_DETAIL_BUDGET=950;
export const RECEIPT_DETAIL_SCALE=.8;
/** Linha longa (cliente com nome extenso) ocupa duas linhas em vez de ser cortada. */
export const RECEIPT_WRAP_CHARS=42;
export function receiptNeedsWrap(row:{type:string}):boolean{return 'meta' in row&&'line' in row&&String((row as {line?:unknown}).line||'').length>RECEIPT_WRAP_CHARS;}
export function receiptRowHeight(row:{type:string}):number{return row.type==='header'?52:'meta' in row?(receiptNeedsWrap(row)?108:76):46;}
export function receiptWrapTwo(line:string,fits:(value:string)=>boolean):[string,string]{const words=line.split(/\s+/);let first=words.shift()||'';while(words.length&&fits(first+' '+words[0]))first+=' '+words.shift();return [first,words.join(' ')];}
/** Forma de pagamento como se lê, nunca o código interno. */
export function receiptPaymentLabel(method?:string|null):string{const labels:Record<string,string>={dinheiro:'Dinheiro',pix:'Pix',cartao:'Cartão',cartao_credito:'Crédito',cartao_debito:'Débito'};return labels[String(method||'')]||'A conferir';}
export function receiptDetailHeight(rows:readonly {type:string}[]):number{
 const sum=rows.reduce((height,row)=>height+receiptRowHeight(row),0);
 if(rows.length>RECEIPT_PAGE_ROWS||sum>RECEIPT_DETAIL_BUDGET)throw Error('Página do comprovante excede limite seguro');
 return Math.max(235,100+sum);
}
export function receiptImagePages<T extends {type:string}>(rows:readonly T[]):T[][]{
 const pages:T[][]=[];let page:T[]=[],height=0;
 for(const row of rows){const cost=receiptRowHeight(row);
  if(page.length&&(height+cost>RECEIPT_DETAIL_BUDGET||page.length>=RECEIPT_PAGE_ROWS)){pages.push(page);page=[];height=0;}
  page.push(row);height+=cost;
 }
 if(page.length||!pages.length)pages.push(page);return pages;
}

/** Reject invalid/blank bitmaps before crossing the native share bridge. */
export function validatedReceiptPng(canvas:HTMLCanvasElement):string{
 try{
  const ctx=canvas.getContext('2d');
  if(!ctx||canvas.width<=0||canvas.height<=0||canvas.width*canvas.height>3000000)throw Error('Dimensões do comprovante inválidas');
  const stripe=ctx.getImageData(1,1,1,1).data,body=ctx.getImageData(1,Math.floor(canvas.height/2),1,1).data;
  if(stripe[3]!==255||body[3]!==255||Math.abs(stripe[1]-body[1])<30)throw Error('Imagem do comprovante sem conteúdo visual confirmado');
  const data=canvas.toDataURL('image/png');
  if(!data.startsWith('data:image/png;base64,')||data.length<200)throw Error('Imagem PNG vazia ou inválida');
  return data;
 }finally{canvas.width=0;canvas.height=0;}
}
export function receiptPngByteLength(dataUrl:string):number{
 const raw=dataUrl.split(',')[1]||'';
 return Math.floor(raw.length*3/4)-(raw.endsWith('==')?2:raw.endsWith('=')?1:0);
}
