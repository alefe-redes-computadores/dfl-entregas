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

export function deviceId(storage: StorageLike | null = defaultStorage(), random?: () => number): string {
  const kept = storage?.getItem(ID_KEY);
  if (kept) return kept;
  const created = (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : randomChars(24, random)).toLowerCase();
  try { storage?.setItem(ID_KEY, created); } catch { /* armazenamento indisponível: id vale só nesta sessão */ }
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
  let provisional = storage?.getItem(PROVISIONAL_KEY) || '';
  if (!/^0[0-9A-Z]{4,8}-$/.test(provisional)) {
    // 6 caracteres (~1 bilhão de espaços) em vez de 4: colisão entre aparelhos ainda não registrados deixa de ser plausível.
    provisional = `0${randomChars(6, random)}-`;
    try { storage?.setItem(PROVISIONAL_KEY, provisional); } catch { /* ignora */ }
  }
  return provisional;
}

/** Aloca (ou recupera) o espaço deste aparelho. Offline/erro: mantém o provisório e tenta de novo depois. */
export async function ensureDeviceSlot(db: Firestore, storage: StorageLike | null = defaultStorage(), id: string = deviceId(storage)): Promise<number> {
  const cached = cachedDeviceSlot(storage);
  if (cached) return cached;
  const ref = doc(db, 'store', 'device_slots');
  const slot = await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    const data = (snap.exists() ? snap.data() : {}) as { next?: number; devices?: Record<string, { slot: number }> };
    const known = data.devices?.[id]?.slot;
    if (Number.isInteger(known) && (known as number) >= 1) return known as number;
    const next = Number.isInteger(data.next) && (data.next as number) >= 1 ? (data.next as number) : 1;
    transaction.set(ref, { next: next + 1, devices: { [id]: { slot: next, registered_at: new Date().toISOString() } } }, { merge: true });
    return next;
  });
  try { storage?.setItem(SLOT_KEY, JSON.stringify({ id, slot })); } catch { /* ignora */ }
  return slot;
}

let sharedLedger: ManualNumberLedger | null = null;
/** Livro-razão da sequência deste aparelho (persistente em localStorage; memória se indisponível). */
export function manualNumberLedger(): ManualNumberLedger {
  return (sharedLedger ??= createStorageLedger(defaultStorage()));
}
