/** Native financial cutover: keep the legacy projection outside Web Storage.
 * Never import it as epoch1 authority. Archive exact text before retiring the
 * sole legacy cache key. Drafts, receipts, Auth and the Firestore cache are untouched; the legacy
 * snapshot is read from wherever it lives (Web Storage or the local database).
 */
export const LEGACY_OPERATIONAL_CACHE_KEY = 'dfl-entregas-cofre-offline';
type LegacyStorage = {
  getItem: (key: string) => string | null | Promise<string | null>;
  removeItem: (key: string) => void | Promise<void>;
};
type PrivateArchive = (raw: string) => Promise<string>;

export async function archiveLegacyOperationalCache(
  storage: LegacyStorage, archive: PrivateArchive, stillAuthorized: () => boolean,
): Promise<boolean> {
  if (!stillAuthorized()) throw new Error('FINANCIAL_CACHE_SESSION_CHANGED');
  const raw = await storage.getItem(LEGACY_OPERATIONAL_CACHE_KEY);
  if (raw === null) return false;
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || !('state' in parsed) ||
      !parsed.state || typeof parsed.state !== 'object' || Array.isArray(parsed.state)) {
    throw new Error('FINANCIAL_CACHE_INVALID');
  }
  // archive returns the content read back AFTER writing to private storage.
  if (await archive(raw) !== raw) throw new Error('FINANCIAL_CACHE_READBACK_FAILED');
  const current = await storage.getItem(LEGACY_OPERATIONAL_CACHE_KEY);
  if (!stillAuthorized() || current !== raw) {
    throw new Error('FINANCIAL_CACHE_SESSION_OR_CONTENT_CHANGED');
  }
  await storage.removeItem(LEGACY_OPERATIONAL_CACHE_KEY);
  if (await storage.getItem(LEGACY_OPERATIONAL_CACHE_KEY) !== null) {
    throw new Error('FINANCIAL_CACHE_RETIRE_FAILED');
  }
  return true;
}

export async function archiveNativeLegacyOperationalCache(stillAuthorized: () => boolean): Promise<boolean> {
  const { persistedSnapshotSource } = await import('../store/operationalPersistStorage');
  return archiveLegacyOperationalCache(persistedSnapshotSource(window.localStorage), async raw => {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    // Unique names prevent overwriting a previous archive, including recovery
    // after process interruption between the copy and removal.
    const path = 'dfl-financial-cutover/legacy-operational-cache-' + crypto.randomUUID() + '.json';
    await Filesystem.writeFile({ path, directory: Directory.Data, data: raw, encoding: Encoding.UTF8, recursive: true });
    const readback = await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 });
    if (typeof readback.data !== 'string') throw new Error('FINANCIAL_CACHE_READBACK_FAILED');
    return readback.data;
  }, stillAuthorized);
}
