import Dexie, { type Table } from 'dexie';

/**
 * Banco local do estado operacional (Dexie sobre IndexedDB).
 *
 * Cada coleção é guardada em blocos: por dia quando o registro tem data, senão por
 * faixa estável da identidade. Uma alteração regrava apenas o bloco do registro,
 * numa única transação. Não é uma linha por registro de propósito: medido no
 * navegador, ler ~3 mil linhas custa 7 vezes mais que ler algumas dezenas de blocos.
 * O índice `*ids` localiza qualquer registro pela identidade.
 *
 * Esquema versionado: evoluir SEMPRE por nova `version(n)` com `upgrade`, nunca editar a anterior.
 * A fila de envios ao servidor continua sendo a do Firestore: aqui não há segunda autoridade.
 */
export type SnapshotInfo = { schema: 1; version?: number; keys: string[]; collections: string[]; legacy: string | null; savedAt: string; writer?: string };
export type Snapshot = { info: SnapshotInfo; state: Record<string, unknown> };
export type SnapshotDatabase = {
  load: () => Promise<Snapshot | null>;
  /** Grava a diferença para o que este objeto já leu ou gravou. */
  /** `legacy` só é informado ao migrar; nas demais gravações a marca guardada é preservada. */
  write: (state: Record<string, unknown>, info: { version?: number; legacy?: string | null }) => Promise<{ put: number; removed: number }>;
  /** Passa a considerar `state` como o que está gravado (mesmo conteúdo, objetos do app). */
  adopt: (state: Record<string, unknown>) => void;
  setLegacy: (legacy: string | null) => Promise<void>;
  clear: () => Promise<void>;
  close: () => void;
};

export const snapshotDatabaseName = (name: string) => `dfl-local:${name}`;
export const SNAPSHOT_SCHEMA_V1: Record<string, string> = {
  ...Object.fromEntries([
    'deliveries', 'routes', 'customers', 'motoboys', 'fuelings', 'stockSupplies', 'stockSuppliers', 'teamMembers',
    'stockProducts', 'stockMovements', 'ifoodPendingConfirmations', 'operationalExpenses', 'motoboyAdjustments',
  ].map(name => [name, 'k, *ids'])),
  kv: 'k', meta: 'k',
};
type Block = { k: string; ids: string[]; json: string };
const HASH_BLOCKS = 16;
const blockOf = (item: unknown, id: string) => {
  const record = item as { operational_date?: unknown; date?: unknown; created_at?: unknown } | null;
  for (const value of [record?.operational_date, record?.date, record?.created_at]) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  }
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) | 0;
  return `#${(hash >>> 0) % HASH_BLOCKS}`;
};
const OPEN_TIMEOUT_MS = 8000;
const isCollection = (key: string) => key !== 'kv' && key !== 'meta' && key in SNAPSHOT_SCHEMA_V1;

/** Chave estável por registro; identidades repetidas na lista são preservadas, não fundidas. */
const entries = (rows: unknown[]) => {
  const seen = new Map<string, number>();
  return rows.map((item, index) => {
    const id = (item as { id?: unknown } | null)?.id;
    const base = typeof id === 'string' && id ? id : `@${index}`;
    const times = seen.get(base) ?? 0;
    seen.set(base, times + 1);
    return [times ? `${base}~${times}` : base, item] as const;
  });
};
/** Mesma semântica de antes (JSON): campos `undefined` não são guardados. */
const plain = (value: unknown) => JSON.parse(JSON.stringify(value ?? null)) as unknown;

