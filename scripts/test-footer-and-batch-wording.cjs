/** Com cupom, o destaque é o que o cliente paga e o total do pedido aparece à parte; lote com endereços diferentes não diz "uma entrega física". Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),read=f=>fs.readFileSync(f,'utf8');
const bar=read('components/deliveries/form/DeliveryTotalBar.tsx');
assert.ok(bar.includes("covered ? 'Cliente paga' : 'Total'")&&bar.includes('brl(total + covered.amount)')&&bar.includes('>{brl(total)}</strong>'),'destaque é a cobrança; o pedido soma o cupom só no texto');
for(const file of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx'])assert.match(read(file),/coverage=\{origin (===|!==) 'loja'/,file+': cupom só em plataforma');
assert.ok(read('components/deliveries/MultiOrderStopCards.tsx').includes("separateStops ? 'endereços diferentes viram paradas separadas'")&&read('app/entregas/nova/page.tsx').includes('separateStops={'),'lote informa paradas separadas');
console.log('Rodapé com cupom e texto do lote: corretos.');
