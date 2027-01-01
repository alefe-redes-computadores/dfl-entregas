import type { ImportConflict } from '@/lib/operation/contextualImport';
import type { Delivery } from '@/types';
import type { DeliveryInboxLink } from '@/lib/operation/delivery-creation-recovery';
import type { ParsedIfoodOrder } from '@/lib/ifood-order-parser';
import { orderReviewFields } from '@/lib/ifood-parser-quality';
import {orderTextOrigin} from '@/lib/operation/marketplace-text-parser';
import { deliveryImportIdentityDay } from '@/lib/operation/delivery-import-identity';

export type DeliveryInboxSource = 'ifood' | 'food99' | 'keeta' | 'whatsapp' | 'loja' | 'texto';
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
  sourceEvidence?: boolean;
  status: DeliveryInboxStatus;
  rawText: string;
  parsed: ParsedIfoodOrder;
  confidence: number;
  missingFields: string[];
  duplicateDeliveryId?: string;
  duplicateReason?: string;
  duplicateWeak?: boolean;
  distinctFrom?: string[];
  launchedDeliveryIds?: string[];
  /** CI-R15-08: o que um texto complementar trouxe de diferente; o operador decide. */
  importConflicts?: ImportConflict[];
}

export interface DeliveryInboxDay {
  version: 1;
  dayKey: string;
  drafts: DeliveryInboxDraft[];
}

export const DELIVERY_INBOX_PREFIX = (process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1==='true'?'dfl-epoch1:':'')+'dfl-delivery-inbox-v1:';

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
  return orderTextOrigin(raw);
}

export const INBOX_HANDOFF_KEY = 'dfl-inbox-handoff';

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

function missingFieldsFor(source:DeliveryInboxSource,parsed:ParsedIfoodOrder){return orderReviewFields(parsed,source);}
const spDay = (value: string) => {
  const at = new Date(value);
  return value && !Number.isNaN(at.getTime())
    ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
    : '';
};
export type InboxDuplicate = { id: string; reason: string; weak?: boolean };
/** Operador confirmou que é outro pedido: só o alerta fraco contra aquele pedido é dispensado. */
export function confirmDistinctInboxDraft(draft: DeliveryInboxDraft): DeliveryInboxDraft {
  if (!draft.duplicateDeliveryId || !draft.duplicateWeak) return draft;
  return { ...draft, distinctFrom: [...(draft.distinctFrom || []), draft.duplicateDeliveryId],
    duplicateDeliveryId: undefined, duplicateReason: undefined, duplicateWeak: undefined,
    status: draft.missingFields.length ? 'review' : 'ready', updatedAt: new Date().toISOString() };
}
export function findInboxDuplicate(
  parsed: ParsedIfoodOrder,
  deliveries: readonly Delivery[],
  source: DeliveryInboxSource = parsed.ifoodId ? 'ifood' : 'texto',
  distinctFrom: readonly string[] = [],
  draftDay?: string,
): InboxDuplicate | null {
  if (distinctFrom.length) deliveries = deliveries.filter((delivery) => !distinctFrom.includes(delivery.id));
  const ifoodId = parsed.ifoodId.replace(/\D/g, '');
  const orderId = source === 'keeta' ? parsed.orderId.trim().toUpperCase() : parsed.orderId.replace(/\D/g, '');
  const name = normalizeInboxText(parsed.customerName);
  const address = normalizeInboxText(parsed.address);

  for (const delivery of deliveries) {
    const existingIfood = (delivery.ifood_id || '').replace(/\D/g, '');
    const existingOrder = source === 'keeta' ? (delivery.order_id || '').trim().toUpperCase() : (delivery.order_id || '').replace(/\D/g, '');

    if (source === 'ifood' && ifoodId && existingIfood === ifoodId) {
      return {
        id: delivery.id,
        reason: `ID iFood ${ifoodId} já lançado`,
      };
    }

    if (
      orderId &&
      existingOrder === orderId &&
      (source === 'ifood' || source === 'food99' || source === 'keeta') &&
      delivery.origin === source &&
      !(source === 'ifood' && ifoodId && existingIfood && ifoodId !== existingIfood)
    ) {
      const incomingDay = draftDay || spDay(new Date().toISOString());
      const existingDay = deliveryImportIdentityDay({...delivery,created_at:delivery.created_at||delivery.createdAt||delivery.updated_at});
      if (existingDay === incomingDay) {
        return {
          id: delivery.id,
          reason: `Pedido #${orderId} já lançado nessa data`,
        };
      }
    }
  }

  // Sem plataforma identificada, o mesmo número no mesmo dia é só um alerta: o operador decide.
  if (orderId && source !== 'ifood' && source !== 'food99' && source !== 'keeta') {
    const today = draftDay || spDay(new Date().toISOString());
    const match = deliveries.find((delivery) => (delivery.order_id || '').replace(/\D/g, '') === orderId &&
      !['ifood', 'food99', 'keeta'].includes(String(delivery.origin)) &&
      spDay(delivery.created_at || delivery.createdAt || delivery.updated_at || '') === today);
    if (match) return { id: match.id, reason: `Número #${orderId} já usado nessa data`, weak: true };
  }

  if (name && address) {
    const incomingDay = draftDay || spDay(new Date().toISOString());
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

      const existingDay = deliveryImportIdentityDay({...delivery,created_at:existingDate});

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
          'Mesmo cliente, endereço e valor já foram lançados nessa data',
        weak: true,
      };
    }
  }

  return null;
}

