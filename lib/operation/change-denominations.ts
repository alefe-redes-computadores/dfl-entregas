// L12: troco por parada em cédulas. Previsão com os pagamentos atuais, sem reaproveitar recebimentos
// (mesma política da conferência de saída). Não grava nada nem altera o caixa.
export const NOTES = [200, 100, 50, 20, 10, 5, 2] as const;
export type NoteCounts = Partial<Record<number, number>>;
export type ChangeStop = { stop: number; label: string; changeCents: number };
export type StopNotes = ChangeStop & {
  notes: NoteCounts;
  coinsCents: number; // parte que só sai em moedas
  missingCents: number; // só quando o operador declarou as cédulas
};

/** Melhor composição até `reais`: primeiro o maior valor em cédulas, depois menos cédulas. */
function compose(reais: number, available?: NoteCounts): { value: number; notes: NoteCounts } {
  const best: ({ count: number; notes: NoteCounts } | undefined)[] = [{ count: 0, notes: {} }];
  for (const note of NOTES) {
    const limit = available ? Math.max(0, Math.floor(available[note] || 0)) : Math.floor(reais / note);
    // Uma passada por cédula física (mochila 0/1): exato também com quantidades limitadas.
    for (let unit = 0; unit < Math.min(limit, Math.floor(reais / note)); unit++) {
      for (let value = reais; value >= note; value--) {
        const base = best[value - note];
        if (!base) continue;
        const count = base.count + 1;
        if (!best[value] || count < best[value]!.count) best[value] = { count, notes: { ...base.notes, [note]: (base.notes[note] || 0) + 1 } };
      }
    }
  }
  for (let value = reais; value >= 0; value--) if (best[value]) return { value, notes: best[value]!.notes };
  return { value: 0, notes: {} };
}

/** Sem `declared`, sugere o mínimo de cédulas. Com `declared`, simula parada a parada e aponta onde falta. */
export function planChangeNotes(stops: readonly ChangeStop[], declared?: NoteCounts): StopNotes[] {
  const remaining: NoteCounts | undefined = declared ? { ...declared } : undefined;
  return [...stops]
    .filter(item => item.changeCents > 0)
    .sort((a, b) => a.stop - b.stop)
    .map(item => {
      const reais = Math.floor(item.changeCents / 100);
      const { value, notes } = compose(reais, remaining);
      const rest = item.changeCents - value * 100;
      // Moedas cobrem só o que nenhuma cédula forma (abaixo de R$ 2).
      const coinsCents = rest < 200 ? rest : item.changeCents % 100;
      const missingCents = remaining ? Math.max(0, rest - coinsCents) : 0;
      if (remaining) for (const [note, used] of Object.entries(notes)) remaining[Number(note)] = (remaining[Number(note)] || 0) - (used || 0);
      return { ...item, notes, coinsCents, missingCents };
    });
}

export function totalNotes(plan: readonly StopNotes[]): NoteCounts {
  const total: NoteCounts = {};
  for (const stop of plan) for (const [note, count] of Object.entries(stop.notes)) total[Number(note)] = (total[Number(note)] || 0) + (count || 0);
  return total;
}

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export function notesText(notes: NoteCounts, coinsCents = 0): string {
  const parts = NOTES.filter(note => notes[note]).map(note => `${notes[note]}× R$ ${note}`);
  if (coinsCents > 0) parts.push(`${money(coinsCents)} em moedas`);
  return parts.join(' + ');
}
