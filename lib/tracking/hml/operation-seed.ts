/** Operação fictícia da HML para auditar o app real (Início, Pedidos, Loja, Rotas, Acertos, Relatórios, Estoque).
 * Função pura, sem rede. Todo documento leva a marca sintética e o tenant; telefones com DDD 00 não existem. */
import { HML_MARK, HML_TENANT } from './policy';

export type SeedDoc = { collection: string; id: string; data: Record<string, unknown> };
export const HML_OPERATION_PREFIX = 'dfl-hml-op-' as const;
const day = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(ms));

export function buildOperationSeed(nowMs: number): SeedDoc[] {
  const ago = (minutes: number) => new Date(nowMs - minutes * 60_000).toISOString();
  const id = (name: string) => `${HML_OPERATION_PREFIX}${name}`;
  const today = day(nowMs);
  const docs: SeedDoc[] = [];
  const put = (collection: string, name: string, data: Record<string, unknown>) =>
    docs.push({ collection, id: id(name), data: { id: id(name), ...data, [HML_MARK]: true, tenant_id: HML_TENANT } });
  const stamps = (minutes: number) => ({ created_at: ago(minutes), updated_at: ago(minutes) });

  put('motoboys', 'motoboy-1', { name: 'Carlos Fictício', active: true, type: 'fixo', payment_rule: { type: 'fixed_plus_variable', fixed_amount: 60, delivery_fee: 3 }, ...stamps(900) });
  put('motoboys', 'motoboy-2', { name: 'Bruna Fictícia', active: true, type: 'fixo', payment_rule: { type: 'fixed_plus_variable', fixed_amount: 60, delivery_fee: 3 }, ...stamps(900) });
  const people: [string, string, string][] = [
    ['cliente-1', 'Ana Exemplo', 'Rua Fictícia 10, Bairro Teste'], ['cliente-2', 'Bruno Exemplo', 'Avenida Modelo 250, Centro Teste'],
    ['cliente-3', 'Maria das Graças Ficção dos Santos', 'Avenida Professora Ficção de Souza, 2890, Apartamento 402, Bloco B, Residencial Teste'],
    ['cliente-4', 'Davi Exemplo', 'Rua Amostra 55, Bairro Teste'],
  ];
  people.forEach(([name, full, address], i) => put('customers', name, {
    name: full, phone: `009000000${String(i + 1).padStart(2, '0')}`, address, neighborhood: 'Bairro Teste', createdAt: ago(5000), updated_at: ago(5000) }));

  const open = id('rota-aberta'), closed = id('rota-fechada');
  put('routes', 'rota-aberta', { name: 'Rota Noite (teste)', status: 'aberta', motoboy_id: id('motoboy-1'), motoboy_name: 'Carlos Fictício', change_money: 50, operational_date: today, ...stamps(45) });
  put('routes', 'rota-fechada', { name: 'Rota Almoço (teste)', status: 'fechada', motoboy_id: id('motoboy-2'), motoboy_name: 'Bruna Fictícia', change_money: 30, operational_date: today, started_at: ago(300), end_time: ago(240), ...stamps(320) });

  const order = (name: string, minutes: number, data: Record<string, unknown>) => put('deliveries', name, {
    origin: 'loja', completed: false, operational_date: today, fulfillment_mode: 'delivery', ...stamps(minutes), ...data });
  const who = (i: number) => ({ customer_id: id(people[i][0]), customer_name: people[i][1], phone: `009000000${String(i + 1).padStart(2, '0')}`, address_string: people[i][2] });
  order('entrega-1', 40, { ...who(0), route_id: open, order_index: 0, order_id: 'H-101', value: 42.5, payment_method: 'dinheiro', change_for: 100, is_paid: false });
  order('entrega-2', 35, { ...who(1), route_id: open, order_index: 1, order_id: 'H-102', value: 30, payment_method: 'pix', is_paid: true });
  order('entrega-3', 30, { ...who(2), route_id: open, order_index: 2, order_id: 'H-103', value: 87.9, payment_method: 'cartao', is_paid: false, observation: 'Portão azul, interfone com defeito. Ligar ao chegar.' });
  order('entrega-avulsa', 12, { ...who(3), route_id: '', order_id: 'H-104', value: 20, payment_method: 'pix', is_paid: true });
  order('entrega-feita', 290, { ...who(0), route_id: closed, order_index: 0, order_id: 'H-090', value: 55, payment_method: 'dinheiro', change_for: 60, is_paid: true, completed: true, completed_at: ago(250) });
  order('entrega-feita-2', 285, { ...who(1), route_id: closed, order_index: 1, order_id: 'H-091', value: 33, payment_method: 'cartao', is_paid: true, completed: true, completed_at: ago(245) });
  const store: [string, string, string, string, string, boolean, string, boolean][] = [
    ['loja-ifood', 'Juliana Exemplo', 'ifood', 'pickup', '5463', false, 'pix', true],
    ['loja-99', 'Amanda Exemplo', 'food99', 'external_delivery', '8291', false, 'pix', true],
    ['loja-balcao', 'Lucas Exemplo', 'loja', 'counter', 'H-105', false, 'dinheiro', false],
    ['loja-keeta', 'Rafaela Exemplo', 'keeta', 'pickup', '7302', true, 'pix', true],
  ];
  store.forEach(([name, customer, origin, mode, number, done, method, paid], i) => order(name, 20 + i, {
    route_id: '', customer_name: customer, phone: `009000001${String(i).padStart(2, '0')}`, origin, fulfillment_mode: mode, order_id: number, value: 40 + i * 9.5,
    payment_method: method, is_paid: paid, completed: done, ...(done ? { completed_at: ago(5) } : {}) }));

  put('stock_suppliers', 'fornecedor-1', { name: 'Padaria Fictícia', type: 'fornecedor', active: true, ...stamps(4000) });
  put('stock_products', 'item-pao', { name: 'Pão de hambúrguer (teste)', category: 'Padaria', unit: 'un', current_quantity: 12, minimum_quantity: 40, ideal_quantity: 100, active: true, ...stamps(600) });
  put('stock_products', 'item-queijo', { name: 'Queijo (teste)', category: 'Frios', unit: 'kg', current_quantity: 6, minimum_quantity: 3, ideal_quantity: 10, active: true, ...stamps(600) });
  put('operational_expenses', 'despesa-1', { type: 'outro', description: 'Embalagens (teste)', amount: 38.9, occurred_at: ago(200), operational_date: today, source_kind: 'manual', ...stamps(200) });
  return docs;
}
