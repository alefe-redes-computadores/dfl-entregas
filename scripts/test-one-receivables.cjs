'use strict';
// EF02/EF03/EF08/EF13/EF14: baixa na conclusão, receber depois, limite, previsão e lembrete. Dados sintéticos.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.join(__dirname, '..');
const cache = {};
function load(file) {
  if (cache[file]) return cache[file];
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: 1, target: 99 } }).outputText;
  const module = { exports: {} };
  const local = { '@/lib/delivery-finance': 'lib/delivery-finance.ts', '@/lib/delivery-attempts': 'lib/delivery-attempts.ts', '@/lib/customer-relationship-score': 'lib/customer-relationship-score.ts' };
  new Function('exports', 'require', 'module', code)(module.exports, name => local[name] ? load(local[name]) : {}, module);
  return (cache[file] = module.exports);
}
const finance = load('lib/delivery-finance.ts'), r = load('lib/operation/receivables.ts');
const base = { id: 'd1', customer_id: 'c1', order_id: '1042', value: 110, payment_method: 'dinheiro', is_paid: false, fulfillment_mode: 'delivery', completed: false, created_at: '2026-12-23T23:00:00Z' };

// F05/F06: conclusão operacional não quita dinheiro nem forma não confirmada; Pix na entrega preserva baixa bilateral.
for (const method of ['dinheiro', 'cartao', null]) {
  assert.equal(finance.completionReceiptPatch({ ...base, payment_method: method }, 'T'), null, String(method));
}
assert.deepEqual(finance.completionReceiptPatch({ ...base, payment_method: 'pix' }, 'T'), { is_paid: true, payment_state: 'paid', completion_receipt_at: 'T' }, 'pix');
assert.equal(finance.completionReceiptPatch({ ...base, is_paid: true }, 'T'), null, 'confirmação anterior preservada');
assert.equal(finance.completionReceiptPatch({ ...base, receipt_authority: 'platform' }, 'T'), null);
assert.equal(finance.completionReceiptPatch({ ...base, fulfillment_mode: 'external_delivery' }, 'T'), null);
// Dinheiro da porta continua pendente até confirmação humana explícita; Pix na entrega mantém baixa bilateral.
const doneCash = { ...base, completed: true, ...finance.completionReceiptPatch(base, 'T') };
assert.equal(finance.deriveDeliveryPaymentState(doneCash), 'collect_on_delivery');
assert.equal(finance.courierCustodyState(doneCash), 'collect_on_delivery');
assert.equal(finance.hasDirectPaymentPending(doneCash), true);
const pixBase = { ...base, payment_method: 'pix' };
const donePix = { ...pixBase, completed: true, ...finance.completionReceiptPatch(pixBase, 'T') };
assert.equal(finance.deriveDeliveryPaymentState(donePix), 'paid');
assert.equal(finance.courierCustodyState(donePix), 'pending');
assert.equal(finance.hasDirectPaymentPending(donePix), false);
assert.equal(finance.courierCustodyState({ ...base, is_paid: true }), 'paid', 'confirmação explícita não passa pelo entregador');

// EF03: receber depois não é pendência de porta nem dinheiro com o entregador.
const customer = { id: 'c1', name: 'Cliente Sintético', receivable_authority: { allowed: true, limit_cents: 30000, reminders: true, reminder_interval_days: 2 } };
assert.equal(r.canReceiveLater(customer, base), true);
assert.equal(r.canReceiveLater({ ...customer, receivable_authority: undefined }, base), false, 'desligado por padrão');
assert.equal(r.canReceiveLater(customer, { ...base, customer_id: 'outro' }), false, 'nunca propaga');
assert.equal(r.canReceiveLater({ ...customer, merged_into: 'x' }, base), false);
const later = { ...base, completed: true, payment_state: 'pending', deferred_payment: r.newDeferredPayment('c1', 'owner', 'T') };
assert.equal(finance.completionReceiptPatch(later, 'T'), null);
assert.equal(finance.courierCustodyState(later), 'pending');
assert.equal(finance.hasDirectPaymentPending(later), false);
assert.equal(finance.deliveryPaymentStateLabel(later), 'Receber depois');

// Parcial, repetição idempotente, excesso recusado, quitação.
const part = r.applyReceipt(later, { id: 'a', cents: 4000, at: 'T2', actor_uid: 'owner' });
const partial = { ...later, ...part };
assert.equal(r.balanceCents(partial), 7000);
assert.equal(partial.is_paid, false);
assert.equal(r.applyReceipt(partial, { id: 'a', cents: 4000, at: 'T3', actor_uid: 'owner' }), null);
assert.throws(() => r.applyReceipt(partial, { id: 'b', cents: 7001, at: 'T', actor_uid: 'o' }));
const settled = { ...partial, ...r.applyReceipt(partial, { id: 'b', cents: 7000, at: 'T4', actor_uid: 'o' }) };
assert.equal(settled.is_paid, true);
assert.equal(finance.courierCustodyState(settled), 'paid', 'recebido pela loja depois: nada com o entregador');

