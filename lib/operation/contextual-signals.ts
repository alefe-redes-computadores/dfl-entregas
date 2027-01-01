/** R235 — sinais contextuais determinísticos. Nenhuma consulta remota ou mutação. */
export type ContextualSignal = {
  id: string;
  title: string;
  message: string;
  action: string;
  target: string;
  /** Sobre o que é o aviso (ex.: nome da rota) e os números que o sustentam. */
  context?: string;
  detail?: string;
  tone: 'amber' | 'emerald' | 'sky';
};

const safeCount = (value: number) => Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function routeContextSignals(input: {
  dateKey: string;
  montando: number;
  rua: number;
  prontas: number;
  /** Pedidos não entregues aguardando nova tentativa (fila Retornos à loja). */
  retornos?: number;
  /** Rotas ainda na loja cujo troco previsto passa do fundo informado. */
  troco?: { name: string; shortfall: number; fund: number; required: number; reuseShortfall: number }[];
}): ContextualSignal[] {
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(input.dateKey) ? input.dateKey : 'periodo';
  const ready = safeCount(input.prontas);
  const assembling = safeCount(input.montando);
  const active = safeCount(input.rua);
  const returns = safeCount(input.retornos ?? 0);
  const items: ContextualSignal[] = [];
  const short = (input.troco ?? []).filter(route => Number.isFinite(route.shortfall) && route.shortfall > 0);
  if (short.length) {
    const sum = (pick: (route: typeof short[number]) => number) => short.reduce((total, route) => total + Math.round(pick(route) * 100), 0) / 100;
    const money = (value: number) => `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const shortfall = sum(route => route.shortfall);
    const reuse = sum(route => route.reuseShortfall);
    // A regra do alerta é a conservadora (só o fundo); o reaproveitamento das paradas anteriores é informado, não presumido.
    const message = reuse >= shortfall ? 'Reforce o fundo ou combine Pix antes da saída.'
      : reuse > 0 ? `Reforce o fundo. Mesmo reusando o recebido antes, faltariam ${money(reuse)}.`
      : 'Reforce o fundo. O recebido nas paradas anteriores só cobre se as cédulas servirem.';
    items.push({ id: `one:routes:change:${dateKey}`, title: `Faltam ${money(shortfall)} de troco`, message, context: short.length === 1 ? short[0].name : `${short.length} rotas`, detail: `Fundo ${money(sum(route => route.fund))} · troco previsto ${money(sum(route => route.required))}`, action: short.length === 1 ? 'Conferir rota' : 'Ver rotas em montagem', target: 'troco', tone: 'amber' });
  }
  if (returns) items.push({ id: `one:routes:returns:${dateKey}`, title: 'Retornos pendentes', message: `${plural(returns, 'pedido voltou', 'pedidos voltaram')} para a loja e ${returns === 1 ? 'aguarda' : 'aguardam'} nova tentativa. Nada foi cobrado nem baixado.`, action: 'Ver retornos à loja', target: 'retornos', tone: 'amber' });
  if (ready) items.push({ id: `r235:routes:ready:${dateKey}`, title: 'Rotas prontas para conferência', message: `${plural(ready, 'rota está pronta', 'rotas estão prontas')} para revisar o encerramento.`, action: 'Ver rotas prontas', target: 'prontas', tone: 'emerald' });
  if (assembling) items.push({ id: `r235:routes:assembling:${dateKey}`, title: 'Montagem em andamento', message: `${plural(assembling, 'rota permanece', 'rotas permanecem')} em montagem neste dia.`, action: 'Abrir montagem', target: 'montando', tone: 'amber' });
  if (active) items.push({ id: `r235:routes:street:${dateKey}`, title: 'Rotas na rua', message: `${plural(active, 'rota está', 'rotas estão')} em andamento.`, action: 'Acompanhar rotas', target: 'na-rua', tone: 'sky' });
  return items;
}

/** Um sinal por fase da rota. A inteligência acompanha o momento; sem dado útil, não há aviso. */
export function routeStageSignals(input: {
  routeId: string;
  routeName: string;
  stage: 'montando' | 'pronta-saida' | 'rua' | 'pronta' | 'finalizada';
  stops: number;
  groupedStops: number;
  /** Primeira parada com pedido pendente, na ordem exibida. */
  nextStop?: { number: number; label: string } | null;
  pendingStops: number;
  /** Pedidos sem recebimento confirmado, pela mesma autoridade do cartão de rotas. */
  openOrders: number;
  openTotal: number;
  change?: { shortfall: number; fund: number; required: number } | null;
}): ContextualSignal[] {
  const money = (value: number) => `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const open = safeCount(input.openOrders);
  const id = (kind: string) => `one:route:${input.routeId}:${input.stage}:${kind}`;
  const context = input.routeName;
  const items: ContextualSignal[] = [];
  if (input.stage === 'montando' || input.stage === 'pronta-saida') {
    const change = input.change;
    if (change && change.shortfall > 0) items.push({ id: id('change'), context, title: `Faltam ${money(change.shortfall)} de troco`, message: 'Reforce o fundo ou combine Pix antes da saída.', detail: `Fundo ${money(change.fund)} · troco previsto ${money(change.required)}`, action: 'Conferir saída', target: 'saida', tone: 'amber' });
    if (open) items.push({ id: id('charges'), context, title: `${plural(open, 'pedido', 'pedidos')} a receber · ${money(input.openTotal)}`, message: 'Confira maquininha, Pix e dinheiro antes da saída.', detail: input.groupedStops ? `${plural(safeCount(input.groupedStops), 'parada com mais de um pedido', 'paradas com mais de um pedido')}` : undefined, action: 'Conferir saída', target: 'saida', tone: 'sky' });
  }
  if (input.stage === 'rua' && input.nextStop) items.push({ id: id('next'), context, title: `Próxima: parada ${input.nextStop.number} de ${safeCount(input.stops)}`, message: input.nextStop.label, detail: `${plural(safeCount(input.pendingStops), 'parada pendente', 'paradas pendentes')}${open ? ` · a receber ${money(input.openTotal)}` : ''}`, action: 'Ver paradas', target: 'paradas', tone: 'sky' });
  if ((input.stage === 'pronta' || input.stage === 'finalizada') && open) items.push({ id: id('receipts'), context, title: `Recebimento a conferir · ${money(input.openTotal)}`, message: `${plural(open, 'pedido entregue sem', 'pedidos entregues sem')} recebimento confirmado. Entrega concluída não significa pagamento.`, action: 'Ver paradas', target: 'paradas', tone: 'amber' });
  return items;
}

export function stockContextSignals(input: {
  zero: number;
  low: number;
  openPurchases: number;
}): ContextualSignal[] {
  const zero = safeCount(input.zero);
  const low = safeCount(input.low);
  const purchases = safeCount(input.openPurchases);
  const items: ContextualSignal[] = [];
  if (zero) items.push({ id: 'r235:stock:zero', title: 'Estoque zerado', message: `${plural(zero, 'produto está zerado', 'produtos estão zerados')} no cadastro atual.`, action: 'Ver produtos zerados', target: 'zero', tone: 'amber' });
  if (low) items.push({ id: 'r235:stock:low', title: 'Estoque abaixo do mínimo', message: `${plural(low, 'produto está', 'produtos estão')} abaixo do limite cadastrado.`, action: 'Ver estoque baixo', target: 'baixo', tone: 'amber' });
  if (purchases) items.push({ id: 'r235:stock:purchases', title: 'Compras abertas', message: `${plural(purchases, 'compra está aberta', 'compras estão abertas')} para consulta.`, action: 'Abrir compras', target: 'compras', tone: 'sky' });
  return items;
}

export function purchaseContextSignals(input: {
  invalid: number;
  selected: number;
  suggested: number;
  checklistRemaining: number;
}): ContextualSignal[] {
  const invalid = safeCount(input.invalid);
  const selected = safeCount(input.selected);
  const suggested = safeCount(input.suggested);
  const remaining = safeCount(input.checklistRemaining);
  const items: ContextualSignal[] = [];
  if (invalid) items.push({ id: 'r235:purchases:invalid', title: 'Quantidades precisam revisão', message: `${plural(invalid, 'seleção está', 'seleções estão')} com quantidade inválida. Nenhuma compra é alterada.`, action: 'Revisar selecionados', target: 'selecionados', tone: 'amber' });
  if (remaining) items.push({ id: 'r235:purchases:checklist', title: 'Checklist ainda aberto', message: `${plural(remaining, 'item ainda não foi marcado', 'itens ainda não foram marcados')} como comprado.`, action: 'Conferir checklist', target: 'checklist', tone: 'sky' });
  if (suggested && !selected) items.push({ id: 'r235:purchases:suggestions', title: 'Sugestões disponíveis', message: `${plural(suggested, 'produto tem', 'produtos têm')} sugestão revisável de compra.`, action: 'Ver sugestões', target: 'sugestoes', tone: 'emerald' });
  return items;
}

export function inboxContextSignals(input: {
  siteReady: number;
  siteReview: number;
  siteCommercial: number;
  manualReview: number;
  manualDuplicates: number;
  manualReady: number;
}): ContextualSignal[] {
  const siteReview = safeCount(input.siteReview);
  const siteReady = safeCount(input.siteReady);
  const commercial = safeCount(input.siteCommercial);
  const manualDuplicates = safeCount(input.manualDuplicates);
  const manualReview = safeCount(input.manualReview);
  const manualReady = safeCount(input.manualReady);
  const items: ContextualSignal[] = [];
  if (siteReview) items.push({ id: 'r235:inbox:site-review', title: 'Pedidos do Site para revisão', message: `${plural(siteReview, 'pedido precisa', 'pedidos precisam')} de verificação antes da rota.`, action: 'Conferir pedidos do Site', target: 'site', tone: 'amber' });
  if (manualDuplicates) items.push({ id: 'r235:inbox:duplicates', title: 'Possíveis duplicados', message: `${plural(manualDuplicates, 'rascunho pede', 'rascunhos pedem')} análise de duplicidade. Não serão importados automaticamente.`, action: 'Revisar importação', target: 'manual-review', tone: 'amber' });
  if (siteReady) items.push({ id: 'r235:inbox:site-ready', title: 'Pedidos liberados pelo Site', message: `${plural(siteReady, 'pedido está liberado', 'pedidos estão liberados')} para organizar.`, action: 'Abrir pedidos do Site', target: 'site', tone: 'emerald' });
  if (manualReview) items.push({ id: 'r235:inbox:manual-review', title: 'Importações para revisar', message: `${plural(manualReview, 'rascunho precisa', 'rascunhos precisam')} de conferência.`, action: 'Ver rascunhos', target: 'manual-review', tone: 'amber' });
  if (commercial) items.push({ id: 'r235:inbox:commercial', title: 'Pedidos aguardando liberação', message: `${plural(commercial, 'pedido aguarda', 'pedidos aguardam')} confirmação comercial do Site.`, action: 'Ver Caixa do Site', target: 'site', tone: 'sky' });
  if (manualReady) items.push({ id: 'r235:inbox:manual-ready', title: 'Importações prontas', message: `${plural(manualReady, 'rascunho está pronto', 'rascunhos estão prontos')} para revisão antes de lançar.`, action: 'Conferir prontos', target: 'manual-ready', tone: 'emerald' });
  return items;
}

/** Compra que chegou e ainda não entrou no saldo. */
export function receivingContextSignals(input: { awaiting: number }): ContextualSignal[] {
  const count = safeCount(input.awaiting);
  return count ? [{ id: 'purchases:awaiting-check', title: `${plural(count, 'compra recebida fora do estoque', 'compras recebidas fora do estoque')}`, message: 'Confira e lance para o saldo e os preços considerarem.', action: 'Ver o que falta conferir', target: 'conferir', tone: 'amber' }] : [];
}

/** Mesmo telefone em mais de um cadastro: aponta, não funde. */
export function repeatedCustomerContextSignals(input: { customers: readonly { name: string; phone?: string | null }[] }): ContextualSignal[] {
  const byPhone = new Map<string, string[]>();
  for (const customer of input.customers) {
    const phone = String(customer.phone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (phone.length >= 10) byPhone.set(phone, [...(byPhone.get(phone) || []), customer.name]);
  }
  const groups = [...byPhone.entries()].filter(([, names]) => names.length > 1);
  if (!groups.length) return [];
  const [phone, names] = groups[0];
  return [{ id: `customers:same-phone:${groups.length}`, title: `${plural(groups.length, 'telefone repetido em cadastros', 'telefones repetidos em cadastros')}`, message: `${names.slice(0, 2).join(' e ')} usam o mesmo número. Confira antes de juntar ou manter.`, action: 'Ver cadastros', target: phone, tone: 'sky' }];
}
