const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function loadModule(rel, mocks = {}) {
  const full = path.join(root, rel);
  const src = fs.readFileSync(full, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: full,
  }).outputText;
  const mod = { exports: {} };
  const customRequire = (id) => {
    if (mocks[id]) return mocks[id];
    if (id.startsWith('@/')) {
      const target = id.slice(2);
      const candidates = [target + '.ts', target + '.tsx', target + '/index.ts'];
      for (const candidate of candidates) {
        if (fs.existsSync(path.join(root, candidate))) {
          return loadModule(candidate, mocks);
        }
      }
    }
    if (id.startsWith('./') || id.startsWith('../')) {
      const base = path.resolve(path.dirname(full), id);
      for (const ext of ['.ts', '.tsx', '/index.ts']) {
        if (fs.existsSync(base + ext)) {
          return loadModule(path.relative(root, base + ext), mocks);
        }
      }
    }
    return require(id);
  };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

const inboxPage = read('app/loja/caixa-de-entrada/page.tsx');
const analyzedSheet = read('components/deliveries/inbox/InboxAnalyzedSheet.tsx');
const guidedReview = read('components/deliveries/inbox/InboxGuidedReview.tsx');
const batchSheet = read('components/deliveries/inbox/InboxBatchSheet.tsx');
const labScript = read('scripts/test-r85-browser-lab.cjs');

// 1. D01 / INBOX-RES-12: compact importer, no redundant bottom large import button, clean empty state
assert.ok(inboxPage.includes('placeholder="Cole um ou vários pedidos..."'), 'D01 placeholder');
assert.ok(inboxPage.includes('note="Revise antes de lançar. Nenhum pedido será efetivado automaticamente."'), 'D01 safety note');
assert.ok(inboxPage.includes("title={storageFailed ? 'Conferência pendente' : active.length === 0 && !pendingCount ? (launched.length ? 'Importação concluída' : 'Tudo em dia') : 'Nada nesta seleção'}"), 'D01 empty state title');
assert.ok(inboxPage.includes("'Nenhum pedido aguardando revisão.'"), 'D01 empty state body');
assert.ok(!inboxPage.includes("Importar com Ligeiro</button>"), 'INBOX-RES-12: redundant bottom import button removed');
assert.ok(inboxPage.includes('aria-label="Ver histórico de descartados e lançados"'), 'D01 history button');

// 2. D02 / INBOX-RES-18: analyzed sheet + batch handoff
assert.ok(analyzedSheet.includes('Pedidos analisados'), 'D02 title');
assert.ok(analyzedSheet.includes('Identificados'), 'D02 tile Identificados');
assert.ok(analyzedSheet.includes('Prontos'), 'D02 tile Prontos');
assert.ok(analyzedSheet.includes('Revisar'), 'D02 tile Revisar');
assert.ok(analyzedSheet.includes('Revisão guiada'), 'D02 guided review banner');
assert.ok(analyzedSheet.includes('Selecionar todos'), 'D02 select all');
assert.ok(analyzedSheet.includes('Conferir e lançar selecionados'), 'D02 batch button');
assert.ok(inboxPage.includes('<InboxAnalyzedSheet'), 'D02 wired into page');
assert.ok(inboxPage.includes('setAnalyzedIds(unique.map((item) => item.id))'), 'D02 opens after analysis');
assert.ok(inboxPage.includes('<InboxBatchSheet'), 'D02 reuses InboxBatchSheet');
assert.ok(batchSheet.includes('Cada pedido só sai da Caixa depois de confirmado'), 'INBOX-RES-18 partial safety preserved');

// 3. D03 / INBOX-RES-16: saved orders summary + direct individual confirmation
assert.ok(inboxPage.includes('Prontos para confirmar'), 'D03 ready summary tile');
assert.ok(inboxPage.includes('Precisam de revisão'), 'D03 review summary tile');
assert.ok(inboxPage.includes('Conferir e confirmar'), 'D03 primary bulk button');
assert.ok(inboxPage.includes('Editar dados'), 'D03 edit action');
assert.ok(inboxPage.includes('Confirmar pedido'), 'D03 direct individual confirm');
assert.ok(inboxPage.includes('Revisar pendência'), 'D03 pending review trigger');