// Extrato por mês da venda, próximo recebimento, rateio do mais antigo e resumo limpo.
const older = { ...later, id: 'd0', order_id: '0986', value: 42, created_at: '2026-11-28T23:00:00Z' };
const newest = { ...later, id: 'd2', order_id: '1086', value: 85, created_at: '2026-12-26T23:00:00Z' };
const dated = { ...later, deferred_payment: { ...later.deferred_payment, due_date: '2027-01-07' } };
const all = [older, dated, newest];
const statement = r.customerStatement('c1', all);
assert.deepEqual(statement.months.map(m => [m.label, m.totalCents]), [['Dezembro de 2026', 19500], ['Novembro de 2026', 4200]]);
assert.equal(statement.totalCents, 23700);
assert.deepEqual(statement.nextDue, { date: '2027-01-07', cents: 11000 });
assert.deepEqual(r.allocateReceipt([newest, older], 5000), [{ id: 'd0', cents: 4200 }, { id: 'd2', cents: 800 }]);
assert.throws(() => r.allocateReceipt([older], 4201));
const text = r.statementShareText(customer.name, statement);
assert.match(text, /Total em aberto: R\$\s237,00/);
assert.doesNotMatch(text, /limite|autoriz|interno|c1|d0/i);

// EF13: limite só na concessão; saldo atual + novo pedido.
const next = { ...base, id: 'n', value: 140 };
assert.deepEqual(r.limitCheck(customer, next, [older, dated, newest, next]), { limitCents: 30000, balanceCents: 23700, orderCents: 14000, newBalanceCents: 37700, overCents: 7700 });
assert.equal(r.limitCheck({ ...customer, receivable_authority: { allowed: true, limit_cents: null } }, next, all), null);

// EF14: lembrete só quando cabe; nunca antes do vencimento, quitado ou desligado.
assert.equal(r.reminderPlan(customer, dated, '2027-01-06'), null);
assert.ok(r.reminderPlan(customer, dated, '2027-01-07').key.includes('2027-01-07'));
assert.equal(r.reminderPlan(customer, dated, '2027-01-08'), null);
assert.ok(r.reminderPlan(customer, dated, '2027-01-09'));
assert.equal(r.reminderPlan(customer, dated, '2027-01-09', 3), null);
assert.equal(r.reminderPlan(customer, newest, '2027-01-09'), null, 'sem data combinada');
assert.equal(r.reminderPlan(customer, { ...dated, ...settled, deferred_payment: settled.deferred_payment }, '2027-01-09'), null);

// EF09/EF18: contrato só Empresa, em centavos, com chave estável.
const contract = r.financeReceivableContract({ ...dated, ...part, deferred_payment: { ...part.deferred_payment, due_date: '2027-01-07' } });
assert.equal(contract.context, 'business');
assert.deepEqual([contract.original_cents, contract.balance_cents, contract.state, contract.due_date], [11000, 7000, 'partial', '2027-01-07']);
assert.equal(contract.idempotency_key, 'dfl-entregas:receivable:d1');

// EF15: pontualidade soma, atraso comprovado reduz, pendência no prazo ou sem data não conta.
const scoring = load('lib/customer-relationship-score.ts');
const sale = { ...base, completed: true, created_at: '2026-12-01T12:00:00Z' };
const agreement = (id, due, receipts, paid) => ({ ...sale, id, is_paid: paid, deferred_payment: { at: 'T', actor_uid: 'o', customer_id: 'c1', due_date: due, receipts } });
const receipt = at => [{ id: 'x', cents: 11000, at, actor_uid: 'o' }];
const now = new Date('2026-12-20T12:00:00Z');
const onTime = scoring.customerRelationshipScore([agreement('a', '2026-12-10', receipt('2026-12-09T12:00:00Z'), true)], now);
const late = scoring.customerRelationshipScore([agreement('a', '2026-12-05', receipt('2026-12-09T12:00:00Z'), true)], now);
const open = scoring.customerRelationshipScore([agreement('a', '2027-01-07', [], false)], now);
const undated = scoring.customerRelationshipScore([agreement('a', null, [], false)], now);
assert.deepEqual([onTime.agreements, late.agreements, open.agreements, undated.agreements], [{ onTime: 1, late: 0 }, { onTime: 0, late: 1 }, { onTime: 0, late: 0 }, { onTime: 0, late: 0 }]);
assert.ok(onTime.score > open.score && late.score < open.score && open.score === undated.score);

// "O que o Ligeiro identificou": só com registro.
const findings = load('lib/customer-relationship-findings.ts');
const weekend = ['2026-11-27', '2026-11-28', '2026-12-04', '2026-12-05', '2026-12-11'].map((day, i) => ({ ...sale, id: 'w' + i, created_at: day + 'T23:00:00Z', site_order_items: i < 3 ? [{ name: 'Combo Família' }] : [] }));
assert.deepEqual(findings.relationshipFindings(weekend, now).map(item => item.kind), ['frequency', 'preference']);
assert.equal(findings.relationshipHeadline(weekend, now).title, 'Cliente recorrente');
assert.deepEqual(findings.relationshipFindings([sale], now), [], 'um pedido não vira hábito');
assert.equal(findings.relationshipHeadline([], now).title, 'Em formação');

// EF05: nada privado sai para Site, Bão ou BOT.
for (const dir of ['lib/integration', 'app/api']) {
  for (const file of fs.readdirSync(path.join(root, dir), { recursive: true }).filter(f => /\.tsx?$/.test(f))) {
    const source = fs.readFileSync(path.join(root, dir, file), 'utf8');
    assert.doesNotMatch(source, /receivable_authority|limit_cents|limit_override|due_date\b.*deferred|financeReceivableContract|reminderPlan/, dir + '/' + file);
  }
}
console.log('OK baixa na conclusão, receber depois, limite, previsão e privacidade');
