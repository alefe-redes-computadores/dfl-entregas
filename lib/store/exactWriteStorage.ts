/** Preserve Zustand JSON schema and synchronous durability. Only skip a
 * write when the exact bytes ALREADY in this storage key match the proposed
 * bytes. No identity-based assumption, timer, cross-tab memo or ACK.
 * Read failure falls back to the original write; write errors propagate.
 */
export function exactWriteStorage(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  return {
    getItem: (key: string) => storage.getItem(key),
    setItem: (key: string, value: string) => {
      let unchanged = false;
      try { unchanged = storage.getItem(key) === value; } catch { /* attempt original write */ }
      if (!unchanged) storage.setItem(key, value);
    },
    removeItem: (key: string) => storage.removeItem(key),
  };
}