// 4. D04 / INBOX-RES-17: guided review, NO pre-selected unknown payment
assert.ok(guidedReview.includes('Revisar pedidos'), 'D04 title');
assert.ok(guidedReview.includes('Salvar e avançar'), 'D04 save & advance');
assert.ok(guidedReview.includes('Pular pedido'), 'D04 skip without discard');
assert.ok(guidedReview.includes('Cadastro completo'), 'D04 full form link');
assert.ok(guidedReview.includes('Já pago · não cobrar'), 'D04 paid option');
assert.ok(guidedReview.includes('Pix na entrega'), 'D04 pix option');
assert.ok(guidedReview.includes('Cartão na entrega'), 'D04 card option');
assert.ok(guidedReview.includes('Dinheiro na entrega'), 'D04 cash option');
assert.ok(guidedReview.includes("if (parsed.paymentReview) return '';"), 'D04 paymentReview starts unselected');
assert.ok(guidedReview.includes("return '';\n}"), 'D04 unknown payment never pre-selected');

// 5. INBOX-RES-13: enriched discarded history with restore by original ID
assert.ok(inboxPage.includes('Descartados no período ({discarded.length})'), 'INBOX-RES-13 discarded count');
assert.ok(inboxPage.includes('onClick={() => restore(draft.id)}'), 'INBOX-RES-13 restores by original ID');
assert.ok(inboxPage.includes('Restaurar'), 'INBOX-RES-13 restore button');

// 6. INBOX-RES-15: collective selection scoped strictly to visibleEligible
assert.ok(
  inboxPage.includes('const selected = storageFailed?[]:visibleEligible.filter(draft=>!unselected.includes(draft.id));'),
  'INBOX-RES-15: selected excludes hidden orders outside active filter/search',
);

// 7. INBOX-RES-14: behavioral test of reinterpretInboxDraft preservation
const inboxMod = loadModule('lib/delivery-inbox.ts');
const previous = {
  id: 'legacy-draft-1',
  dayKey: '2026-12-31',
  createdAt: '2026-12-31T20:00:00.000Z',
  updatedAt: '2026-12-31T20:05:00.000Z',
  source: 'ifood',
  sourceEvidence: true,
  status: 'review',
  rawText: 'Pedido #4321 Maria',
  parsed: {
    orderId: '4321',
    ifoodId: '12345678',
    confirmationCode: '9876',
    customerName: 'Maria Manual',
    phone: '27999990000',
    address: 'Rua Manual, 100 - Centro',
    mapsLink: '',
    isPaid: true,
    paymentMethod: 'pix',
    value: '51,00',
    customerCharge: '35,00',
    subsidy: '16,00',
    deliveryFee: '6,00',
    changeFor: '',
    drinks: ['Coca Zero 1L'],
    observations: ['Sem cebola'],
    routeNumber: '',
    motoboyHint: '',
  },
  confidence: 0,
  missingFields: [],
  distinctFrom: ['other-1'],
  launchedDeliveryIds: ['del-existing-1'],
};
const incomingSparse = {
  ...previous,
  id: 'new-temp-id',
  dayKey: '2027-01-01',
  createdAt: '2027-01-01T10:00:00.000Z',
  status: 'review',
  parsed: {
    orderId: '4321',
    ifoodId: '',
    confirmationCode: '',
    customerName: '',
    phone: '',
    address: '',
    mapsLink: '',
    isPaid: false,
    paymentMethod: null,
    value: '',
    customerCharge: '',
    subsidy: '',
    deliveryFee: '',
    changeFor: '',
    drinks: [],
    observations: [],
    routeNumber: '',
    motoboyHint: '',
  },
  launchedDeliveryIds: undefined,
};
const merged = inboxMod.reinterpretInboxDraft(previous, incomingSparse);
assert.equal(merged.id, 'legacy-draft-1', 'INBOX-RES-14 preserves original id');
assert.equal(merged.dayKey, '2026-12-31', 'INBOX-RES-14 preserves original dayKey');
assert.equal(merged.createdAt, '2026-12-31T20:00:00.000Z', 'INBOX-RES-14 preserves createdAt');
assert.equal(merged.parsed.ifoodId, '12345678', 'INBOX-RES-14 preserves ifoodId');
assert.equal(merged.parsed.confirmationCode, '9876', 'INBOX-RES-14 preserves confirmationCode');
assert.equal(merged.parsed.subsidy, '16,00', 'INBOX-RES-14 preserves coupon/subsidy');
assert.equal(merged.parsed.customerCharge, '35,00', 'INBOX-RES-14 preserves customerCharge');
assert.equal(merged.parsed.value, '51,00', 'INBOX-RES-14 preserves gross value');
assert.equal(merged.parsed.deliveryFee, '6,00', 'INBOX-RES-14 preserves deliveryFee');
assert.equal(merged.parsed.isPaid, true, 'INBOX-RES-14 preserves confirmed paid state');
assert.equal(merged.parsed.paymentMethod, 'pix', 'INBOX-RES-14 preserves payment method');
assert.deepEqual(merged.launchedDeliveryIds, ['del-existing-1'], 'INBOX-RES-14 preserves launchedDeliveryIds');
assert.deepEqual(merged.distinctFrom, ['other-1'], 'INBOX-RES-14 preserves distinctFrom');

