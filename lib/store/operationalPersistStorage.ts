import { exactWriteStorage } from './exactWriteStorage';
import { openSnapshotDatabase, type SnapshotDatabase } from './snapshotDatabase';

/**
 * Persistência do estado operacional no aparelho: IndexedDB, com o Web Storage
 * anterior como origem da migração e como retaguarda quando o banco não existe.
 *
 * - Migra copiando, relendo e conferindo. A cópia antiga só é apagada numa
 *   abertura posterior, depois de o banco ter sido lido com sucesso.
 * - Se uma versão antiga do app voltar a gravar no Web Storage, ela prevalece.
 * - Nada é gravado antes de a leitura terminar, nem quando um banco já migrado
 *   não pode ser lido: estado vazio nunca sobrescreve patrimônio.
 * - Só os registros que mudaram são gravados, fora do caminho do `set()`.
 * - Falha de gravação não interrompe a operação em curso (o envio ao servidor segue).
 */
export const LOCAL_SNAPSHOT_EVENT = 'dfl-local-snapshot';
export type LocalSnapshotProblem = 'full' | 'unreadable' | 'lost' | null;
let problem: LocalSnapshotProblem = null;
export const localSnapshotProblem = () => problem;
const mark = (value: LocalSnapshotProblem) => {
  if (problem === value) return;
  problem = value;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LOCAL_SNAPSHOT_EVENT));
};

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Value<S> = { state: S; version?: number };
type Slices = Record<string, unknown>;

const isQuota = (error: unknown) => {
  const e = error as { name?: string; code?: number } | null;
  return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
};
const sameSlices = (a: object, b: object) => {
  const keys = Object.keys(b);
  return keys.length === Object.keys(a).length
    && keys.every(key => Object.is((a as Slices)[key], (b as Slices)[key]));
};
/** Impressão curta dos bytes antigos, para saber se outra versão os regravou. */
export const fingerprint = (raw: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) hash = Math.imul(hash ^ raw.charCodeAt(i), 0x01000193);
  return `${raw.length}:${(hash >>> 0).toString(36)}`;
};
const marker = (name: string) => `${name}:idb`;
/** Preferências que só existem neste aparelho: gravadas na hora, sem esperar o banco. */
const LOCAL_ONLY = ['isPrivacyMode', 'theme', 'routeAlertsEnabled'] as const;
const preferencesKey = (name: string) => `${name}:prefs`;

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

/** Importado junto: buscar o pedaço só na hora de ler atrasava a abertura. */
let askedToKeep = false;
const browserDatabase = (name: string): SnapshotDatabase | null => {
  if (typeof indexedDB === 'undefined') return null;
  // Pede ao sistema que não descarte o banco quando faltar espaço; a resposta não bloqueia nada.
  if (!askedToKeep && typeof navigator !== 'undefined') { askedToKeep = true; void navigator.storage?.persist?.().catch(() => undefined); }
  return openSnapshotDatabase(name);
};