export function openSnapshotDatabase(name: string): SnapshotDatabase {
  const db = new Dexie(snapshotDatabaseName(name));
  db.version(1).stores(SNAPSHOT_SCHEMA_V1);
  const table = (key: string) => db.table(key) as Table<Block, string>;
  const single = () => db.table('kv') as Table<{ k: string; value: unknown }, string>;
  const meta = () => db.table('meta') as Table<{ k: string; value: unknown }, string>;

  /** O que está gravado, por referência. */
  let rows = new Map<string, Map<string, unknown>>();
  let order = new Map<string, string[]>();
  let kv = new Map<string, unknown>();
  /** Última gravação que este objeto conhece. Se o banco tiver outra, outra aba gravou. */
  let writer: string | undefined;
  const nextWriter = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const ready = async () => {
    if (db.isOpen()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        db.open(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('SNAPSHOT_DB_TIMEOUT')), OPEN_TIMEOUT_MS); }),
      ]);
    } finally { clearTimeout(timer); }
  };

  const remember = (state: Record<string, unknown>) => {
    rows = new Map(); order = new Map(); kv = new Map();
    for (const [key, value] of Object.entries(state)) {
      if (value === undefined) continue;
      if (isCollection(key) && Array.isArray(value)) {
        const list = entries(value);
        rows.set(key, new Map(list));
        order.set(key, list.map(([k]) => k));
      } else kv.set(key, value);
    }
  };

  return {
    load: async () => {
      await ready();
      return db.transaction('r', db.tables, async () => {
        // Leitura em bloco (getAll), uma por tabela: chave a chave custa o triplo.
        const notes = new Map((await meta().toArray()).map(row => [row.k, row.value]));
        const info = notes.get('snapshot') as SnapshotInfo | undefined;
        if (!info) return null;
        const [values, ...lists] = await Promise.all([single().toArray(), ...info.collections.map(key => table(key).toArray())]);
        const plainValues = new Map(values.map(row => [row.k, row.value]));
        const state: Record<string, unknown> = {};
        for (const key of info.keys) {
          const at = info.collections.indexOf(key);
          if (at >= 0) {
            const found = new Map<string, unknown>();
            for (const block of lists[at]) (JSON.parse(block.json) as unknown[]).forEach((item, i) => found.set(block.ids[i], item));
            // Registro ausente só ocorre quando outra aba o removeu depois de gravar a ordem.
            state[key] = ((notes.get(`order:${key}`) ?? []) as string[]).filter(k => found.has(k)).map(k => found.get(k));
          } else {
            if (!plainValues.has(key)) throw new Error('SNAPSHOT_INCOMPLETE');
            state[key] = plainValues.get(key);
          }
        }
        remember(state);
        writer = info.writer;
        return { info, state };
      });
    },

    write: async function write(state, info): Promise<{ put: number; removed: number }> {
      await ready();
      const stored = (await meta().get('snapshot'))?.value as SnapshotInfo | undefined;
      // Outra aba gravou: a base em memória não vale. Este retrato substitui o banco inteiro,
      // numa transação, sem deixar blocos misturados nem registros órfãos.
      const foreign = !!stored && stored.writer !== writer;
      if (foreign) remember({});
      const present = Object.keys(state).filter(key => state[key] !== undefined);
      const collections = present.filter(key => isCollection(key) && Array.isArray(state[key]));
      const puts: [string, Block[]][] = [];
      const removals: [string, string[]][] = [];
      const orders: [string, string[]][] = [];
      const nextRows = new Map(rows), nextOrder = new Map(order), nextKv = new Map(kv);
      let put = 0, removed = 0;

      for (const key of collections) {
        const previous = rows.get(key);
        const list = entries(state[key] as unknown[]);
        const next = new Map(list);
        const dirty = new Set<string>();
        for (const [k, item] of list) {
          if (previous?.has(k) && Object.is(previous.get(k), item)) continue;
          put++;
          dirty.add(blockOf(item, k));
          if (previous?.has(k)) dirty.add(blockOf(previous.get(k), k));
        }
        for (const [k, item] of previous ?? []) if (!next.has(k)) { removed++; dirty.add(blockOf(item, k)); }
        if (dirty.size) {
          const members = new Map<string, (readonly [string, unknown])[]>([...dirty].map(block => [block, []]));
          for (const entry of list) members.get(blockOf(entry[1], entry[0]))?.push(entry);
          const written = [...members].filter(([, found]) => found.length);
          if (written.length) puts.push([key, written.map(([k, found]) => ({ k, ids: found.map(([id]) => id), json: JSON.stringify(found.map(([, item]) => item)) }))]);
          const empty = [...members].filter(([, found]) => !found.length).map(([k]) => k);
          if (empty.length) removals.push([key, empty]);
        }
        const keys = list.map(([k]) => k), before = order.get(key);
        if (!before || before.length !== keys.length || keys.some((k, i) => k !== before[i])) orders.push([key, keys]);
        nextRows.set(key, next); nextOrder.set(key, keys);
      }
      const values = present.filter(key => !collections.includes(key))
        .filter(key => !kv.has(key) || !Object.is(kv.get(key), state[key]));
      for (const key of values) nextKv.set(key, state[key]);

      const current = stored;
      const legacy = info.legacy !== undefined ? info.legacy : current?.legacy ?? null;
      const sameInfo = !foreign && !!current && current.version === info.version && current.legacy === legacy
        && current.keys.join() === present.join();
      put += values.length;
      if (!put && !removed && !orders.length && sameInfo) return { put, removed };

      const stamp = nextWriter();
      let moved = false;
      await db.transaction('rw', db.tables, async () => {
        // Alguém gravou entre a leitura do carimbo e esta transação: recomeça.
        if (((await meta().get('snapshot'))?.value as SnapshotInfo | undefined)?.writer !== stored?.writer) { moved = true; return; }
        if (foreign) for (const item of db.tables) await item.clear();
        for (const [key, list] of puts) await table(key).bulkPut(list);
        for (const [key, list] of removals) await table(key).bulkDelete(list);
        for (const key of values) await single().put({ k: key, value: plain(state[key]) });
        for (const [key, keys] of orders) await meta().put({ k: `order:${key}`, value: keys });
        await meta().put({ k: 'snapshot', value: {
          schema: 1, version: info.version, keys: present, collections, legacy, writer: stamp, savedAt: new Date().toISOString(),
        } satisfies SnapshotInfo });
      });
      if (moved) return write(state, info);
      rows = nextRows; order = nextOrder; kv = nextKv; writer = stamp;
      return { put, removed };
    },

    adopt: remember,
    setLegacy: async legacy => {
      await ready();
      await db.transaction('rw', meta(), async () => {
        const current = await meta().get('snapshot');
        if (current) await meta().put({ k: 'snapshot', value: { ...(current.value as SnapshotInfo), legacy } });
      });
    },
    clear: async () => {
      await ready();
      await db.transaction('rw', db.tables, async () => { for (const item of db.tables) await item.clear(); });
      remember({});
      writer = undefined;
    },
    close: () => db.close(),
  };
}
