const fs=require('fs');const assert=require('assert');const read=p=>fs.readFileSync(p,'utf8');
const supplier=read('components/stock-supplies/StockSupplierPicker.tsx');const product=read('components/stock-supplies/StockProductPicker.tsx');const queue=read('components/store/OperationalAttentionQueue.tsx');const stock=read('app/estoque/page.tsx');
for(const key of ['aria-modal="true"','max-h-[calc(100dvh-24px)]','overscroll-contain','createPortal(', 'env(safe-area-inset-bottom)','if(saving)return','const duplicate=suppliers.find','await add(item)'])assert(supplier.includes(key),`Supplier: ${key}`);
for(const key of ['aria-modal="true"','role="dialog"','!busy','aria-label="Buscar produto ativo para compra"','disabled={busy}'])assert(product.includes(key),`Product: ${key}`);
for(const key of ['overflow-x-auto','aria-pressed={effectiveFilter===kind}','ações encontradas','new Set(visible.map','focus-visible:outline'])assert(queue.includes(key),`Queue: ${key}`);
// Finalidade: a busca não compete com o resumo, e um resumo vazio não é renderizado (nem escondido por CSS).
const summary=stock.split('\n').find(line=>line.includes('aria-label="Resumo do estoque"'))||'';
assert(summary.includes('!query&&')&&summary.includes('active.length>0&&'),'Estoque: resumo some na busca e sem itens');
assert(!/\shidden=/.test(summary),'Estoque: nada escondido só para constar');
console.log('V92 FORMULÁRIOS, MODAIS E FILA MOBILE: CONTRATOS OK');
