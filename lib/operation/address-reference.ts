import { hasHouseNumber } from '@/lib/operational-address';

// Só marcadores que descrevem o entorno. Unidade e acesso (apartamento, bloco, casa, fundos, portão,
// interfone) ficam no endereço: distinguem destinos.
const REFERENCE = /^(?:pr[oó]ximo|perto|em frente|de frente|ao lado|atr[aá]s|esquina com|ponto de refer[eê]ncia|refer[eê]ncia|ref\.)(?![A-Za-zÀ-ÿ])/i;
const UNIT = /(?<![A-Za-zÀ-ÿ])(?:ap|apto|apartamento|bloco|torre|casa|fundos|sobrado|sala|andar|lote|quadra|port[aã]o|interfone|port[aã]ria)(?![A-Za-zÀ-ÿ])/i;
const LABEL = /^(?:ponto de refer[eê]ncia|refer[eê]ncia|ref\.)\s*:?\s*/i;

/** L26: referência digitada junto do endereço. Devolve a sugestão; nunca move sozinho. */
export function splitAddressReference(raw: string): { address: string; reference: string } | null {
  const parts = raw.replace(/\s*\(([^()]*)\)/g, ' - $1').split(/(\s*,\s*|\s+[-–—]\s+)/);
  const found: string[] = [];
  let address = (parts[0] || '').trim();
  for (let i = 2; i < parts.length; i += 2) {
    const part = parts[i].trim();
    if (REFERENCE.test(part) && !UNIT.test(part)) found.push(part.replace(LABEL, '').trim());
    else if (part) address += parts[i - 1] + part;
  }
  const reference = found.filter(Boolean).join(' - ');
  return reference && hasHouseNumber(address) ? { address, reference } : null;
}

export const joinObservation = (current: string, reference: string) =>
  current.toLocaleLowerCase('pt-BR').includes(reference.toLocaleLowerCase('pt-BR'))
    ? current : [current.trim(), reference].filter(Boolean).join(' - ');

/** Complemento e ponto de referência em uma linha, para quem vai entregar. Cadastro antigo: vazio. */
export const addressDetailsLine = (item: { address_complement?: string; address_reference?: string }) =>
  [item.address_complement?.trim(), item.address_reference?.trim() ? `Ref.: ${item.address_reference.trim()}` : ''].filter(Boolean).join(' · ');