const BATCH_REPEAT = 'draft:';
/** Mesmo número e mesmo valor duas vezes na Caixa: alerta o segundo; quem decide é a pessoa. */
export function flagRepeatedInboxDrafts(drafts: readonly DeliveryInboxDraft[]): DeliveryInboxDraft[] {
  const first = new Map<string, string>();
  const result = [...drafts];
  // A lista é do mais novo para o mais antigo; o original é sempre o que chegou primeiro.
  drafts.map((draft, position) => ({ draft, position })).sort((a, b) => a.draft.createdAt.localeCompare(b.draft.createdAt) || a.position - b.position)
    .forEach(({ draft: current, position }) => { result[position] = mark(current); });
  return result;
  function mark(current: DeliveryInboxDraft): DeliveryInboxDraft {
    // Recalcula do zero: apagar o primeiro libera o segundo.
    const flagged = current.duplicateDeliveryId?.startsWith(BATCH_REPEAT);
    const draft: DeliveryInboxDraft = flagged ? { ...current, duplicateDeliveryId: undefined, duplicateReason: undefined, duplicateWeak: undefined,
      status: current.status === 'review' && !current.missingFields.length ? 'ready' : current.status } : current;
    const order = draft.parsed.orderId.trim().toUpperCase();
    const ifoodId = draft.parsed.ifoodId.replace(/\D/g, '');
    if ((!order && !ifoodId) || draft.status === 'launched' || draft.status === 'discarded') return draft;
    // O ID da plataforma identifica o pedido sozinho; sem ele, número e valor.
    const key = ifoodId && draft.source === 'ifood' ? `id:ifood:${ifoodId}` : `${draft.source}|${draft.dayKey}|${order}|${parseInboxMoney(draft.parsed.customerCharge).toFixed(2)}`;
    const original = first.get(key);
    if (!original) { first.set(key, draft.id); return draft; }
    if (draft.duplicateDeliveryId || draft.distinctFrom?.includes(BATCH_REPEAT + original)) return draft;
    return { ...draft, status: draft.status === 'ready' ? 'review' : draft.status, duplicateDeliveryId: BATCH_REPEAT + original,
      duplicateReason: `Pedido ${order ? '#' + order : ifoodId} aparece mais de uma vez na Caixa`, duplicateWeak: true };
  }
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
    if ((draft.duplicateDeliveryId && !draft.duplicateDeliveryId.startsWith(BATCH_REPEAT)) || draft.status === 'launched' ||
        draft.status === 'discarded' || draft.status === 'launching') return draft;
    const duplicate = findInboxDuplicate(draft.parsed, deliveries, draft.source, draft.distinctFrom, draft.dayKey);
    if (!duplicate) return draft;
    changed = true;
    return {
      ...draft,
      status: 'review' as const,
      duplicateDeliveryId: duplicate.id,
      duplicateReason: duplicate.reason,
      duplicateWeak: duplicate.weak,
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
  const duplicate = findInboxDuplicate(parsed, deliveries, source, [], dayKey);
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
    sourceEvidence:source!=='texto',
    status:
      duplicate || missingFields.length > 0
        ? 'review'
        : 'ready',
    rawText: sourceText || raw,
    parsed: storedParsed,
    confidence: missingFields.length ? 0 : 100, // legacy storage compatibility only; not a probability or UI status
    missingFields,
    duplicateDeliveryId: duplicate?.id,
    duplicateReason: duplicate?.reason,
    duplicateWeak: duplicate?.weak,
  };
}