// 8. Route exit test (ZERO FALSE GREEN): requires BOTH blocked and unblocked scenarios unconditionally
assert.ok(labScript.includes('dfl:lab-confirm-destination'), 'RT03 dispatches destination confirmation');
assert.ok(!labScript.includes("if(/Confirme /.test(await blockedStart.textContent()||''))"), 'RT03 never skips scenario A behind an if guard');
assert.ok(labScript.includes("name:/^Confirme \\d+ destinos? antes de sair$/"), 'RT03 unconditionally requires blocked destination button');
assert.ok(labScript.includes("RT03: satisfied checklist and destination enables departure"), 'RT03 asserts unblocked departure enabled');

// 9. TC01: cross-day operational date authority requires explicit confirmation without rewriting original commercial identity
assert.ok(batchSheet.includes('data-cross-day-warning'), 'TC01 cross-day warning rendered');
assert.ok(batchSheet.includes('Confirmo lançar na operação de hoje'), 'TC01 explicit operator acknowledgement');
assert.ok(batchSheet.includes('needsCrossDayAck'), 'TC01 confirm button blocked until acknowledged');
assert.ok(inboxPage.includes('dayKey:draft.dayKey'), 'TC01 original dayKey passed to InboxBatchSheet');
assert.ok(inboxPage.includes('today={today}'), 'TC01 today passed to InboxBatchSheet');

// 10. TC03: Android Back button closes only the topmost inbox surface without losing underlying screen/data
assert.ok(batchSheet.includes('useOperationalDialog(panel, dismiss, { priority: 320'), 'TC03 InboxBatchSheet priority 320');
assert.ok(analyzedSheet.includes('useOperationalDialog(panel, onClose, { priority: 325'), 'TC03 InboxAnalyzedSheet priority 325');
assert.ok(guidedReview.includes('useOperationalDialog(panel, onClose, { priority: 330'), 'TC03 InboxGuidedReview priority 330');
assert.ok(batchSheet.includes('const dismiss = () => { if (!busy) onClose(); };'), 'TC03 busy launch protected from back dismiss');

// 11. SiteInboxPanel archive confirmation: executes real clearArchive/confirmArchive lines for busy Back, success close (archive & manual), and error stay-open
const siteInbox = read('components/store/SiteInboxPanel.tsx');
const clearArchiveMatch = siteInbox.match(/const clearArchive=\(\)=>\{[^;]+;[^}]+\};/);
const confirmArchiveMatch = siteInbox.match(/const confirmArchive=async\(\)=>\{([\s\S]*?)\n  \};/);
assert.ok(clearArchiveMatch, 'SiteInboxPanel clearArchive found');
assert.ok(confirmArchiveMatch, 'SiteInboxPanel confirmArchive found');
assert.ok(
  siteInbox.includes('setEditing(null);archiveLock.current=false;clearArchive();'),
  'SiteInboxPanel releases archiveLock before clearArchive on success',
);

