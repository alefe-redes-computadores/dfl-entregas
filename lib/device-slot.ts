import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import { createStorageLedger, type ManualNumberLedger } from '@/lib/manual-order-number';

/**
 * Espaço de numeração por aparelho (Local First).
 *
 * O aparelho obtém UMA VEZ, de forma transacional, um número de espaço (`slot`) no documento
 * `store/device_slots`. Depois disso numera pedidos manuais offline dentro do próprio espaço,
 * sem coordenação nem bloqueio de rede. Espaços distintos nunca colidem.
 * Idempotente: o mesmo aparelho sempre recebe o mesmo espaço.
 */
const ID_KEY = 'dfl:device-id:v1';
const SLOT_KEY = 'dfl:device-slot:v1';
const PROVISIONAL_KEY = 'dfl:device-provisional-tag:v1';
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 1 → '' (formato original AAMMDD-NNN); 2 → 'A'; 27 → 'Z'; 28 → 'AA'… */
export function slotTag(slot: number): string {
  if (!Number.isInteger(slot) || slot < 1) throw new Error('Espaço de numeração inválido.');
  let n = slot - 1;
  let out = '';
  while (n > 0) {
    n -= 1;
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26);
  }
  return out;
}

function randomChars(length: number, random?: () => number): string {
  let out = '';
  const bytes = new Uint8Array(length);
  // Fonte criptográfica quando disponível; Math.random só como último recurso.
  if (!random && typeof crypto !== 'undefined' && 'getRandomValues' in crypto) crypto.getRandomValues(bytes);
  else for (let i = 0; i < length; i += 1) bytes[i] = Math.floor((random ?? Math.random)() * 256);
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

let sessionDeviceId: string | null = null;
let sessionProvisional: string | null = null;
export function deviceId(storage: StorageLike | null = defaultStorage(), random?: () => number): string {
  const kept = storage?.getItem(ID_KEY);
  if (kept) return kept;
  // Armazenamento que lê mas não grava: o id gerado vale para a sessão inteira (nunca um novo por chamada).
  if (sessionDeviceId && storage === defaultStorage()) return sessionDeviceId;
  const created = (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : randomChars(24, random)).toLowerCase();
  try { storage?.setItem(ID_KEY, created); } catch { /* armazenamento indisponível: id vale só nesta sessão */ }
  if (storage === defaultStorage()) sessionDeviceId = created;
  return created;
}

export function cachedDeviceSlot(storage: StorageLike | null = defaultStorage()): number | null {
  try {
    const parsed = JSON.parse(storage?.getItem(SLOT_KEY) || 'null') as { id?: string; slot?: number } | null;
    if (parsed && parsed.id === storage?.getItem(ID_KEY) && Number.isInteger(parsed.slot) && (parsed.slot as number) >= 1) return parsed.slot as number;
  } catch { /* cache ilegível: trata como sem espaço */ }
  return null;
}

/** Tag do espaço atual: do aparelho (alocado) ou provisório aleatório e persistente enquanto não houver alocação. */
export function manualNumberTag(storage: StorageLike | null = defaultStorage(), random?: () => number): string {
  const slot = cachedDeviceSlot(storage);
  if (slot) return slotTag(slot);
  let provisional = storage?.getItem(PROVISIONAL_KEY) || (storage === defaultStorage() ? sessionProvisional : '') || '';
  if (!/^0[0-9A-Z]{4,8}-$/.test(provisional)) {
    // 6 caracteres (~1 bilhão de espaços) em vez de 4: colisão entre aparelhos ainda não registrados deixa de ser plausível.
    provisional = `0${randomChars(6, random)}-`;
    try { storage?.setItem(PROVISIONAL_KEY, provisional); } catch { /* ignora */ }
    if (storage === defaultStorage()) sessionProvisional = provisional;
  }
  return provisional;
}

function cachedSlotRecord(storage: StorageLike | null): { id?: string; slot?: number } | null {
  try { return JSON.parse(storage?.getItem(SLOT_KEY) || 'null'); } catch { return null; }
}

/**
 * Aloca, recupera ou CONFIRMA o espaço deste aparelho no servidor.
 * - O cache local nunca é aceito às cegas: online, o espaço é conferido no documento (doc reiniciado,
 *   outro projeto Firebase com o mesmo appId ou cache antigo).
 * - `next` nunca fica abaixo do maior espaço já registrado (contador ausente/corrompido não reaproveita espaço).
 * - Sem id persistido (armazenamento sem gravação), não aloca: evita um espaço novo a cada abertura.
 * Offline/erro: mantém o espaço em cache (ou o provisório) e tenta de novo depois.
 */
export async function ensureDeviceSlot(db: Firestore, storage: StorageLike | null = defaultStorage(), explicitId?: string): Promise<number> {
  const id = explicitId ?? deviceId(storage);
  if (!explicitId && storage?.getItem(ID_KEY) !== id) throw new Error('Armazenamento local indisponível: espaço de numeração não alocado.');
  const cachedRecord = cachedSlotRecord(storage);
  const cached = cachedRecord?.id === id && Number.isInteger(cachedRecord.slot) && (cachedRecord.slot as number) >= 1 ? cachedRecord.slot as number : null;
  const ref = doc(db, 'store', 'device_slots');
  let slot: number;
  try {
    slot = await runTransaction(db, async transaction => {
      const snap = await transaction.get(ref);
      const data = (snap.exists() ? snap.data() : {}) as { next?: number; devices?: Record<string, { slot?: number }> };
      const devices = data.devices ?? {};
      const known = devices[id]?.slot;
      if (Number.isInteger(known) && (known as number) >= 1) return known as number;
      const taken = new Set(Object.entries(devices).filter(([key]) => key !== id).map(([, value]) => value?.slot).filter((value): value is number => Number.isInteger(value) && (value as number) >= 1));
      const highest = Math.max(0, ...taken);
      const counter = Number.isInteger(data.next) && (data.next as number) >= 1 ? (data.next as number) : 1;
      let candidate = Math.max(counter, highest + 1);
      // Cache válido e livre no servidor: re-registra o MESMO espaço (continuidade dos números já emitidos).
      if (cached && !taken.has(cached)) candidate = cached;
      transaction.set(ref, { next: Math.max(counter, highest + 1, candidate + 1), devices: { [id]: { slot: candidate, registered_at: new Date().toISOString() } } }, { merge: true });
      return candidate;
    });
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
  if (slot !== cached) { try { storage?.setItem(SLOT_KEY, JSON.stringify({ id, slot })); } catch { /* ignora */ } }
  return slot;
}

let sharedLedger: ManualNumberLedger | null = null;
/** Livro-razão da sequência deste aparelho (persistente em localStorage; memória se indisponível). */
export function manualNumberLedger(): ManualNumberLedger {
  return (sharedLedger ??= createStorageLedger(defaultStorage()));
}
