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
  const plan=buildRouteChangePlan(population,initialCash,customerById,'initial_fund_only');
  const money=(amount:number)=>amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const pending=plan.lines.filter(line=>!line.delivery.completed);
  const completed=plan.lines.filter(line=>line.delivery.completed);
  const total=(lines:RouteChangeLine[])=>lines.reduce((sum,line)=>sum+Math.round(line.tendered*100),0)/100;
  const rows=[`💰 *DINHEIRO DA ROTA · ${routeName}*`,scope==='all'?'Conferência integral · inclui baixadas':'Somente pedidos pendentes'];
  for(const [label,lines] of [['📦 PENDENTES · valores previstos',pending],['✅ BAIXADAS · NÃO COBRAR NOVAMENTE',completed]] as const){
    if(!lines.length)continue;
    rows.push('',`*${label}*`);
    for(const line of lines){
      const d=line.delivery;
      const order=d.external_order_id||d.order_id||d.id;
      const channel=d.source_system==='dfl_site'?'Site':d.origin==='ifood'?'iFood':d.origin==='food99'?'99Food':d.origin==='keeta'?'Keeta':'Loja';
      rows.push('',`📍 *Parada ${line.stop} · ${line.customer}*`,`${channel} · Pedido #${order}${d.ifood_id?' · ID '+d.ifood_id:''}`);
      rows.push(`• ${d.completed?'Cobrança cadastrada':'Cobrar'}: ${money(line.charge)}`,`• ${d.completed?'Bruto cadastrado':'Cliente entrega'}: *${money(line.tendered)}*`);
      if(line.change>0){
        rows.push(`• Troco ${d.completed?'cadastrado':'total'}: *${money(line.change)}*`);
        if(!d.completed){
          if(line.pixChange>0)rows.push(`  ↳ Pix previsto: ${money(line.pixChange)}`);
          if(line.cashChange>0)rows.push(`  ↳ Espécie prevista: ${money(line.cashChange)}`);
        }
      }else rows.push('• Sem troco');
    }
    rows.push('',`Subtotal bruto: ${money(total(lines))}`);
  }
  // Só o que existe: fundo e troco zerados não viram linha.
  const summary=[
    plan.flow.initialCash>0?`Fundo de troco: ${money(plan.flow.initialCash)}`:'',
    total(pending)>0?`A receber em dinheiro: *${money(total(pending))}*`:'',
    ...(scope==='all'?[total(completed)>0?`Já baixadas: ${money(total(completed))}`:'',total(plan.lines)>0?`Total da rota: *${money(total(plan.lines))}*`:'']
      :[plan.flow.plannedCashChange>0?`Troco em espécie previsto: ${money(plan.flow.plannedCashChange)}`:'',plan.flow.plannedPixChange>0?`Troco via Pix previsto: *${money(plan.flow.plannedPixChange)}*`:'',plan.flow.expectedPhysicalReturn>0?`Retorno em dinheiro previsto: ${money(plan.flow.expectedPhysicalReturn)}`:''])
  ].filter(Boolean);
  if(summary.length)rows.push('','📊 *Resumo*',...summary);
  if(plan.lines.length)rows.push('',scope==='all'?'_Entrega baixada não comprova recebimento. Não cobrar de novo._':'_Valores previstos; confira o fundo que está com você._');
  if(!plan.lines.length)rows.push('Nenhuma cobrança física em dinheiro identificada neste recorte.');
  return rows.join('\n');
}
