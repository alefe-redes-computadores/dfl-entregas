// SOMENTE LEITURA: baixas de Pix de pedido do Site sem confirmação correspondente. Não reenvia nem altera nada.
// Uso: ENTREGAS_SA=/caminho/entregas.json [SITE_SA=/caminho/site.json] node scripts/relatorio-pix-sem-confirmacao.cjs > relatorio.csv
const fs = require('fs');
const PRODUCTION = ['dfl-painel', 'da-familia-lanches'], HML = ['dfl-finance'];
const environmentOf = id => PRODUCTION.includes(id) ? 'PRODUCAO' : HML.includes(id) ? 'HML' : 'DESCONHECIDO';
const sitePaid = o => o.isPaid === true || o.pago === true || ['paid', 'pago', 'approved', 'aprovado', 'confirmed', 'confirmado']
  .includes(String(o.paymentStatus || o.statusPagamento || '').trim().toLowerCase());

// Evento existir não é ACK: só 'sent' foi aceito pelo destino, e nem isso prova o estado no Site.
const situation = events => {
  if (!events.length) return 'sem_evento';
  const has = list => events.some(e => list.includes(e.status));
  if (has(['sent'])) return 'enviado_sem_conferir_no_site';
  if (has(['pending', 'processing'])) return 'pendente';
  if (has(['failed', 'dead_letter'])) return 'falha';
  return 'desconhecido';
};
function assertSameEnvironment(entregas, site) {
  if (entregas === 'DESCONHECIDO' || (site !== undefined && site !== entregas)) throw new Error('Credenciais de ambientes diferentes ou desconhecidos.');
}

/** Uma linha por baixa sem confirmação; null quando o pedido não se enquadra ou já convergiu. */
function classify(delivery, outbox, siteOrder) {
  const d = delivery;
  if (d.source_system !== 'dfl_site' || d.payment_method !== 'pix' || d.completed !== true || d.payment_splits?.length) return null;
  if (d.is_paid !== true && d.payment_state !== 'paid') return null;
  const events = outbox.filter(e => e.event_type === 'delivery.payment_confirmed' && e.entity_id === d.id);
  const site = siteOrder === undefined ? 'nao_consultado' : siteOrder === null ? 'pedido_ausente' : sitePaid(siteOrder) ? 'pago' : 'a_receber';
  if (site === 'pago') return null;
  if (site === 'nao_consultado' && d.site_payment_confirmed_at) return null;
  const cents = Math.round(Number(d.customer_charge ?? d.value) * 100);
  return {
    pedido: d.external_order_id || d.id,
    valor: Number.isFinite(cents) ? (cents / 100).toFixed(2) : 'indisponivel',
    entregas: 'pago',
    site,
    momento_pix: d.site_pix_moment || 'na_entrega_ou_nao_informado',
    recibo_da_baixa: d.completion_receipt_at || 'sem_registro',
    confirmacao_explicita: d.site_payment_confirmed_at || 'sem_registro',
    situacao: situation(events),
    evento: events.length ? events.map(e => e.status || 'sem_status').join('+') : 'nenhum',
  };
}
module.exports = { classify, environmentOf, assertSameEnvironment };

async function main() {
  const { cert, initializeApp } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  const open = (file, name) => {
    const key = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { db: getFirestore(initializeApp({ credential: cert(key) }, name)), environment: environmentOf(key.project_id) };
  };
  if (!process.env.ENTREGAS_SA) throw new Error('Informe ENTREGAS_SA com o arquivo da credencial.');
  const entregas = open(process.env.ENTREGAS_SA, 'entregas');
  const site = process.env.SITE_SA ? open(process.env.SITE_SA, 'site') : null;
  assertSameEnvironment(entregas.environment, site?.environment);
  const deliveries = await entregas.db.collection('deliveries').where('source_system', '==', 'dfl_site').get();
  const outbox = (await entregas.db.collection('integration_outbox').where('event_type', '==', 'delivery.payment_confirmed').get()).docs.map(d => d.data());
  const rows = [];
  for (const doc of deliveries.docs) {
    const delivery = { ...doc.data(), id: doc.id };
    if (!classify(delivery, outbox)  && !site) continue;
    let order;
    if (site && delivery.external_order_id && delivery.payment_method === 'pix' && delivery.completed === true) {
      const snap = await site.db.collection('Pedidos').doc(String(delivery.external_order_id)).get();
      order = snap.exists ? snap.data() : null;
    }
    const row = classify(delivery, outbox, order);
    if (row) rows.push({ ambiente: entregas.environment, ...row });
  }
  const columns = ['ambiente', 'pedido', 'valor', 'entregas', 'site', 'momento_pix', 'recibo_da_baixa', 'confirmacao_explicita', 'situacao', 'evento'];
  console.log(columns.join(';'));
  for (const row of rows) console.log(columns.map(c => String(row[c]).replace(/[;\r\n]/g, ' ')).join(';'));
  console.error(`${rows.length} registro(s). Ambiente: ${entregas.environment}. Nenhuma alteração foi feita.`);
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exit(1); });
