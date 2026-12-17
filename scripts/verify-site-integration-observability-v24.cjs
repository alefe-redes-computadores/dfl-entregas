const fs = require('node:fs');
const read = (file) => fs.readFileSync(file, 'utf8');
let failed = 0;
const check = (label, value) => value ? console.log(`OK: ${label}`) : (console.error(`ERRO: ${label}`), failed++);

const store = read('store/useAppStore.ts');
const header = read('components/layout/Header.tsx');
const nav = read('components/layout/BottomNav.tsx');
const details = read('app/entregas/details/page.tsx');
const diagnostics = read('app/mais/diagnostico/page.tsx');
const api = read('app/api/integration/diagnostics/route.ts');
const outbox = read('lib/integration/server/reverseOutboxRepository.ts');

const syncPresentation = read('lib/operation/sync-presentation.ts');
check('cabecalho exibe atualizacao relativa', header.includes('syncPresentation({') && header.includes('syncView.label') && header.includes('latestSyncDiagnostic') && syncPresentation.includes("'Atualizado há '+Math.floor(elapsed/60_000)+' min'"));
check('badge operacional nasce das entregas sincronizadas; avisos continuam deduplicados', store.includes('markUnreadSiteOrders(newSiteOrders.map') && nav.includes('siteInboxProjection(deliveries).total'));
check('abrir painel reconhece pedidos do Site', read('components/store/SiteAdminHub.tsx').includes('acknowledgeSiteOrders'));
check('ficha preserva os marcos de integração e a cronologia real sem duplicar linhas', ['received','accepted','prep','ready','route','done'].every(stage=>details.includes("recordHistory('"+stage+"'")) && details.includes('chronologicalHistory') && details.includes('Linha do tempo do pedido') && details.includes('a.at.getTime()-b.at.getTime()') && details.includes('delivery.site_order_timeline') && details.includes('delivery.site_payment_confirmed_at'));
check('divergencia usa somente a fila remota real', !store.includes('siteCompletionDivergences(mergedDeliveries)') && diagnostics.includes('recovery.stats'));
check('diagnostico remoto exige usuario autorizado', api.includes('verifyIdToken(header.slice(7), true)') && api.includes('isSuperadminUid(decoded.uid)') && !api.includes('configured.includes(email)'));
check('reprocessamento e dirigido por eventId', api.includes('drainReverseIntegrationEventIds([eventId]'));
check('dead letter so e liberada por opcao explicita', outbox.includes('allowDeadLetter?: boolean') && api.includes('allowDeadLetter: true'));
check('diagnostico remoto nao usa polling/listener', !diagnostics.includes('setInterval(') && !diagnostics.includes('onSnapshot('));
check('contador de leitura e duracao continuam visiveis', diagnostics.includes('totalDocuments') && diagnostics.includes('durationMs'));

if (failed) {
  console.error(`\nV24 OBSERVABILIDADE: ${failed} contrato(s) falharam.`);
  process.exit(1);
}
console.log('\nV24 SITE + ENTREGAS OBSERVAVEL: CONTRATOS OK');
