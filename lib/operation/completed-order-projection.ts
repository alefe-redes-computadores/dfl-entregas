import type {Delivery} from '@/types';
import {deliveryChannel,type DeliveryChannel} from '@/lib/delivery-presentation';
import {hasDirectPaymentPending} from '@/lib/delivery-finance';

export const completedOriginChoices=['all','ifood','food99','keeta','whatsapp','store','site','unknown'] as const;
export type CompletedOrigin=typeof completedOriginChoices[number];
const originLabels:Record<DeliveryChannel,string>={ifood:'iFood',food99:'99Food',keeta:'Keeta',whatsapp:'WhatsApp',store:'Loja',site:'Site',unknown:'Sem origem'};

/** Presentation-only projection of the already scoped completed universe.
 * Channel identity matches the card badge; financial review is orthogonal.
 * No inference of payment from commercial origin, and no data writes. */
export function completedOrderProjection(orders:readonly Delivery[],requested:CompletedOrigin,reviewOnly:boolean){
 const byOrigin:Record<DeliveryChannel,Delivery[]>={ifood:[],food99:[],keeta:[],whatsapp:[],store:[],site:[],unknown:[]};
 for(const order of orders)byOrigin[deliveryChannel(order)].push(order);
 const origins=completedOriginChoices.slice(1).filter((channel):channel is DeliveryChannel=>channel!=='all'&&byOrigin[channel].length>0);
 const origin:CompletedOrigin=origins.length>1&&requested!=='all'&&byOrigin[requested].length>0?requested:'all';
 const scoped=origin==='all'?orders:byOrigin[origin];
 const review=scoped.filter(hasDirectPaymentPending);
 const globalReviewCount=orders.filter(hasDirectPaymentPending).length;
 const options=[{value:'all' as CompletedOrigin,label:'Todos',count:orders.length},...origins.map(value=>({value,label:originLabels[value],count:byOrigin[value].length}))];
 return {origin,options,showOrigins:origins.length>1,reviewCount:review.length,globalReviewCount,visible:reviewOnly?review:scoped};
}