/** Trocar a origem ou reanalisar rascunho legado preserva o que já era conhecido e confirmado. */
export function reinterpretInboxDraft(previous: DeliveryInboxDraft, next: DeliveryInboxDraft): DeliveryInboxDraft {
  const parsed = { ...next.parsed };
  const kept = [
    'orderId',
    'ifoodId',
    'confirmationCode',
    'customerName',
    'phone',
    'address',
    'mapsLink',
    'customerCharge',
    'value',
    'subsidy',
    'deliveryFee',
    'changeFor',
  ] as const;
  for (const field of kept) {
    if (!parsed[field] && previous.parsed[field]) parsed[field] = previous.parsed[field];
  }
  if (!parsed.paymentMethod && previous.parsed.paymentMethod) parsed.paymentMethod = previous.parsed.paymentMethod;
  if (!parsed.isPaid && previous.parsed.isPaid && !parsed.paymentReview) parsed.isPaid = true;
  if (!parsed.drinks.length) parsed.drinks = previous.parsed.drinks;
  if (!parsed.observations.length) parsed.observations = previous.parsed.observations;
  const missingFields = missingFieldsFor(next.source, parsed);
  const preservedStatus = previous.status === 'launched' || previous.status === 'discarded'
    ? previous.status
    : next.duplicateDeliveryId || missingFields.length || previous.importConflicts?.length
      ? 'review'
      : 'ready';
  return {
    ...next,
    parsed,
    missingFields,
    dayKey: previous.dayKey,
    id: previous.id,
    createdAt: previous.createdAt,
    updatedAt: new Date().toISOString(),
    rawText: previous.rawText,
    distinctFrom: previous.distinctFrom,
    importConflicts: previous.importConflicts,
    launchedDeliveryIds: previous.launchedDeliveryIds,
    confidence: missingFields.length ? 0 : 100,
    status: preservedStatus,
  };
}

/** Cada entrada lida tem um destino declarado: pronta, incompleta, repetida ou não interpretada. */
export function describeInboxImport(unique: readonly DeliveryInboxDraft[], skipped: number): string {
  const unread = unique.filter(d => d.missingFields.includes('texto não interpretado')).length;
  const repeated = unique.filter(d => d.duplicateDeliveryId).length;
  const ready = unique.filter(d => d.status === 'ready').length;
  const incomplete = unique.length - ready - unread - unique.filter(d => d.duplicateDeliveryId && !d.missingFields.includes('texto não interpretado')).length;
  const total = unique.length + skipped;
  return [`${total} ${total === 1 ? 'pedido lido' : 'pedidos lidos'}`,
    ready && `${ready} ${ready === 1 ? 'pronto' : 'prontos'}`,
    incomplete > 0 && `${incomplete} para completar`,
    repeated && `${repeated} possível${repeated === 1 ? ' repetido' : 'is repetidos'}`,
    skipped && `${skipped} já ${skipped === 1 ? 'estava' : 'estavam'} na Caixa`,
    unread && `${unread} não ${unread === 1 ? 'interpretado' : 'interpretados'} (texto guardado)`].filter(Boolean).join(' · ');
}

const UNREADABLE_FIELD = 'leitura do pedido';
const EMPTY_PARSED: ParsedIfoodOrder = {
  orderId: '', ifoodId: '', confirmationCode: '', customerName: '', phone: '', address: '', mapsLink: '',
  isPaid: false, paymentMethod: null, value: '', customerCharge: '', subsidy: '', changeFor: '',
  drinks: [], observations: [], routeNumber: '', motoboyHint: '',
};
/** Rascunho gravado incompleto (versão antiga, escrita interrompida): vira item para revisar.
 * O texto original é preservado; nada é descartado em silêncio. */
