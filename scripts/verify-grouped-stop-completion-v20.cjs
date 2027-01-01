const fs = require('fs');

const source = fs.readFileSync('components/home/DeliveryCard.tsx', 'utf8');
let failed = 0;

function check(label, condition) {
  if (condition) console.log(`OK: ${label}`);
  else {
    failed += 1;
    console.error(`ERRO: ${label}`);
  }
}

check('baixa usa entregas pendentes ativas e exclui cancelamentos', source.includes('const targets = pendingOperationalStopDeliveries(groupedDeliveries)') && fs.readFileSync('lib/delivery-stop-pending.ts','utf8').includes('!isCancelledSiteDelivery(item)'));
check('códigos são separados por id da entrega', source.includes('groupedCodeDrafts[item.id]'));
check('cliente correto é consultado para cada pedido', source.includes('getCustomerById(item.customer_id)'));
check('cada entrega é persistida individualmente', source.includes('await updateDelivery(item.id, updatePayload)'));
check('modal lista um campo por pedido com código', source.includes('groupedCodeDeliveries.map((item, index)'));
check('finalização agrupada exige todos os códigos', source.includes('groupedCodeDeliveries.some((item)'));
check('parada permanece identificada como uma parada física', source.includes("'entrega':'entregas'} · 1 parada física"));
check('falha parcial informa exatamente quem ficou pendente', source.includes('pendingLabels.map((label,index)') && source.includes('failureReasons.get(failed[index].id)') && source.includes('feedbackWithDetails(\'error\'') && source.includes('batchCompletionFeedback(targets.length,completedIds.size)'));
check('fluxos unitário e agrupado permitem finalizar sem código', !source.includes("!groupedCodeMode && <button") && source.includes("Finalizar ${pendingGroupedDeliveries.length} ${pendingGroupedDeliveries.length===1?'entrega':'entregas'} sem código"));
check('nenhum listener ou polling foi introduzido', !/onSnapshot|setInterval/.test(source));

if (failed) {
  console.error(`\nV20 BAIXA AGRUPADA: ${failed} contrato(s) falharam.`);
  process.exit(1);
}

console.log('\nV20 BAIXA AGRUPADA: contratos OK');
