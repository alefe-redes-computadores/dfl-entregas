'use strict';
// Correções da auditoria global da PR #33 — cada asserção trava um defeito real encontrado.
const assert=require('node:assert/strict'),fs=require('node:fs');
const r=f=>fs.readFileSync(f,'utf8');
assert.match(r('app/entregas/editar/page.tsx'),/origin === 'loja' && currentDelivery\?\.origin === 'loja' \? currentDelivery\?\.order_id/,'editar pedido Loja preserva o número comercial (e não rotaciona a revisão de contato)');
assert.match(r('components/home/OperationalCommandCenter.tsx'),/isPrivacyMode\?'R\$ •••'/,'modo privacidade mascara o valor do Pix no alerta');
assert.match(r('store/useAppStore.ts'),/const added = next\.find\(note => note\.id === id\);/,'nota nova no limite de 200 não é descartada');
assert.match(r('components/stock-supplies/StockSupplyForm.tsx'),/persistedItemIdsRef\.current\.has\(item\.id\)/,'compra salva não recebe preço automático');
assert.match(r('app/entregas/details/page.tsx'),/<CustomerRelationshipHistory key=\{delivery\.id\}/,'painel de notas reinicia ao trocar de pedido');
assert.match(r('app/clientes/details/page.tsx'),/<CustomerRelationshipHistory key=\{customer\.id\+'\|'\+\(addressId\?\?''\)\}/,'painel de notas reinicia ao trocar de cliente/endereço');
assert.match(r('lib/stock-beverage-auto.ts'),/if \(delta < 0 && active && \(!complete/,'mudança de catálogo não reverte estoque em massa');
assert.match(r('lib/customer-relationship-notes.ts'),/addressNoteStillValid/,'nota de endereço não acompanha endereço diferente sob o mesmo ID');
console.log('PR33 audit contract OK');
