import { exactWriteStorage } from './exactWriteStorage';

/**
 * Persistência do estado operacional no aparelho.
 * - Não reserializa quando nenhuma coleção persistida mudou E os bytes gravados continuam os mesmos.
 * - Armazenamento cheio não interrompe a operação em curso (o envio ao servidor segue):
 *   a cópia anterior é preservada e o aparelho passa a avisar. Outros erros continuam propagando.
 */
export const LOCAL_SNAPSHOT_EVENT = 'dfl-local-snapshot';
let full = false;
export const localSnapshotFull = () => full;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Value<S> = { state: S; version?: number };

const isQuota = (error: unknown) => {
  const e = error as { name?: string; code?: number } | null;
  return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
};
const sameSlices = (a: object, b: object) => {
  const keys = Object.keys(b);
  return keys.length === Object.keys(a).length
    && keys.every(key => Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
};
const mark = (value: boolean) => {
  if (full === value) return;
  full = value;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LOCAL_SNAPSHOT_EVENT));
};

/** Recorte estável: a mesma lista de origem devolve o mesmo recorte. */
const heads = new WeakMap<readonly unknown[], Map<number, unknown[]>>();
export function stableHead<T>(rows: T[], limit: number): T[] {
  if (rows.length <= limit) return rows;
  let byLimit = heads.get(rows);
  if (!byLimit) heads.set(rows, byLimit = new Map());
  let head = byLimit.get(limit) as T[] | undefined;
  if (!head) byLimit.set(limit, head = rows.slice(0, limit));
  return head;
}

export function operationalPersistStorage<S extends object>(open: () => Store) {
  let storage: Store | null = null;
  const target = () => (storage ??= open());
  let last: { name: string; version?: number; state: S; raw: string } | null = null;
  return {
    getItem: (name: string): Value<S> | null => {
      const raw = target().getItem(name);
      if (raw === null) return null;
      const value = JSON.parse(raw) as Value<S>;
      // O que acabou de ser lido não precisa ser regravado na primeira mudança alheia.
      last = { name, version: value.version, state: value.state, raw };
      return value;
    },
    setItem: (name: string, value: Value<S>) => {
      if (last && last.name === name && last.version === value.version && sameSlices(last.state, value.state)) {
        let unchanged = false;
        try { unchanged = target().getItem(name) === last.raw; } catch { /* segue para a gravação */ }
        if (unchanged) return;
      }
      const raw = JSON.stringify(value);
      try {
        exactWriteStorage(target()).setItem(name, raw);
        last = { name, version: value.version, state: value.state, raw };
        mark(false);
      } catch (error) {
        if (!isQuota(error)) throw error;
        last = null;
        mark(true);
      }
    },
    removeItem: (name: string) => { last = null; target().removeItem(name); },
  };
}