export function normalizeInboxDraft(value: unknown, dayKey: string, index: number): DeliveryInboxDraft | null {
  if (!value || typeof value !== 'object') return null;
  const draft = value as Partial<DeliveryInboxDraft>;
  const readable = !!draft.parsed && typeof draft.parsed === 'object';
  const missing = Array.isArray(draft.missingFields) ? draft.missingFields : [];
  const settled = draft.status === 'launched' || draft.status === 'discarded';
  if (readable && typeof draft.id === 'string' && Array.isArray(draft.missingFields)) return draft as DeliveryInboxDraft;
  const at = typeof draft.createdAt === 'string' ? draft.createdAt : new Date(`${dayKey}T12:00:00`).toISOString();
  return {
    ...draft,
    id: typeof draft.id === 'string' && draft.id ? draft.id : `inbox-recovered-${dayKey}-${index}`,
    dayKey, createdAt: at, updatedAt: draft.updatedAt || at,
    source: draft.source || 'texto',
    status: settled ? draft.status! : readable ? draft.status || 'review' : 'review',
    rawText: typeof draft.rawText === 'string' ? draft.rawText : '',
    parsed: { ...EMPTY_PARSED, ...(readable ? draft.parsed : {}) },
    confidence: readable ? draft.confidence ?? 0 : 0,
    missingFields: readable || settled ? missing : [...new Set([...missing, UNREADABLE_FIELD])],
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
      drafts: (Array.isArray(value.drafts) ? value.drafts : [])
        .map((draft, index) => normalizeInboxDraft(draft, dayKey, index))
        .filter((draft): draft is DeliveryInboxDraft => draft !== null),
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

/** Read across existing date buckets in the current storage namespace; never copy or delete a bucket. */
export function loadAllInboxDrafts(): DeliveryInboxDraft[] {
  if (typeof window === 'undefined') return [];
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    .filter((key): key is string => Boolean(key?.startsWith(DELIVERY_INBOX_PREFIX)))
    .sort().reverse();
  const result: DeliveryInboxDraft[] = [];
  const ids = new Set<string>();
  for (const key of keys) {
    const dayKey = key.slice(DELIVERY_INBOX_PREFIX.length);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) continue;
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    const value = JSON.parse(raw) as DeliveryInboxDay;
    if (value.version !== 1 || value.dayKey !== dayKey || !Array.isArray(value.drafts))
      throw Error('Uma data da Caixa precisa de conferência.');
    for (let index = 0; index < value.drafts.length; index++) {
      const draft = normalizeInboxDraft(value.drafts[index], dayKey, index);
      if (!draft || draft.dayKey !== dayKey || ids.has(draft.id))
        throw Error('Identidade de rascunho precisa de conferência.');
      ids.add(draft.id);
      result.push(draft);
    }
  }
  return result;
}

/** Only changed rows are written to their original bucket. Stale snapshots never overwrite ACKs. */
export function persistInboxDraftChanges(previous: readonly DeliveryInboxDraft[], next: readonly DeliveryInboxDraft[]): void {
  const before = new Map(previous.map(draft => [draft.id, draft]));
  const changes = new Map<string, DeliveryInboxDraft[]>();
  const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  for (const draft of next) {
    const old = before.get(draft.id);
    if (old && old.dayKey !== draft.dayKey) throw Error('A data original do rascunho não pode mudar.');
    if (equal(old, draft)) continue;
    changes.set(draft.dayKey, [...(changes.get(draft.dayKey) || []), draft]);
  }
  const writes: {key:string; raw:string|null; encoded:string}[] = [];
  for (const [dayKey, rows] of changes) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) throw Error('Data de rascunho inválida.');
    const key = DELIVERY_INBOX_PREFIX + dayKey;
    const raw = localStorage.getItem(key);
    const day: DeliveryInboxDay = raw === null ? { version:1, dayKey, drafts:[] } : JSON.parse(raw);
    if (day.version !== 1 || day.dayKey !== dayKey || !Array.isArray(day.drafts)) throw Error('Data da Caixa inválida.');
    for (const row of rows) {
      const matches = day.drafts.map((item,i) => ({item:normalizeInboxDraft(item,dayKey,i),i})).filter(entry=>entry.item?.id===row.id);
      const expected = before.get(row.id);
      if (matches.length > 1 || (expected ? !equal(matches[0]?.item, expected) : matches.length !== 0))
        throw Error('Um rascunho mudou. Confira a Caixa antes de repetir.');
      if (expected) day.drafts[matches[0].i] = row;
      else day.drafts.unshift(row);
    }
    writes.push({key,raw,encoded:JSON.stringify(day)});
  }
  for (const write of writes) if (localStorage.getItem(write.key) !== write.raw) throw Error('A Caixa mudou.');
  for (const write of writes) {
    if (localStorage.getItem(write.key) !== write.raw) throw Error('A Caixa mudou.');
    localStorage.setItem(write.key,write.encoded);
    if (localStorage.getItem(write.key) !== write.encoded) throw Error('O rascunho não foi confirmado.');
  }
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


