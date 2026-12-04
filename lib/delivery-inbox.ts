import type { Delivery } from '@/types';
import type { ParsedIfoodOrder } from '@/lib/ifood-order-parser';
import { assessIfoodParseQuality } from '@/lib/ifood-parser-quality';

export type DeliveryInboxSource = 'ifood' | 'food99' | 'keeta' | 'whatsapp' | 'texto';
export type DeliveryInboxStatus =
  | 'review'
  | 'ready'
  | 'launching'
  | 'launched'
  | 'discarded';

export interface DeliveryInboxDraft {
  id: string;
  dayKey: string;
  createdAt: string;
  updatedAt: string;
  source: DeliveryInboxSource;
  status: DeliveryInboxStatus;
  rawText: string;
  parsed: ParsedIfoodOrder;
  confidence: number;
  missingFields: string[];
  duplicateDeliveryId?: string;
  duplicateReason?: string;
}

export interface DeliveryInboxDay {
  version: 1;
  dayKey: string;
  drafts: DeliveryInboxDraft[];
}

export const DELIVERY_INBOX_PREFIX = 'dfl-delivery-inbox-v1:';

// DFL_MONEY_HELPER_START
export function parseInboxMoney(value?: string | number | null) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  const raw = (value || '').trim().replace(/[^\d,.-]/g, '');
  if (!raw) return 0;

  const comma = raw.lastIndexOf(',');
  const dot = raw.lastIndexOf('.');
  let normalized = raw;

  if (comma >= 0 && dot >= 0) {
    normalized = comma > dot
      ? raw.replace(/\./g, '').replace(',', '.')
      : raw.replace(/,/g, '');
  } else if (comma >= 0) {
    normalized = raw.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, '');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}
// DFL_MONEY_HELPER_END

export function normalizeInboxText(value?: string | null) {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function inferInboxSource(
  raw: string,
  parsed: ParsedIfoodOrder,
): DeliveryInboxSource {
  if (/^(?:\s*keeta\b|\s*(?:canal|origem|plataforma)\s*[:\-]\s*keeta\b)/im.test(raw)) return 'keeta';
  if (/\b(?:99\s*food|food\s*99)\b/i.test(raw)) return 'food99';
  // Identificador comercial sem marca nao identifica a plataforma: pode ser WhatsApp.
  if (parsed.ifoodId || /\bifood\b/i.test(raw)) return 'ifood';

  if (
    /\b(?:whats?app|zap|wpp)\b/i.test(raw) ||
    /(?:\+?55\s*)?\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4}/.test(raw)
  ) {
    return 'whatsapp';
  }

  // Compatibilidade com importacoes antigas que trazem apenas numero de pedido.
  if (parsed.orderId) return 'ifood';
  return 'texto';
}

export function inboxSeedText(
  parsed: ParsedIfoodOrder,
  fallback = '',
) {
  const lines = [
    parsed.orderId && `Pedido: ${parsed.orderId}`,
    parsed.drinks.length > 0 && `Bebidas: ${parsed.drinks.join(', ')}`,
    parsed.ifoodId && `ID iFood: ${parsed.ifoodId}`,
    parsed.confirmationCode &&
      `Código de confirmação: ${parsed.confirmationCode}`,
    parsed.customerName && `Cliente: ${parsed.customerName}`,
    parsed.phone && `WhatsApp: ${parsed.phone}`,
    parsed.address && `Endereço: ${parsed.address}`,
    parsed.mapsLink,
    parsed.customerCharge &&
      `Cliente paga: R$ ${parsed.customerCharge}`,
    parsed.subsidy && `Subsídio: R$ ${parsed.subsidy}`,
    parsed.paymentMethod && `Pagamento: ${parsed.paymentMethod}${parsed.isPaid ? ' · pago' : ''}`,
    parsed.changeFor && `Troco para: R$ ${parsed.changeFor}`,
    parsed.observations.length > 0 &&
      `Obs: ${parsed.observations.join(' - ')}`,
  ].filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : fallback;
}

function confidenceFor(parsed: ParsedIfoodOrder) {
  const quality = assessIfoodParseQuality([parsed]);
  const issueCount = quality.issues[0]?.fields.length || 0;

  let score = 100 - issueCount * 18;

  if (!parsed.phone) score -= 4;
  if (!parsed.mapsLink) score -= 3;

  return Math.max(20, Math.min(100, score));
}

