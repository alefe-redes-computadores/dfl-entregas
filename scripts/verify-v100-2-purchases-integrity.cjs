const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');
const form = read('components/stock-supplies/StockSupplyForm.tsx');
const create = read('app/abastecimentos/novo/page.tsx');
const edit = read('app/abastecimentos/editar/page.tsx');
const shop = read('components/stock-supplies/ShoppingSession.tsx');
assert.match(form,/submitInFlight\.current\) return;/,'compra trava duplo envio');
assert.match(form,/submitInFlight\.current = true;/);
assert.match(form,/finally\s*\{\s*submitInFlight\.current = false;/);
assert.match(form,/await onSubmit\(\{/);
assert(form.indexOf('await onSubmit({') < form.indexOf('removeStockSupplyDraft(draftKey);',form.indexOf('await onSubmit({')), 'rascunho só removido após sucesso');
assert.match(form,/writeStockSupplyDraft\(draftKey, formDraft\)/);
assert.match(form,/disabled=\{busy \|\| submitting \|\| revisionConflict\}/);
for(const [name,page] of [['nova',create],['editar',edit]]) {
  assert(page.indexOf('await operation;') < page.indexOf('router.replace(',page.indexOf('await operation;')), `${name}: navegação só após servidor confirmar`);
  assert.match(page,/throw error;/, `${name}: falha deve ser propagada ao formulário`);
}
assert.match(shop,/function defaultUnitPrice\(item: StockSupplyItem\)/);
assert.match(shop,/total \/ quantity/,'preço total nunca usado como unitário');
assert.match(shop,/useState<Draft>\(\(\) => emptyDraft\(supply.items\)\)/,'hidratação SSR segura');
assert.match(shop,/setDraft\(previous => sameSupply/,'revisões do mesmo pedido reconciliam os itens');
assert.match(shop,/readDraft\(supply.id, supply.items,uid\)/,'leitura local pós-hidratação para outro pedido');
assert.match(shop,/const safeRecord = \(value: unknown\)/,'JSON desconhecido é restringido antes da leitura');
assert.match(shop,/typeof prices\[item.id\] === 'string'/,'preço restaurado precisa ser texto');
assert.match(shop,/reconcileShoppingDraft\(items, safe, base.prices\)/,'recuperação reconcilia linhas alteradas');
assert.match(shop,/hydratedKey !== hydrationKey \|\| finishing/,'não sobrescrever rascunho ainda não hidratado');
assert.match(shop,/shoppingSupplySignature\(supply.items\)/,'item alterado possui assinatura de revisão');
assert.match(shop,/finishInFlight.current = true/,'não duplicar recebimento');
assert.match(shop,/completedSessionRef\.current === supply\.id/,'não restaurar rascunho após recebimento confirmado');
assert.match(shop,/completedSessionRef\.current = supply\.id/);
assert(shop.indexOf('await onFinish(items,supply.updated_at??null);')>=0&&shop.indexOf('await onFinish(items,supply.updated_at??null);') < shop.indexOf('window.localStorage.removeItem(storageKey(supply.id,uid))'), 'rascunho local só excluído após compra confirmada');
console.log('V100.2: compra, rascunho, preço unitário e hidratação — 20 contratos OK');

assert.match(form,/purchaseDraftAccountKey\(stockSupplyDraftKey\(initial\?\.id\),uid\)/);
assert.match(edit,/expectedRevision,\s*\);/);
assert.match(create,/reservePurchaseAttempt\(localStorage,attemptKey/);
