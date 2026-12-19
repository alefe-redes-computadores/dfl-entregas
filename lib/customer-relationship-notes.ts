import type { Customer, CustomerRelationshipNote, CustomerRelationshipScope } from '@/types';
import { customerAddresses } from '@/lib/customer-contact-book';

/** Histórico de relacionamento com escopos independentes. Funções puras, sem I/O. */
export const RELATIONSHIP_NOTE_MAX_CHARS = 500;
export const RELATIONSHIP_NOTES_MAX = 200;
/** Limite gravado no documento do cliente (arrayUnion não corta): protege o limite de 1 MiB do Firestore. */
export const RELATIONSHIP_NOTES_STORED_MAX = 1000;

export type RelationshipNoteInput = {
  scope: CustomerRelationshipScope;
  text: string;
  addressId?: string;
  /** Texto atual do destino escolhido (escopo address). */
  addressSnapshot?: string;
  deliveryId?: string;
  actorUid?: string;
};

export type RelationshipNoteContext = {
  scope: CustomerRelationshipScope;
  addressId?: string;
  deliveryId?: string;
};

const clean = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

export function isRelationshipNote(value: unknown): value is CustomerRelationshipNote {
  if (!value || typeof value !== 'object') return false;
  const note = value as Partial<CustomerRelationshipNote>;
  if (typeof note.id !== 'string' || !note.id || typeof note.text !== 'string' || !note.text.trim()) return false;
  if (typeof note.created_at !== 'string' || !Number.isFinite(Date.parse(note.created_at))) return false;
  if (note.scope === 'customer') return true;
  if (note.scope === 'address') return typeof note.address_id === 'string' && note.address_id.length > 0;
  if (note.scope === 'order') return typeof note.delivery_id === 'string' && note.delivery_id.length > 0;
  return false;
}

/** Registros inválidos são ignorados na leitura, nunca apagados da base. */
export function relationshipNotes(customer: Pick<Customer, 'relationship_notes'> | undefined | null): CustomerRelationshipNote[] {
  const list = customer?.relationship_notes;
  return Array.isArray(list) ? list.filter(isRelationshipNote) : [];
}

export function validateRelationshipNote(input: RelationshipNoteInput): string {
  const text = clean(input.text);
  if (!text) throw new Error('Escreva a informação antes de registrar.');
  if (text.length > RELATIONSHIP_NOTE_MAX_CHARS) throw new Error(`Use até ${RELATIONSHIP_NOTE_MAX_CHARS} caracteres.`);
  if (input.scope === 'address' && !clean(input.addressId)) throw new Error('Selecione o endereço desta informação.');
  if (input.scope === 'order' && !clean(input.deliveryId)) throw new Error('Selecione o pedido desta informação.');
  if (!['customer', 'address', 'order'].includes(input.scope)) throw new Error('Escopo inválido.');
  return text;
}

/**
 * Acrescenta um registro. Idempotente por `id`: reenviar o mesmo registro (retry/duplo toque)
 * não duplica. Mesmo texto no mesmo escopo e destino dentro da lista também não duplica.
 */
export function appendRelationshipNote(
  current: readonly CustomerRelationshipNote[],
  input: RelationshipNoteInput,
  id: string,
  nowIso: string,
): CustomerRelationshipNote[] {
  const text = validateRelationshipNote(input);
  if (current.some(note => note.id === id)) return [...current];
  const same = (note: CustomerRelationshipNote) =>
    note.scope === input.scope &&
    (note.address_id ?? '') === (input.scope === 'address' ? clean(input.addressId) : '') &&
    (note.delivery_id ?? '') === (input.scope === 'order' ? clean(input.deliveryId) : '') &&
    clean(note.text).toLowerCase() === text.toLowerCase();
  if (current.some(same)) return [...current];
  const note: CustomerRelationshipNote = {
    id,
    scope: input.scope,
    text,
    created_at: nowIso,
    ...(input.scope === 'address' ? { address_id: clean(input.addressId), ...(clean(input.addressSnapshot) ? { address_snapshot: clean(input.addressSnapshot) } : {}) } : {}),
    ...(input.scope === 'order' ? { delivery_id: clean(input.deliveryId) } : {}),
    ...(input.actorUid ? { actor_uid: input.actorUid } : {}),
  };
  const next = [...current, note];
  // Preserva os mais recentes; o corte só ocorre acima do limite e nunca altera os demais campos.
  return next.length > RELATIONSHIP_NOTES_MAX ? next.slice(next.length - RELATIONSHIP_NOTES_MAX) : next;
}

/** Somente registros do escopo e do ID pedidos; nenhum escopo herda de outro. Mais recente primeiro. */
const sameAddressText = (a: string, b: string) => clean(a).toLocaleLowerCase('pt-BR') === clean(b).toLocaleLowerCase('pt-BR');
/** A nota de endereço só vale enquanto o destino com aquele ID ainda é o mesmo endereço registrado. */
function addressNoteStillValid(customer: CustomerLike | undefined | null, note: CustomerRelationshipNote) {
  if (!note.address_snapshot || !customer) return true; // notas antigas sem snapshot: comportamento anterior
  const current = customerAddresses(customer as Pick<Customer, 'address' | 'addresses' | 'neighborhood' | 'maps_link'>).find(item => item.id === note.address_id);
  return !!current && sameAddressText(current.address, note.address_snapshot);
}
type CustomerLike = Pick<Customer, 'relationship_notes'> & Partial<Pick<Customer, 'address' | 'addresses' | 'neighborhood' | 'maps_link'>>;

export function notesForContext(
  customer: CustomerLike | undefined | null,
  context: RelationshipNoteContext,
): CustomerRelationshipNote[] {
  return relationshipNotes(customer)
    .filter(note => {
      if (note.scope !== context.scope) return false;
      if (context.scope === 'address') return note.address_id === context.addressId && addressNoteStillValid(customer, note);
      if (context.scope === 'order') return note.delivery_id === context.deliveryId;
      return true;
    })
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

/**
 * Texto para pré-preencher UM pedido: a nota do endereço escolhido. Compatibilidade: cadastros antigos
 * (sem nenhuma nota estruturada) mantêm o comportamento anterior de sugerir o campo legado
 * `observation`; assim que existir nota estruturada, só o escopo do endereço escolhido é usado.
 * O pedido nunca grava de volta no cliente (ver EN02).
 */
export function addressNoteDefault(
  customer: (CustomerLike & Pick<Customer, 'observation'>) | undefined | null,
  addressId: string | undefined,
): string {
  if (customer && !(customer.relationship_notes || []).length) return (customer.observation || '').trim();
  if (!addressId) return '';
  return notesForContext(customer, { scope: 'address', addressId })[0]?.text ?? '';
}
