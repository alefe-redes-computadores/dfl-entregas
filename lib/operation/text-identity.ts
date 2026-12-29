/**
 * Comparação de nomes digitados (fornecedor, equipe, comprador): maiúsculas, acentos,
 * espaços, pontuação, emojis e caracteres invisíveis não criam outra entidade.
 * Só compara; o texto salvo nunca muda. Números continuam distinguindo.
 */
export const textIdentityKey = (value: unknown): string => {
  const raw = String(value ?? '');
  const key = raw.normalize('NFKD').replace(/\p{M}|\p{Cf}/gu, '').toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return key || raw.trim();
};

/**
 * Rótulo único por pessoa: o id manda; sem id, o nome equivalente se junta ao único id que o usa.
 * Homônimos com ids diferentes continuam separados.
 */
export function canonicalPersonLabels(records: ReadonlyArray<{ id?: string | null; name?: string | null }>) {
  const groups = new Map<string, Map<string, number>>(), idsByName = new Map<string, Set<string>>();
  for (const { id, name } of records) {
    const key = textIdentityKey(name);
    if (id && key) idsByName.set(key, (idsByName.get(key) ?? new Set()).add(id));
  }
  const groupOf = (id: string | null | undefined, name: string | null | undefined) => {
    if (id) return 'id:' + id;
    const key = textIdentityKey(name), ids = idsByName.get(key);
    return ids?.size === 1 ? 'id:' + [...ids][0] : 'name:' + key;
  };
  for (const { id, name } of records) {
    const clean = name?.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const group = groupOf(id, name), labels = groups.get(group) ?? new Map<string, number>();
    groups.set(group, labels.set(clean, (labels.get(clean) ?? 0) + 1));
  }
  const accents = (text: string) => text.normalize('NFD').length - text.length;
  const symbols = (text: string) => text.replace(/[\p{L}\p{N}\p{M} ]/gu, '').length;
  const chosen = new Map<string, string>(), taken = new Map<string, number>();
  for (const [group, labels] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const best = [...labels].sort((a, b) => symbols(a[0]) - symbols(b[0]) || accents(b[0]) - accents(a[0]) || b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))[0][0];
    const repeat = (taken.get(textIdentityKey(best)) ?? 0) + 1;
    taken.set(textIdentityKey(best), repeat);
    chosen.set(group, repeat > 1 ? `${best} (${repeat})` : best);
  }
  return (id: string | null | undefined, name: string | null | undefined): string => chosen.get(groupOf(id, name)) ?? '';
}
