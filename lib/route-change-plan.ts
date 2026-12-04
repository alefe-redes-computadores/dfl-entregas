import type { Customer, Delivery } from '@/types';
import { routeCashFlow, type RouteCashChangePolicy } from '@/lib/route-cash-flow';
import { deliveryStopKey, stopNumberMap } from '@/lib/route-stops';

export type RouteChangeLine = {
  delivery: Delivery;
  stop: number;
  customer: string;
  charge: number;
  tendered: number;
  change: number;
  cashChange: number;
  pixChange: number;
};

export function buildRouteChangePlan(
  deliveries: Delivery[],
  initialCash: number,
  customerById: (id: string) => Customer | undefined,
  changePolicy?: RouteCashChangePolicy,
) {
  const flow = routeCashFlow(deliveries, initialCash, changePolicy);
  const numbers = stopNumberMap(deliveries);
  const allocationById = new Map(flow.changeAllocations.map((item) => [item.id, item] as const));

  const lines: RouteChangeLine[] = flow.cashOrders
    .map((item) => {
      const allocated = allocationById.get(item.delivery.id);
      if (!allocated) throw new Error('Plano de troco sem alocacao');
      const { cashChange, pixChange } = allocated;
      const customer = customerById(item.delivery.customer_id);
      return {
        delivery: item.delivery,
        stop: numbers.get(deliveryStopKey(item.delivery)) || 1,
        customer: customer?.name || item.delivery.customer_name || 'Cliente',
        charge: item.customerCharge,
        tendered: item.tenderedCash,
        change: item.requestedChange,
        cashChange,
        pixChange,
      };
    });

  return { flow, lines };
}

/** A copy is a conference, never a new payment request or receipt.
 * Completed cash orders with collection still registered are shown separately;
 * paid orders cannot prove which party physically received the money.
 */
export function routeCashScopeMessage(routeName:string,deliveries:Delivery[],initialCash:number,customerById:(id:string)=>Customer|undefined,scope:'all'|'pending') {
  const population=scope==='all'?deliveries:deliveries.filter(item=>!item.completed);
  const plan=buildRouteChangePlan(population,initialCash,customerById);
  const money=(amount:number)=>amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const pending=plan.lines.filter(line=>!line.delivery.completed);
  const completed=plan.lines.filter(line=>line.delivery.completed);
  const total=(lines:RouteChangeLine[])=>lines.reduce((sum,line)=>sum+Math.round(line.tendered*100),0)/100;
  const rows=[`💰 *CAIXA · ${routeName}*`,scope==='all'?'Todas as entregas da rota · conferência':'Somente entregas pendentes'];
  for(const [label,lines] of [['PENDENTES · valores previstos',pending],['BAIXADAS · NÃO COBRAR NOVAMENTE',completed]] as const){
    if(!lines.length)continue;
    rows.push('',`*${label}*`);
    for(const line of lines)rows.push(`${line.stop}. ${line.customer} · venda ${money(line.charge)} · bruto ${money(line.tendered)} · troco ${money(line.change)}`);
    rows.push(`Subtotal bruto: ${money(total(lines))}`);
  }
  rows.push('',`Bruto de pendentes: ${money(total(pending))}`);
  if(scope==='all')rows.push(`Bruto cadastrado de baixadas: ${money(total(completed))}`,`Total bruto cadastrado: ${money(total(plan.lines))}`,'Baixa da entrega não comprova recebimento. Conferir valores já recebidos e pagamentos confirmados no acerto; não cobrar novamente.');
  rows.push(`Fundo inicial cadastrado: ${money(plan.flow.initialCash)}`,'Troco e fundo inicial são tratados separadamente no acerto. Valores previstos não comprovam recebimento físico.');
  if(!plan.lines.length)rows.push('Nenhuma cobrança física em dinheiro identificada neste recorte.');
  return rows.join('\n');
}