/** Finalize the exact source of an ACK-confirmed creation; never create a second order. */
export function finishLinkedInboxDraft(storage:Pick<Storage,'getItem'|'setItem'>,link:DeliveryInboxLink,confirmedIds:readonly string[]):void{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(link.dayKey)||!confirmedIds.length||new Set(confirmedIds).size!==confirmedIds.length)throw Error('Vínculo da Caixa inválido.');
  const key=DELIVERY_INBOX_PREFIX+link.dayKey;
  const raw=storage.getItem(key);
  if(raw===null)return;
  const day=JSON.parse(raw) as DeliveryInboxDay;
  if(!day||day.version!==1||day.dayKey!==link.dayKey||!Array.isArray(day.drafts))throw Error('Caixa anterior precisa de conferência.');
  const matches=day.drafts.filter(d=>d.id===link.id);
  if(!matches.length)return;
  if(matches.length!==1)throw Error('Identidade duplicada na Caixa.');
  const draft=matches[0];
  if(draft.createdAt!==link.createdAt||draft.source!==link.source)throw Error('O rascunho de origem mudou. Preserve a tentativa e confira a Caixa.');
  if(draft.status==='discarded')return;
  if(draft.duplicateDeliveryId&&!confirmedIds.includes(draft.duplicateDeliveryId))throw Error('A Caixa aponta para outro pedido. Confira antes de encerrar.');
  if(draft.launchedDeliveryIds?.length){
    if(draft.status==='launched'&&draft.launchedDeliveryIds.length===confirmedIds.length&&confirmedIds.every(id=>draft.launchedDeliveryIds!.includes(id)))return;
    throw Error('A Caixa já possui outro vínculo de lançamento.');
  }
  const next={...day,drafts:day.drafts.map(d=>d.id===link.id?{...d,status:'launched',updatedAt:new Date().toISOString(),launchedDeliveryIds:[...confirmedIds]}:d)};
  if(storage.getItem(key)!==raw)throw Error('A Caixa mudou em outra tela. Confira novamente.');
  const encoded=JSON.stringify(next);storage.setItem(key,encoded);
  if(storage.getItem(key)!==encoded)throw Error('O vínculo local não foi conferido.');
}

export const strongDraftKey = (draft: DeliveryInboxDraft) => {
  const ifoodId = (draft.parsed.ifoodId || '').replace(/\D/g, '');
  if (ifoodId && draft.source === 'ifood') return `ifood:${ifoodId}`;
  const order = (draft.parsed.orderId || '').trim().toLocaleLowerCase('pt-BR');
  return order && ['ifood','food99','keeta'].includes(draft.source) ? `order:${draft.source}:${draft.dayKey}:${order}` : null;
};

/** Nada some dentro do mesmo lote: o repetido entra e é alertado por flagRepeatedInboxDrafts.
 * Só a reimportação do que já está na Caixa é ignorada. */
export function dedupeInboxImport(
  incoming: DeliveryInboxDraft[], existing: DeliveryInboxDraft[],
): { unique: DeliveryInboxDraft[]; skipped: number } {
  // Numeros comerciais podem coincidir entre iFood e 99Food: a chave leva a plataforma.
  const strongKey = strongDraftKey;
  const seen = new Set(existing.map(strongKey).filter((key): key is string => Boolean(key)));
  const textKeys = new Set(existing.filter(draft => !strongKey(draft))
    .map(draft => `${draft.dayKey}|${draft.rawText}|${normalizeInboxText(draft.parsed.customerName)}|${normalizeInboxText(draft.parsed.address)}`));
  const unique: DeliveryInboxDraft[] = [];
  let skipped = 0;
  for (const draft of incoming) {
    const key = strongKey(draft);
    if (key) {
      if (seen.has(key)) { skipped += 1; continue; }
    } else {
      // Só usa texto + identidade fraca para impedir reimportação de outro lote,
      // nunca para colapsar dois pedidos legítimos dentro do MESMO lote.
      const weak = `${draft.dayKey}|${draft.rawText}|${normalizeInboxText(draft.parsed.customerName)}|${normalizeInboxText(draft.parsed.address)}`;
      if (textKeys.has(weak)) { skipped += 1; continue; }
    }
    unique.push(draft);
  }
  return { unique, skipped };
}