export function operationalPersistStorage<S extends object>(open: () => Store, database: (name: string) => SnapshotDatabase | null | Promise<SnapshotDatabase | null> = browserDatabase) {
  let storage: Store | null = null;
  const target = () => (storage ??= open());
  let db: SnapshotDatabase | null = null;
  /** 'reading' e 'locked' não gravam; 'web' é a retaguarda no Web Storage. */
  let mode: 'reading' | 'web' | 'db' | 'locked' = 'reading';
  let lastWeb: { name: string; version?: number; state: S; raw: string } | null = null;
  let pending: { name: string; value: Value<S> } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writing: Promise<void> = Promise.resolve();

  const read = (name: string) => { try { return target().getItem(name); } catch { return null; } };
  let marked = false;
  const setMarker = (name: string) => {
    if (marked) return;
    try { target().setItem(marker(name), '1'); marked = true; } catch { /* sem espaço: tenta na próxima */ }
  };
  let lastPreferences = '';
  const savePreferences = (name: string, state: S) => {
    const source = state as Slices;
    const text = JSON.stringify(Object.fromEntries(LOCAL_ONLY.filter(key => source[key] !== undefined).map(key => [key, source[key]])));
    if (text === lastPreferences || text === '{}') return;
    try { target().setItem(preferencesKey(name), text); lastPreferences = text; } catch { /* o banco ainda recebe */ }
  };
  const withPreferences = (name: string, state: S): S => {
    try {
      const kept = JSON.parse(read(preferencesKey(name)) || '{}') as Slices;
      return { ...state, ...Object.fromEntries(LOCAL_ONLY.filter(key => kept[key] !== undefined).map(key => [key, kept[key]])) } as S;
    } catch { return state; }
  };

  const fromWeb = (name: string, raw: string | null): Value<S> | null => {
    mode = 'web';
    if (raw === null) return null;
    const value = JSON.parse(raw) as Value<S>;
    lastWeb = { name, version: value.version, state: value.state, raw };
    return value;
  };
  const lock = (): null => { mode = 'locked'; mark('unreadable'); return null; };

  const adopt = async (name: string, raw: string): Promise<Value<S> | null> => {
    let value: Value<S>;
    try {
      value = JSON.parse(raw) as Value<S>;
      if (!value || typeof value.state !== 'object') throw new Error('SNAPSHOT_INVALID');
    } catch { return lock(); /* bytes preservados para recuperação */ }
    const state = value.state as Slices;
    try {
      await db!.clear();
      await db!.write(state, { version: value.version, legacy: fingerprint(raw) });
      const check = await db!.load();
      const same = (key: string) => JSON.stringify(check!.state[key]) === JSON.stringify(state[key]);
      if (!check || Object.keys(state).some(key => !same(key))) throw new Error('SNAPSHOT_READBACK_FAILED');
      db!.adopt(state);
      mode = 'db';
      setMarker(name);
      return value;
    } catch {
      try { await db!.clear(); } catch { /* a origem continua intacta */ }
      return fromWeb(name, raw);
    }
  };

  const load = async (name: string): Promise<Value<S> | null> => {
    let snapshot;
    try {
      db = await database(name);
      if (!db) return fromWeb(name, read(name));
      snapshot = await db.load().catch(() => db!.load());
    } catch {
      if (!read(marker(name))) return fromWeb(name, read(name));
      // Já migrado: a cópia antiga, se ainda existir, serve só para consulta.
      lock();
      const old = read(name);
      return old === null ? null : JSON.parse(old) as Value<S>;
    }
    const raw = read(name);
    if (raw !== null && snapshot?.info.legacy !== fingerprint(raw)) return adopt(name, raw);
    mode = 'db';
    if (!snapshot) {
      // Já houve cópia e ela sumiu (limpeza do sistema): não é o mesmo que aparelho novo.
      if (read(marker(name))) mark('lost');
      return null;
    }
    if (raw !== null) {
      // Segunda abertura com o banco conferido: libera a cópia antiga.
      try {
        target().removeItem(name);
        setMarker(name);
        await db.setLegacy(null);
      } catch { /* a cópia antiga permanece; tenta de novo depois */ }
    }
    return { state: withPreferences(name, snapshot.state as S), version: snapshot.info.version };
  };

  const write = async () => {
    const next = pending;
    pending = null;
    if (!next || mode !== 'db') return;
    try {
      await db!.write(next.value.state as Slices, { version: next.value.version });
      setMarker(next.name);
      if (problem !== 'lost') mark(null);
    } catch {
      mark('full');
    }
  };
  const flush = (): Promise<void> => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    return writing = writing.then(write);
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => { void flush(); });
    window.document?.addEventListener('visibilitychange', () => { if (window.document.visibilityState === 'hidden') void flush(); });
  }

  return {
    getItem: (name: string): Promise<Value<S> | null> => load(name).catch(() => lock()),
    setItem: (name: string, value: Value<S>) => {
      if (mode === 'reading' || mode === 'locked') return;
      if (mode === 'db') {
        savePreferences(name, value.state);
        pending = { name, value };
        if (timer === null) timer = setTimeout(() => { void flush(); }, 0);
        return;
      }
      if (lastWeb && lastWeb.name === name && lastWeb.version === value.version && sameSlices(lastWeb.state, value.state)) {
        if (read(name) === lastWeb.raw) return;
      }
      const raw = JSON.stringify(value);
      try {
        exactWriteStorage(target()).setItem(name, raw);
        lastWeb = { name, version: value.version, state: value.state, raw };
        mark(null);
      } catch (error) {
        if (!isQuota(error)) throw error;
        lastWeb = null;
        mark('full');
      }
    },
    removeItem: async (name: string) => {
      pending = null; lastWeb = null;
      await writing;
      target().removeItem(name);
      target().removeItem(marker(name));
      target().removeItem(preferencesKey(name));
      marked = false; lastPreferences = '';
      await db?.clear();
    },
    /** Conclui a gravação pendente (encerramento do app e testes). */
    settled: flush,
  };
}

/**
 * Vista única do estado gravado sob `name`, esteja no Web Storage ou já no banco.
 * Usada pelo corte financeiro, que precisa arquivar o patrimônio anterior onde ele estiver.
 */
export function persistedSnapshotSource(
  storage: Store, database: (name: string) => SnapshotDatabase | null | Promise<SnapshotDatabase | null> = browserDatabase,
) {
  const open = async (name: string) => {
    try {
      const db = await database(name);
      return db && { db, snapshot: await db.load() };
    } catch (error) {
      if (storage.getItem(marker(name))) throw error;
      return null;
    }
  };
  return {
    getItem: async (name: string): Promise<string | null> => {
      const found = await open(name);
      const raw = storage.getItem(name);
      // Sem banco, ou a cópia antiga mudou depois da migração: ela é a mais nova.
      if (!found?.snapshot || (raw !== null && found.snapshot.info.legacy !== fingerprint(raw))) return raw;
      return JSON.stringify({ state: found.snapshot.state, version: found.snapshot.info.version });
    },
    removeItem: async (name: string): Promise<void> => {
      const found = await open(name);
      storage.removeItem(name);
      await found?.db.clear();
      storage.removeItem(marker(name));
      storage.removeItem(preferencesKey(name));
    },
  };
}

/**
 * Antes de voltar a uma versão que só lê o Web Storage: recria a cópia lá, com o que o banco tem agora.
 * Fica registrada como origem conhecida, então esta versão não a trata como mais nova que o banco.
 */
export async function restoreWebCopy(
  storage: Store, name: string, database: (name: string) => SnapshotDatabase | null | Promise<SnapshotDatabase | null> = browserDatabase,
): Promise<'restored' | 'nothing' | 'full'> {
  const db = await database(name);
  const snapshot = db && await db.load();
  if (!db || !snapshot) return 'nothing';
  const raw = JSON.stringify({ state: snapshot.state, version: snapshot.info.version });
  try { storage.setItem(name, raw); } catch (error) { if (isQuota(error)) return 'full'; throw error; }
  await db.setLegacy(fingerprint(raw));
  return 'restored';
}