function missingFieldsFor(source: DeliveryInboxSource, parsed: ParsedIfoodOrder) {
  const fields: string[] = [];
  if (source === 'keeta' && !/^[a-z0-9][a-z0-9-]{2,39}$/i.test(parsed.orderId.trim())) fields.push('número do pedido Keeta');
  else if (source === 'food99' && !/^\d{6}$/.test(parsed.orderId.trim())) fields.push('pedido 99Food (6 digitos)');
  else if (!parsed.orderId) fields.push('pedido');
  if (source === 'ifood' && !parsed.ifoodId) fields.push('ID iFood');
  if (!parsed.customerName||parsed.identityReview) fields.push('cliente');
  if ((!parsed.customerCharge&&!parsed.value)||parsed.financialReview) fields.push(source==='keeta'?'valor Keeta':'valor');
  if (!parsed.paymentMethod||parsed.paymentReview) fields.push('pagamento');
  if (parsed.cashChangeReview) fields.push('troco');
  // A entrega pela 99 não precisa de endereço para uma rota DFL, mas o
  // endereço copiado continua sendo preservado quando existir.
  if (source !== 'food99' && source !== 'keeta' && !parsed.address && !parsed.mapsLink) fields.push('endereço');
  return fields;
}

export function findInboxDuplicate(
  parsed: ParsedIfoodOrder,
  deliveries: readonly Delivery[],
  source: DeliveryInboxSource = parsed.ifoodId ? 'ifood' : 'texto',
) {
  const ifoodId = parsed.ifoodId.replace(/\D/g, '');
  const orderId = source === 'keeta' ? parsed.orderId.trim().toUpperCase() : parsed.orderId.replace(/\D/g, '');
  const name = normalizeInboxText(parsed.customerName);
  const address = normalizeInboxText(parsed.address);

  for (const delivery of deliveries) {
    const existingIfood = (delivery.ifood_id || '').replace(/\D/g, '');
    const existingOrder = source === 'keeta' ? (delivery.order_id || '').trim().toUpperCase() : (delivery.order_id || '').replace(/\D/g, '');

    if (ifoodId && existingIfood === ifoodId) {
      return {
        id: delivery.id,
        reason: `ID iFood ${ifoodId} já lançado`,
      };
    }

    if (
      orderId &&
      existingOrder === orderId &&
      (source === 'ifood' || source === 'food99' || source === 'keeta') &&
      delivery.origin === source
    ) {
      const incomingDay = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
      const existingDate = delivery.created_at || delivery.createdAt || delivery.updated_at || '';
      const existingTimestamp = existingDate ? new Date(existingDate) : null;
      const existingDay = existingTimestamp && !Number.isNaN(existingTimestamp.getTime())
        ? new Intl.DateTimeFormat('en-CA', { timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit' }).format(existingTimestamp)
        : '';
      if (existingDay === incomingDay) {
        return {
          id: delivery.id,
          reason: `Pedido #${orderId} já lançado hoje`,
        };
      }
    }
  }

  if (name && address) {
    const incomingDay = new Date().toLocaleDateString('en-CA', {
      timeZone: 'America/Sao_Paulo',
    });
    const incomingCharge = parseInboxMoney(parsed.customerCharge);

    const match = deliveries.find((delivery) => {
      if (
        normalizeInboxText(delivery.customer_name) !== name ||
        normalizeInboxText(delivery.address_string) !== address
      ) {
        return false;
      }

      const existingDate =
        delivery.created_at ||
        delivery.createdAt ||
        delivery.updated_at ||
        '';

      if (!existingDate) return false;
      const existingTimestamp = new Date(existingDate);
      if (Number.isNaN(existingTimestamp.getTime())) return false;

      const existingDay = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(existingTimestamp);

      if (existingDay !== incomingDay) return false;

      const existingCharge = Number(
        delivery.customer_charge ?? delivery.value ?? 0,
      );

      // Sem identificador forte, só bloqueamos a repetição quando
      // cliente + endereço + dia + valor também coincidem.
      // Dois pedidos reais para o mesmo endereço continuam permitidos.
      return (
        incomingCharge > 0 &&
        Math.abs(existingCharge - incomingCharge) < 0.01
      );
    });

    if (match) {
      return {
        id: match.id,
        reason:
          'Mesmo cliente, endereço e valor já foram lançados hoje',
      };
    }
  }

  return null;
}

/**
 * R199: se outro aparelho ja gravou a entrega e ela chegou pelo sync,
 * bloquear o rascunho local antes de permitir um segundo lancamento.
 * Conservador: nao reabre rascunhos bloqueados quando uma consulta parcial
 * nao retorna o pedido original. Sem escritas ou consultas Firebase.
 */
export function reconcileInboxDraftsWithDeliveries(
  drafts: DeliveryInboxDraft[], deliveries: readonly Delivery[],
): DeliveryInboxDraft[] {
  if (!drafts.length || !deliveries.length) return drafts;
  let changed = false;
  const checked = drafts.map((draft) => {
    if (draft.duplicateDeliveryId || draft.status === 'launched' ||
        draft.status === 'discarded' || draft.status === 'launching') return draft;
    const duplicate = findInboxDuplicate(draft.parsed, deliveries, draft.source);
    if (!duplicate) return draft;
    changed = true;
    return {
      ...draft,
      status: 'review' as const,
      duplicateDeliveryId: duplicate.id,
      duplicateReason: duplicate.reason,
      updatedAt: new Date().toISOString(),
    };
  });
  return changed ? checked : drafts;
}

export function createInboxDraft(
  parsed: ParsedIfoodOrder,
  raw: string,
  dayKey: string,
  deliveries: Delivery[],
  index: number,
  selectedSource?: DeliveryInboxSource,
): DeliveryInboxDraft {
  const source = selectedSource || inferInboxSource(raw, parsed);
  const duplicate = findInboxDuplicate(parsed, deliveries, source);
  const missingFields = missingFieldsFor(source, parsed);
  const now = new Date().toISOString();
  const {sourceText,...storedParsed}=parsed;

  return {
    id: `inbox-${Date.now()}-${index}-${Math.random()
      .toString(36)
      .slice(2, 7)}`,
    dayKey,
    createdAt: now,
    updatedAt: now,
    source,
    status:
      duplicate || missingFields.length > 0
        ? 'review'
        : 'ready',
    rawText: sourceText || (missingFields.length ? raw : inboxSeedText(parsed, raw)),
    parsed: storedParsed,
    confidence: source === 'keeta' ? (missingFields.length ? 65 : 96) : confidenceFor(parsed),
    missingFields,
    duplicateDeliveryId: duplicate?.id,
    duplicateReason: duplicate?.reason,
  };
}

export function loadInboxDay(dayKey: string): DeliveryInboxDay {
  if (typeof window === 'undefined') {
    return { version: 1, dayKey, drafts: [] };
  }

  try {
    const raw = localStorage.getItem(
      `${DELIVERY_INBOX_PREFIX}${dayKey}`,
    );

    if (!raw) {
      return { version: 1, dayKey, drafts: [] };
    }

    const value = JSON.parse(raw) as DeliveryInboxDay;

    return {
      version: 1,
      dayKey,
      drafts: Array.isArray(value.drafts) ? value.drafts : [],
    };
  } catch {
    return { version: 1, dayKey, drafts: [] };
  }
}

export function saveInboxDay(day: DeliveryInboxDay) {
  if (typeof window === 'undefined') return;

  localStorage.setItem(
    `${DELIVERY_INBOX_PREFIX}${day.dayKey}`,
    JSON.stringify(day),
  );
}

/**
 * Mantém a Caixa operacional pequena.
 *
 * - dias recentes permanecem disponíveis;
 * - dias antigos sem pendência são removidos;
 * - dias antigos com item ainda não resolvido são preservados;
 * - nenhuma consulta remota é feita.
 */
export function cleanupDeliveryInbox(
  todayKey: string,
  retentionDays = 7,
) {
  if (typeof window === 'undefined') return;

  const today = new Date(`${todayKey}T12:00:00`);
  if (!Number.isFinite(today.getTime())) return;

  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index);

    if (!key?.startsWith(DELIVERY_INBOX_PREFIX)) continue;

    const dayKey = key.slice(DELIVERY_INBOX_PREFIX.length);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) continue;

    const date = new Date(`${dayKey}T12:00:00`);
    // Datas malformadas ou normalizadas pelo JS nunca autorizam limpeza.
    if (!Number.isFinite(date.getTime()) ||
        date.getFullYear() !== Number(dayKey.slice(0, 4)) ||
        date.getMonth() + 1 !== Number(dayKey.slice(5, 7)) ||
        date.getDate() !== Number(dayKey.slice(8, 10))) continue;
    const ageDays = Math.floor(
      (today.getTime() - date.getTime()) / 86_400_000,
    );

    if (ageDays <= retentionDays) continue;

    try {
      const value = JSON.parse(
        localStorage.getItem(key) || '{}',
      ) as Partial<DeliveryInboxDay>;

      const drafts = Array.isArray(value.drafts)
        ? value.drafts
        : [];

      const hasUnresolved = drafts.some(
        (draft) =>
          draft.status !== 'launched' &&
          draft.status !== 'discarded',
      );

      if (!hasUnresolved) {
        localStorage.removeItem(key);
      }
    } catch {
      /* Entrada antiga ilegível fica preservada para recuperação manual.
       * Nunca apagar dados locais incertos durante a limpeza automática. */
    }
  }
}

