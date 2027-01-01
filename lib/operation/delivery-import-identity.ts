/** DFL_R201_ATOMIC_IMPORT — Identidade comercial estável, sem coleção nova. */
import type { Delivery } from '@/types';

const importDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

type ImportIdentity = Pick<Delivery, 'origin' | 'source_system' | 'ifood_id' | 'order_id' | 'created_at' | 'createdAt'> & Partial<Pick<Delivery, 'id'>>;
const validDay = (day: string) => {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  const probe=new Date(day+'T12:00:00Z');
  return Number.isFinite(probe.getTime())&&probe.toISOString().slice(0,10)===day;
};
const dateOrderPrefix=(item:ImportIdentity)=>{
  if(item.source_system==='dfl_site'||!['ifood','food99','keeta'].includes(item.origin))return null;
  const order=String(item.order_id||'').trim().replace(/^#/, '');
  if(item.origin==='keeta'?!/^[a-zA-Z0-9][a-zA-Z0-9-]{2,39}$/.test(order):item.origin==='food99'?!/^(?:\d{4}|\d{6})$/.test(order):!/^[a-zA-Z0-9]{1,32}$/.test(order))return null;
  return 'dfl-import-v1-'+item.origin+'-order-'+order.toLowerCase()+'-';
};
/** Recover the original commercial day from a matching canonical document ID.
 * Operational timestamps remain the actual creation date, never backdated. */
export function deliveryImportIdentityDay(item: ImportIdentity): string | null {
  const prefix=dateOrderPrefix(item);
  if(prefix&&item.id?.startsWith(prefix)){
    const day=item.id.slice(prefix.length);
    if(validDay(day))return day;
  }
  const rawDate=item.created_at||item.createdAt;
  if(!rawDate)return null;
  const stamp=new Date(rawDate);
  if(!Number.isFinite(stamp.getTime()))return null;
  const parts=importDateFormatter.formatToParts(stamp);
  const get=(type:string)=>parts.find(part=>part.type===type)?.value;
  const day=String(get('year'))+'-'+get('month')+'-'+get('day');
  return validDay(day)?day:null;
}

/** Apenas entradas manuais com identificador forte participam da trava remota. */
export function deliveryImportDocumentId(
  item: ImportIdentity, originalDay?: string,
): string | null {
  if (item.source_system === 'dfl_site') return null;
  if (item.origin !== 'ifood' && item.origin !== 'food99' && item.origin !== 'keeta') return null;
  const ifoodId = String(item.ifood_id || '').replace(/\D/g, '');
  if (item.origin === 'ifood' && /^[0-9]{6,32}$/.test(ifoodId)) {
    return `dfl-import-v1-ifood-id-${ifoodId}`;
  }
  const prefix=dateOrderPrefix(item);
  if(!prefix)return null;
  if(originalDay!==undefined&&!validDay(originalDay))throw Error('Data comercial da Caixa inválida.');
  const day=originalDay??deliveryImportIdentityDay(item);
  return day?prefix+day:null;
}

/** Não autoriza atualizar/reescrever um documento que já existe no Firestore. */
export function assertFreshRemoteImportIds(
  requestedIds: readonly string[], occupiedIds: readonly string[],
): void {
  const ids = requestedIds.map(value => String(value || '').trim());
  if (!ids.length || ids.some(value => !value || value.includes('/')) || new Set(ids).size !== ids.length) {
    throw new Error('Lote de importação com IDs repetidos ou inválidos. Confira os pedidos.');
  }
  if (occupiedIds.some(value => ids.includes(value))) {
    throw new Error('Pedido já registrado no Firestore por outro aparelho. Sincronize antes de continuar.');
  }
}

