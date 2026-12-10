import type { Delivery, Motoboy, OperationalExpense, Route,MotoboyAdjustment,StockSupply } from '@/types';
import {
  operationalDateKey,
  routeBelongsToMotoboy,
} from '@/lib/motoboy-analytics';
import { isInternalOperationalMotoboy } from '@/lib/operational-exclusions';
import { routeOperationalDateKey } from '@/lib/operational-time';
import { activeRouteDeliveries } from '@/lib/route-closure-eligibility';

export function settlementReminderMode(motoboy:Pick<Motoboy,'type'|'payment_rule'|'settlement_required'>):'shift'|'route'|'review'|'none' {
  if(motoboy.settlement_required===false)return 'none';
  if(!motoboy.payment_rule)return 'review';
  if(motoboy.type==='fixo')return 'shift';
  if(motoboy.type==='avulso')return 'route';
  return 'review';
}

export function buildPendingMotoboySettlements(input:{
  motoboys:Motoboy[];
  routes:Route[];
  deliveries:Delivery[];
  expenses:OperationalExpense[];
  dateKey?:string;
  adjustments?:MotoboyAdjustment[];
  stockSupplies?:StockSupply[];
  /** Only the notification projection uses this policy; manual accounting is unchanged. */
  reminder?: {closedShiftDate?:string};
}){
  const date=input.dateKey||operationalDateKey(new Date());
  // O fechamento operacional e o acerto devem usar a mesma autoridade:
  // cancelamento comercial fica no histórico, mas não vira pendência nem diária.
  const dayRoutes=input.routes.filter((route)=>routeOperationalDateKey(route)===date);
  const activeByRoute=new Map<string,Delivery[]>();
  for(const delivery of activeRouteDeliveries(input.deliveries)){
    if(!activeByRoute.has(delivery.route_id))activeByRoute.set(delivery.route_id,[]);
    activeByRoute.get(delivery.route_id)!.push(delivery);
  }
  const settledSources=new Set(input.expenses.map((expense)=>expense.source_id).filter(Boolean));
  return input.motoboys
    .filter((motoboy)=>motoboy.active && !isInternalOperationalMotoboy(motoboy) && motoboy.settlement_required !== false)
    .flatMap((motoboy)=>{
      if(input.stockSupplies?.some(s=>s.freight_kind==='motoboy'&&s.freight_motoboy_id===motoboy.id&&!s.freight_posted_at&&operationalDateKey(s.occurred_at)===date))return [];
      const mode=settlementReminderMode(motoboy);
      if(input.reminder&&(mode==='none'||mode==='review'||(mode==='shift'&&input.reminder.closedShiftDate!==date)))return [];
      const linkedRoutes=dayRoutes.filter((route)=>input.reminder?route.motoboy_id===motoboy.id:routeBelongsToMotoboy(route,motoboy));
      // A day-level settlement remains the sole financial authority. For avulsos,
      // reminders may surface a closed route while other routes are still open.
      const reminderRoutes=input.reminder&&mode==='route'?linkedRoutes.filter(route=>route.status==='fechada'):linkedRoutes;
      const hasFreight=Boolean(input.adjustments?.some(a=>a.motoboy_id===motoboy.id&&a.operational_date===date&&a.status==='pending'&&a.stock_supply_id));
      if((!reminderRoutes.length&&!hasFreight)||reminderRoutes.some((route)=>route.status!=='fechada'))return [];
      const dayDeliveries=reminderRoutes.flatMap((route)=>activeByRoute.get(route.id)||[]);
      // Apenas cancelamentos não geram acerto automático. É necessária
      // pelo menos uma entrega real, e todas devem estar concluídas.
      if((!dayDeliveries.length&&!hasFreight)||dayDeliveries.some((delivery)=>!delivery.completed))return [];
      const sourceId=`motoboy:${motoboy.id}:${date}`;
      if(settledSources.has(sourceId))return [];
      return [{motoboy,date,routes:reminderRoutes.length,deliveries:dayDeliveries.length,sourceId}];
    });
}