/**
 * "launching" é estado transitório de navegação.
 * Se o usuário voltar/cancelar a Nova Entrega, o rascunho precisa
 * reaparecer utilizável na Caixa.
 */
export function recoverInterruptedInboxDrafts(
  day: DeliveryInboxDay,
): DeliveryInboxDay {
  let changed = false;

  const drafts = day.drafts.map((draft) => {
    if (draft.status !== 'launching') return draft;

    changed = true;

    return {
      ...draft,
      status:
        draft.duplicateDeliveryId ||
        draft.missingFields.length > 0
          ? ('review' as const)
          : ('ready' as const),
      updatedAt: new Date().toISOString(),
    };
  });

  return changed ? { ...day, drafts } : day;
}

export function markInboxDraft(
  dayKey: string,
  id: string,
  status: DeliveryInboxStatus,
) {
  const day = loadInboxDay(dayKey);

  saveInboxDay({
    ...day,
    drafts: day.drafts.map((draft) =>
      draft.id === id
        ? {
            ...draft,
            status,
            updatedAt: new Date().toISOString(),
          }
        : draft,
    ),
  });
}


/** Não descarta dois pedidos de texto livre apenas pelo mesmo cliente/endereço. */
export function dedupeInboxImport(
  incoming: DeliveryInboxDraft[], existing: DeliveryInboxDraft[],
): { unique: DeliveryInboxDraft[]; skipped: number } {
  const strongKey = (draft: DeliveryInboxDraft) => {
    const ifoodId = (draft.parsed.ifoodId || '').replace(/\D/g, '');
    if (ifoodId) return `ifood:${ifoodId}`;
    const order = (draft.parsed.orderId || '').trim().toLocaleLowerCase('pt-BR');
    // Numeros comerciais podem coincidir entre iFood e 99Food.
    return order ? `order:${draft.source}:${order}` : null;
  };
  const seen = new Set(existing.map(strongKey).filter((key): key is string => Boolean(key)));
  const textKeys = new Set(existing.filter(draft => !strongKey(draft))
    .map(draft => `${draft.rawText}|${normalizeInboxText(draft.parsed.customerName)}|${normalizeInboxText(draft.parsed.address)}`));
  const unique: DeliveryInboxDraft[] = [];
  let skipped = 0;
  for (const draft of incoming) {
    const key = strongKey(draft);
    if (key) {
      if (seen.has(key)) { skipped += 1; continue; }
      seen.add(key);
    } else {
      // Só usa texto + identidade fraca para impedir reimportação de outro lote,
      // nunca para colapsar dois pedidos legítimos dentro do MESMO lote.
      const weak = `${draft.rawText}|${normalizeInboxText(draft.parsed.customerName)}|${normalizeInboxText(draft.parsed.address)}`;
      if (textKeys.has(weak)) { skipped += 1; continue; }
    }
    unique.push(draft);
  }
  return { unique, skipped };
}
