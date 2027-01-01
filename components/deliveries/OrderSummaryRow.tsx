'use client';

import type {ReactNode} from 'react';
import {ChevronRight} from 'lucide-react';
import {DeliveryOriginBadge} from '@/components/deliveries/DeliveryOriginBadge';
import {deliveryChannel,deliveryCommercialNumber,deliveryCustomerDisplayName} from '@/lib/delivery-presentation';
import type {Delivery} from '@/types';

/**
 * Linha única de pedido (DE13/DE15). Origem comercial, modalidade, estado
 * operacional e situação financeira são dimensões independentes: a identidade
 * e o número não mudam quando o pedido é concluído.
 */
export function OrderSummaryRow({order,value,modality,time,status,statusTone,statusIcon,extra,onOpen}:{
  order:Delivery;value:string;modality:string;time:string;status:string;statusTone:string;statusIcon?:ReactNode;extra?:ReactNode;onOpen:()=>void;
}){
  const number=deliveryCommercialNumber(order);
  return <button type="button" onClick={onOpen} data-dfl-order-row="true"
    className="dfl-experience-history-row flex min-h-[64px] w-full items-start gap-3 px-1 py-3 text-left active:bg-zinc-800/50">
    <DeliveryOriginBadge channel={deliveryChannel(order)}/>
    <span className="min-w-0 flex-1">
      <span className="flex items-start justify-between gap-2">
        <strong className="min-w-0 break-words text-[13px] font-black leading-snug text-zinc-100">{deliveryCustomerDisplayName(order)}</strong>
        <span className="shrink-0 text-[13px] font-black tabular-nums text-zinc-100">{value}</span>
      </span>
      <span className="mt-0.5 flex flex-wrap gap-x-1 text-[11px] text-zinc-500">
        {number&&<><span className="break-all font-semibold tabular-nums text-zinc-400">Pedido #{number}</span><span aria-hidden="true">·</span></>}
        <span className="font-semibold text-zinc-400">{modality}</span><span aria-hidden="true">·</span><span>{time}</span>
      </span>
      <span className={'mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-semibold '+statusTone}>{statusIcon}{status}</span>
      {extra}
    </span>
    <ChevronRight size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-zinc-600"/>
  </button>;
}