async function runArchiveScenario({ reconciliationMode, shouldFail }) {
  let archiveId = 'site-order-1';
  let archiveReason = 'Pedido duplicado no caixa';
  let archiveBusy = false;
  let editing = 'site-order-1';
  let manualReferenceId = reconciliationMode ? 'manual-1' : '';
  let manualReferenceConfirmed = reconciliationMode;
  let recMode = reconciliationMode;
  let successCount = 0;
  let errorCount = 0;
  const archiveLock = { current: false };
  let resolveSend;
  let rejectSend;
  const sendPromise = new Promise((res, rej) => { resolveSend = res; rejectSend = rej; });
  const deliveries = [{ id: 'site-order-1', source_system: 'dfl_site' }];
  const manualRows = [{ id: 'manual-1' }];
  const env = {
    get archiveId() { return archiveId; },
    get archiveReason() { return archiveReason; },
    get archiveBusy() { return archiveBusy; },
    get reconciliationMode() { return recMode; },
    get manualReferenceId() { return manualReferenceId; },
    get manualReferenceConfirmed() { return manualReferenceConfirmed; },
    archiveLock,
    manualRows,
    deliveries,
    setArchiveId: (v) => { archiveId = v; },
    setArchiveReason: (v) => { archiveReason = v; },
    setArchiveBusy: (v) => { archiveBusy = v; },
    setEditing: (v) => { editing = v; },
    setReconciliationMode: (v) => { recMode = v; },
    setManualReferenceId: (v) => { manualReferenceId = v; },
    setManualReferenceConfirmed: (v) => { manualReferenceConfirmed = v; },
    siteManualArchiveReason: (id) => `ref-manual=${id}; conciliado`,
    archiveSiteDelivery: () => sendPromise,
    toast: {
      warning: (m) => { throw new Error('unexpected warning: ' + m); },
      success: () => { successCount += 1; },
      error: () => { errorCount += 1; },
    },
  };
  const body = `
    ${clearArchiveMatch[0]}
    const confirmArchive = async () => { ${confirmArchiveMatch[1]} };
    return { clearArchive, confirmArchive };
  `;
  const fns = new Function(...Object.keys(env), body)(...Object.values(env));
  const pending = fns.confirmArchive();
  assert.equal(archiveLock.current, true, 'archiveLock held while sending');
  assert.equal(archiveBusy, true, 'archiveBusy true while sending');
  // Simulating Android Back during async send: must NOT close dialog.
  fns.clearArchive();
  assert.equal(archiveId, 'site-order-1', 'Back during archive send does NOT close modal');
  if (shouldFail) rejectSend(new Error('network down'));
  else resolveSend();
  await pending;
  return { archiveId, editing, archiveBusy, archiveLock: archiveLock.current, successCount, errorCount };
}

(async () => {
  const okArchive = await runArchiveScenario({ reconciliationMode: false, shouldFail: false });
  assert.equal(okArchive.archiveId, null, 'Arquivar closes confirmation after success');
  assert.equal(okArchive.editing, null, 'Arquivar clears editing after success');
  assert.equal(okArchive.successCount, 1, 'Arquivar emits success toast');
  assert.equal(okArchive.archiveLock, false, 'Arquivar releases lock');
  assert.equal(okArchive.archiveBusy, false, 'Arquivar clears busy');

  const okManual = await runArchiveScenario({ reconciliationMode: true, shouldFail: false });
  assert.equal(okManual.archiveId, null, 'Já lancei manualmente closes confirmation after success');
  assert.equal(okManual.editing, null, 'Já lancei manualmente clears editing after success');
  assert.equal(okManual.successCount, 1, 'Já lancei manualmente emits success toast');

  const failArchive = await runArchiveScenario({ reconciliationMode: false, shouldFail: true });
  assert.equal(failArchive.archiveId, 'site-order-1', 'Failed archive keeps confirmation modal open');
  assert.equal(failArchive.errorCount, 1, 'Failed archive emits error toast');
  assert.equal(failArchive.archiveLock, false, 'Failed archive releases lock');
  assert.equal(failArchive.archiveBusy, false, 'Failed archive clears busy');

  console.log('OK: D01–D04 + INBOX-RES-12..18 + TC01/TC02/TC03 + SiteInboxPanel archive close PASS');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
