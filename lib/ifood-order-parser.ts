import type { Delivery } from '@/types';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';

/** "30 reais" é o mesmo valor que "R$ 30,00"; só a escrita muda, nada é inferido. */
export function normalizeSpokenMoney(raw: string): string {
  return raw.replace(/(R\$\s*)?(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d{1,6})(?:,(\d{2}))?[ \t]*(?:reais|real)(?![\p{L}])/giu,
    (_all, _symbol, whole: string, cents?: string) => `R$ ${whole},${cents || '00'}`);
}

export interface IfoodParserContext {
  knownNeighborhoods?: string[];
  knownCustomerNames?: string[];
}

export interface ParsedIfoodOrder {
  /** '5,99' ou '0,00' (grátis); ausente quando o texto não diz sem ambiguidade. */
  deliveryFee?: string;
  orderId: string;
  ifoodId: string;
  confirmationCode: string;
  customerName: string;
  phone: string;
  address: string;
  mapsLink: string;
  isPaid: boolean;
  paymentMethod: Delivery['payment_method'] | null;
  value: string;
  customerCharge: string;
  subsidy: string;
  changeFor: string;
  cashChangeReview?: boolean;
  paymentReview?: boolean;
  financialReview?: boolean;
  identityReview?: boolean;
  /** Local import only: exact per-order clipboard segment, never persisted in a Delivery. */
  sourceText?: string;
  drinks: string[];
  observations: string[];
  routeNumber: string;
  motoboyHint: string;
}

const STREET =
  /(?:\br\.(?=\s)|\b(?:rua|av\.?|avenida|alameda|travessa|pra[cç]a|rodovia|estrada|beco|viela)\b)/i;

const POSTAL =
  /\b(?:cep\s*:?\s*\d{5}\s*(?:-|–|—|\s)?\s*\d{3}|\d{5}\s*(?:-|–|—)\s*\d{3}|\d{5}\s+\d{3})\b/i;

const POSTAL_ONLY =
  /^\s*(?:cep\s*:?\s*\d{5}\s*(?:-|–|—|\s)?\s*\d{3}|\d{5}\s*(?:-|–|—)\s*\d{3}|\d{5}\s+\d{3})\s*$/i;

const stripPostalResidue = (value: string) =>
  spaces(value)
    .replace(/(?:^|\s[-–—,]?\s*)\bcep\s*:?\s*\d{5}\s*(?:-|–|—|\s)?\s*\d{3}\b/gi, ' ')
    .replace(/(?:^|\s[-–—,]?\s*)\b\d{5}\s*(?:-|–|—)\s*\d{3}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*[-–—,]\s*$/g, '')
    .trim();

const URL = /https?:\/\/[^\s<>()]+/gi;

/*
 * Contrato operacional real do texto copiado do iFood:
 *   1234 12345678
 * primeiro token = número do pedido; segundo = ID iFood.
 *
 * A linha inteira é reservada antes dos fallbacks genéricos para impedir
 * que o ID concorra com CEP/código e para manter múltiplos pedidos estáveis.
 */
const IFOOD_HEADER_PATTERNS = [
  /^\s*#?(\d{3,6})\s+(\d{8})\s*$/,
  /^\s*#?(\d{3,6})\s*[-–—|•·:]\s*(\d{8})\s*$/,
  /^\s*(?:pedido|n[º°o.]?\s*(?:do\s+)?pedido)\s*[:#-]?\s*#?(\d{3,6})\b[\s\S]{0,28}?\b(?:id\s*(?:ifood|do\s+ifood|do\s+pedido)?|ifood\s+id)\s*[:#-]?\s*(\d{8})\s*$/i,
];

function explicitIfoodHeader(line: string) {
  // R299: textos reais do clipboard: "Ana P. 2255 75400962"
  // e "Ana P. 75400962 2255". Somente duas sequencias numericas
  // inequívocas; linhas de endereco, telefone, CEP e pagamento ficam fora.
  const r299NameAndIds = line.match(
    /^\s*([\p{L}][\p{L} .'-]{1,74}?)\s+#?(\d{4})\s+#?(\d{8})\s*$/u,
  );
  const r299NameAndReverseIds = line.match(
    /^\s*([\p{L}][\p{L} .'-]{1,74}?)\s+#?(\d{8})\s+#?(\d{4})\s*$/u,
  );
  const r299Named = r299NameAndIds || r299NameAndReverseIds;
  if (r299Named &&
    !/\b(?:rua|avenida|av|travessa|alameda|cep|pedido|telefone|celular|whatsapp|pix|troco|valor|total)\b/i.test(r299Named[1])) {
    const name = r299Named[1].trim();
    if (name.length >= 3 && /[\p{L}]/u.test(name)) {
      return r299NameAndIds
        ? { orderId: r299Named[2], ifoodId: r299Named[3], customerName: name }
        : { orderId: r299Named[3], ifoodId: r299Named[2], customerName: name };
    }
  }
  // Um número de 8 dígitos ANTES do pedido de 3–6 dígitos
  // representa um cabeçalho iFood igualmente válido; não inferir
  // de linhas com endereço, telefone, valores, CEP rotulado ou código.
  const reverse = line.match(/^\s*(\d{8})\s+#?(\d{3,6})\s*$/)
    || line.match(/^\s*(\d{8})\s*[-–—|•·:]\s*#?(\d{3,6})\s*$/)
    || line.match(/^\s*(?:id\s*(?:ifood|do\s+ifood|do\s+pedido)?|ifood\s+id)\s*[:#-]?\s*(\d{8})\b[\s\S]{0,28}?\b(?:pedido|n[º°o.]?\s*(?:do\s+)?pedido)\s*[:#-]?\s*#?(\d{3,6})\s*$/i);
  if (reverse) return { orderId: reverse[2], ifoodId: reverse[1] };
  for (const pattern of IFOOD_HEADER_PATTERNS) {
    const match = line.match(pattern);
    if (match) return { orderId: match[1], ifoodId: match[2] };
  }
  return null;
}

// V85: candidatos numéricos isolados e independentes, sem confundir dados de entrega.
// Conservador: só aceita um par inequívoco por bloco e jamais força uma associação.
export function findDetachedIfoodIdentifiers(raw: string) {
  const lines = raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const blocked = /\b(?:cep|telefone|celular|whats?app|zap|troco|confirma[cç][aã]o|c[oó]digo|pix|total|rua|avenida|travessa|alameda|bairro|valor|r\$)\b/i;
  const candidates = lines.flatMap((line, index) => {
    if (blocked.test(line) || /https?:\/\//i.test(line) || /^(?:cep|telefone|celular|whats?app|zap|c[oó]digo(?: de confirma[cç][aã]o)?)\s*:?\s*$/i.test(lines[index-1]||'')) return [];
    const digits = line.match(/^#?(\d{4}|\d{8})$/)?.[1];
    return digits ? [{ digits, index }] : [];
  });
  const orders = candidates.filter(item => item.digits.length === 4);
  const ids = candidates.filter(item => item.digits.length === 8);
  if (orders.length !== 1 || ids.length !== 1) return null;
  if (Math.abs(orders[0].index - ids[0].index) > 8) return null;
  return { orderId: orders[0].digits, ifoodId: ids[0].digits };
}

const MAP_HOST =
  /(?:google\.[^/]+\/(?:maps|url)|maps\.google\.[^/]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i;

const OBS_PREFIX =
  /^(?:obs(?:erva(?:ç|c)[aã]o)?|observa[cç][oõ]es?|ponto\s+de\s+refer[eê]ncia|refer[eê]ncia|complemento|instru(?:ç|c)[aã]o|instru[cç][oõ]es?|port[aã]o|nota)\s*:\s*/i;

const INSTRUCTION =
  /\b(?:ap(?:to|artamento)?\.?|bloco|casa|fundos|andar|sala|lote|quadra|port[aã]o|interfone|ligar|chamar|entrada|esquina|em frente|ao lado|pr[oó]ximo|casa de|deixar|tocar|buzinar|sem cebola|sem salada|retirar|adicionar|caprichar|separar|mandar|enviar)\b/i;

const ITEM_LINE = /^\s*\d{1,2}\s*[x×]\s+\p{L}/iu;

const DRINK_WORD =
  /\b(?:bebida|bebidas|coca(?:-cola)?|guaran[aá]|fanta|sprite|suco|refrigerante|cerveja|heineken|[aá]gua(?:\s+mineral)?|schweppes|del\s+valle|kuat|pepsi)\b/i;

const FINANCIAL =
  /\b(?:r\$|valor|total|pagamento|pago|paga|pix|cart[aã]o|cr[eé]dito|d[eé]bito|dinheiro|troco|cupom|subs[ií]dio|desconto|cliente\s+paga|cobrar)\b/i;

const emptyResult = (): ParsedIfoodOrder => ({
  orderId: '',
  ifoodId: '',
  confirmationCode: '',
  customerName: '',
  phone: '',
  address: '',
  mapsLink: '',
  isPaid: false,
  paymentMethod: null,
  value: '',
  customerCharge: '',
  subsidy: '',
  changeFor: '',
  drinks: [],
  observations: [],
  routeNumber: '',
  motoboyHint: '',
});

const spaces = (value: string) =>
  value
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();

const normalized = (value: string) =>
  spaces(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

const normalizedComparable = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const digitsOnly = (value: string) =>
  value.replace(/\D/g, '');

const looksLikeBrazilianPostal = (value: string) => {
  const digits = digitsOnly(value);
  return digits.length === 8 && POSTAL.test(value);
};

function editDistance(a: string, b: string) {
  const left = normalizedComparable(a);
  const right = normalizedComparable(b);
  const row = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const hold = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (left[i - 1] === right[j - 1] ? 0 : 1));
      prev = hold;
    }
  }
  return row[right.length];
}

function longestKnownMatch(source: string, values: string[] = []) {
  const comparable = normalizedComparable(source);
  const haystack = ` ${comparable} `;
  const exact = [...values].filter(Boolean).sort((a,b)=>b.length-a.length).find(candidate => {
    const needle = normalizedComparable(candidate);
    return needle.length >= 3 && haystack.includes(` ${needle} `);
  });
  if (exact) return exact;

  // Fuzzy conservador: acento/pontuação já foram removidos; aqui toleramos
  // um pequeno erro de digitação apenas quando a linha parece ser um nome.
  if (!comparable || comparable.length < 4 || comparable.length > 48 || /\d/.test(comparable)) return '';
  let best = ''; let bestScore = 0;
  for (const candidate of values.filter(Boolean)) {
    const target = normalizedComparable(candidate);
    if (target.length < 4 || Math.abs(target.length - comparable.length) > 3) continue;
    const distance = editDistance(comparable, target);
    const score = 1 - distance / Math.max(comparable.length, target.length);
    if (score > bestScore) { bestScore = score; best = candidate; }
  }
  return bestScore >= 0.84 ? best : '';
}

function explicitIfoodId(line: string) {
  if (/\bcep\b/i.test(line)) return '';

  const patterns = [
    /\b(?:id\s*(?:ifood|do\s+ifood|do\s+pedido)?|ifood(?:\s+id)?)\s*[:#-]?\s*(\d{4})[\s.-]?(\d{4})\b/i,
    /\b(?:identificador)\s*[:#-]?\s*(\d{4})[\s.-]?(\d{4})\b/i,
  ];

  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) return [match[1], match[2]].filter(Boolean).join('');
  }

  return '';
}

function explicitOrderNumber(line: string) {
  if (POSTAL.test(line)) return '';

  const patterns = [
    /\b(?:n[º°o.]?\s*(?:do\s+)?pedido|pedido(?:\s*n[º°o]\.?)?|order)\s*[:#-]?\s*#?\s*(\d{3,6})\b/i,
    /(?:^|\s)#(\d{3,6})\b/,
  ];

  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) return match[1];
  }

  return '';
}

function explicitConfirmationCode(line: string) {
  if (POSTAL.test(line)) return '';

  const match = line.match(
    /\b(?:c[oó]d(?:igo)?(?:\s+de\s+confirma[cç][aã]o)?|confirma[cç][aã]o)\s*[:#-]?\s*(\d{4})\b/i,
  );

  return match?.[1] || '';
}

function safeEightDigitCandidate(line: string) {
  if (
    STREET.test(line) ||
    POSTAL.test(line) ||
    /\bcep\b/i.test(line) ||
    /\b(?:telefone|celular|whats?app|zap)\b/i.test(line) ||
    /\btotal\b|r\$/i.test(line)
  ) {
    return '';
  }

  // Bare eight digits are ambiguous (CEP, IDs, fragments). Only labelled
  // IDs or a recognised pair may establish identity; no loose fallback.
  const candidates = /^\s*(?:ifood\s*[:#-]?\s*)(\d{8})\s*$/i.exec(line)?.slice(1) || [];

  return candidates.length === 1
    ? candidates[0]
    : '';
}

const numberValue = (value: string) => {
  const clean = value.replace(/\s/g, '');
  return Number(
    clean.includes(',')
      ? clean.replace(/\./g, '').replace(',', '.')
      : clean,
  );
};

const currency = (value: number) =>
  value.toFixed(2).replace('.', ',');

const TENDER_FORM='(dinheiro|cart[aã]o(?:\\s+de\\s+(?:cr[eé]dito|d[eé]bito))?|cr[eé]dito|d[eé]bito|pix)';
// Sem "R$" o valor precisa ter centavos, para quantidade nunca virar dinheiro.
const TENDER_MONEY='(?:R\\$\\s*(\\d+(?:\\.\\d{3})*(?:[.,]\\d{1,2})?)|(\\d+(?:\\.\\d{3})*[.,]\\d{2}))';
const TENDER_HEAD='^[-•*\\s]*(?:(?:forma\\s+de\\s+)?pagamento\\s*:\\s*|valor\\s*:\\s*)?';
const AMOUNT_THEN_FORM=new RegExp(TENDER_HEAD+TENDER_MONEY+'\\s*(?:\\(\\s*'+TENDER_FORM+'\\s*\\)|(?:(?:em|no|na)\\s+)?'+TENDER_FORM+')(?=$|\\s*[,;|\\-–·.(]|\\s+(?:com\\s+)?troco)','i');
const FORM_THEN_AMOUNT=new RegExp(TENDER_HEAD+TENDER_FORM+'\\s*[:\\-–]\\s*'+TENDER_MONEY+'(?![\\d.,])','i');

export function tenderEvidence(lines: readonly string[]): { form: string; amount: string }[] {
  const found = new Map<string, { form: string; amount: string }>();
  for (const line of lines) {
    if (/\b(?:pago|paga|online|antecipad[oa])\b/i.test(line)) continue;
    const after = line.match(AMOUNT_THEN_FORM), before = after ? null : line.match(FORM_THEN_AMOUNT);
    const amount = after ? after[1] || after[2] : before ? before[2] || before[3] : '';
    const form = after ? after[3] || after[4] : before ? before[1] : '';
    if (!amount || !(numberValue(amount) > 0)) continue;
    const entry = { form: form.toLowerCase(), amount: currency(numberValue(amount)) };
    found.set(entry.form + entry.amount, entry);
  }
  return [...found.values()];
}

function addUnique(target: string[], value: string) {
  const clean = spaces(value)
    .replace(/^[-–—,;]+|[-–—,;]+$/g, '')
    .trim();

  const key = normalized(clean);

  if (
    clean &&
    !target.some((item) => normalized(item) === key)
  ) {
    target.push(clean);
  }
}

function mapUrl(line: string) {
  return (
    (line.match(URL) ?? [])
      .find((value) => MAP_HOST.test(value))
      ?.replace(/[),.;]+$/, '') ?? ''
  );
}

function idTokens(line: string) {
  if (
    STREET.test(line) ||
    POSTAL.test(line) ||
    /\bcep\b/i.test(line) ||
    /\b(?:telefone|celular|whats?app|zap)\b/i.test(line) ||
    /\btotal\b|r\$/i.test(line)
  ) {
    return [];
  }

  return line
    .replace(/\D+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function looksLikeCustomerNameLine(line: string) {
  const clean = spaces(line.replace(/^[-•*]\s*/, ''));
  if (!clean || clean.length < 2 || clean.length > 64) return false;
  if (/\d/.test(clean) || /https?:\/\//i.test(clean) || STREET.test(clean) || POSTAL.test(clean)) return false;
  if (FINANCIAL.test(clean) || OBS_PREFIX.test(clean) || INSTRUCTION.test(clean) || DRINK_WORD.test(clean)) return false;
  if (/\b(?:pedido|ifood|c[oó]digo|id|rota|motoboy|entregador|cep|bairro|total)\b/i.test(clean)) return false;
  const words = clean.split(/\s+/).filter(Boolean);
  return words.length >= 1 && words.length <= 6 && words.every((word) => /^[A-Za-zÀ-ÿ'.-]+$/.test(word));
}

function cleanAddress(
  source: string,
  observations: string[],
  fallbackNeighborhood?: string,
) {
  const value = source
    .replace(/^end(?:ere[cç]o)?\s*:\s*/i, '')
    .trim();

  const result = canonicalizeOperationalAddress(
    value,
    fallbackNeighborhood,
  );

  result.observations.forEach((item) =>
    addUnique(observations, item),
  );

  return result.address;
}

function looksLikeAddress(line: string) {
  if (!line || POSTAL_ONLY.test(line)) return false;
  if (STREET.test(line)) return true;
  if (/^end(?:ere[cç]o)?\s*:/i.test(line)) return true;

  if (
    DRINK_WORD.test(line) ||
    FINANCIAL.test(line) ||
    OBS_PREFIX.test(line)
  ) {
    return false;
  }

  const hasHouseNumber =
    /(?:^|[,\s])\d{1,5}[A-Za-z]?(?=\s*(?:$|[-,/]))/.test(
      line.replace(POSTAL, ' '),
    );

  const hasAddressSeparator =
    /,\s*\d{1,5}[A-Za-z]?\b/.test(line) ||
    /\s[-–—]\s/.test(line);

  const hasGeoWord =
    /\b(?:bairro|residencial|vila|jardim|centro|condom[ií]nio|setor)\b/i.test(
      line,
    );

  return (
    hasHouseNumber &&
    (hasAddressSeparator || hasGeoWord) &&
    /[A-Za-zÀ-ÿ]{3}/.test(line)
  );
}

function explicitNeighborhood(line: string) {
  const match = line.match(
    /^(?:bairro|setor)\s*:?\s*(.+)$/i,
  );

  if (!match) return '';

  const value = spaces(
    match[1].replace(POSTAL, ' '),
  );

  if (
    !value ||
    POSTAL.test(value) ||
    /^\d[\d\s.-]*$/.test(value)
  ) {
    return '';
  }

  return value;
}

/** Frases que dizem que não há nada a receber do cliente. */
const NO_COLLECT = /\b(?:nao (?:(?:precisa|deve|e necessario|e preciso) )?(?:cobrar|receber)(?: (?:do cliente|na entrega|nada|nenhum valor))+|(?:nao (?:(?:precisa|deve) )?(?:cobrar|receber))(?=\s*(?:[.!)]|$))|nada a (?:cobrar|receber)|sem cobranca (?:na entrega|do cliente)|(?:valor a )?(?:cobrar|receber)(?: do cliente)?(?: na entrega)?\s*[:=-]?\s*r\$\s*0(?:[.,]00)?(?![\d.,]))/g;
/** Pagamento já feito, escrito sem a palavra "pago". */
const PAID_ONLINE = /\b(?:pagamento antecipado|pago antecipadamente|pagamento (?:ja )?(?:realizado|efetuado|feito) (?:online|pelo app|pelo ifood|no app|no site|via app|via ifood)|pagamento (?:online|pelo app|pelo ifood|via ifood)|(?:forma de )?pagamento\s*[:=-]\s*online)\b/;
/** Ainda não pago, pendente ou recusado: vence qualquer palavra de pagamento na mesma linha. */
const NOT_PAID = /\b(?:nao (?:(?:esta|foi) )?pag[oa]|(?:ainda nao|aguardando|aguarda)\b[^.]{0,30}\bpag\w*|pagamento(?: online| pelo app| no app| antecipado)? (?:pendente|recusado|negado|nao (?:foi )?(?:aprovado|confirmado|autorizado)|em analise|cancelado|necessario|recomendado|obrigatorio)|pix\s+pendente|pix a pagar|pagar (?:online|(?:no )?pix|na entrega|no local)|a pagar|cobrar na entrega)\b/;
/** "Cliente paga" é o que ainda será pago; "iFood paga" é o cupom. Nenhum dos dois quita o pedido. */
const WILL_PAY = /\b(?:cliente (?:vai )?pag(?:a|ar)|ifood paga)\b/g;
const CHARGE_DUE = /\bcobrar\b[^\n]*?r\$\s*(?!0(?:[.,]00)?(?![\d.,]))\d/;
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

function parsePayment(
  line: string,
  result: ParsedIfoodOrder,
) {
  const normalized = line
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

  const negative = NOT_PAID.test(normalized.replace(NO_COLLECT, ' '));

  if(/^\s*(?:cupom|subsidio|desconto|ifood\s+paga|ifood\s+subsidia)\b/.test(normalized))return;
  const cash = /\b(?:dinheiro|troco|voltar)\b/.test(normalized);
  const card =
    /\b(?:cartao|credito|debito|maquininha)\b/.test(normalized);
  const pix = /\bpix\b/.test(normalized);

  const explicitPaid =
    !negative &&
    /\b(?:pago|paga|quitado|recebido|pagamento\s+(?:online|pago|confirmado|aprovado|ok)|pedido\s+pago|ja\s+pago|pago\s+(?:no\s+app|online)|pix\s+(?:pago|confirmado|aprovado|recebido|ok)|pagou\s+(?:no\s+)?pix)\b/.test(normalized.replace(WILL_PAY, ' '));

  if (card) {
    result.paymentMethod = 'cartao';
    result.isPaid = explicitPaid;
    result.changeFor = '';
    return;
  }

  if (cash) {
    result.paymentMethod = 'dinheiro';
    result.isPaid = explicitPaid;
    return;
  }

  if (pix) {
    result.paymentMethod = 'pix';
    result.isPaid = explicitPaid;
    result.changeFor = '';
    return;
  }

  // "Pago" informa a situação, não a forma: nunca se inventa Pix nem Dinheiro.
  if (explicitPaid) {
    result.isPaid = true;
    result.changeFor = '';
  }
}

function parseRouteHint(
  line: string,
  result: ParsedIfoodOrder,
) {
  const route = line.match(
    /\brota\s*(?:n[ºo°.]?\s*)?(\d{1,2})\b/i,
  );

  if (route) result.routeNumber ||= route[1];

  const motoboy = line.match(
    /\b(?:motoboy|entregador)\s*[:\-]?\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' -]{1,40})$/i,
  );

  if (motoboy) {
    result.motoboyHint ||= spaces(motoboy[1]);
  }
}

function parseFinancial(
  line: string,
  result: ParsedIfoodOrder,
) {
  // V43 — prioridade semântica do troco.
  // "troco para 100" = cliente entrega 100.
  // "50 troco 50" = pedido 50 + troco solicitado 50 => entrega 100.
  const explicitChangeFor = line.match(
    /\btroco\s*(?:para|pra|pro|p\/?|de)\s*:?\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
  );

  if (explicitChangeFor) {
    const tendered = numberValue(explicitChangeFor[1]);
    if (tendered > 0) {
      result.paymentMethod = 'dinheiro';
      result.isPaid = false;
      result.changeFor = currency(tendered);
    }
  }

  const directReturnedChange = !explicitChangeFor
    ? line.match(
        /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)[\s\S]{0,32}?\btroco\s*(?:de\s*)?(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)(?!\s*(?:para|pra|pro|p\/?))/i,
      )
    : null;

  if (directReturnedChange && !result.changeFor) {
    const base = numberValue(directReturnedChange[1]);
    const returnedChange = numberValue(directReturnedChange[2]);
    if (base > 0 && returnedChange >= 0) {
      result.paymentMethod = 'dinheiro';
      result.isPaid = false;
      result.customerCharge ||= currency(base);
      result.value ||= currency(base);
      result.changeFor = currency(base + returnedChange);
    }
  }

  const explicit = line.match(
    /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:[,;|-]\s*)?(?:em\s+)?(?:dinheiro\s*)?(?:com\s+)?troco\s+(?:para|pra|pro|p\/?|de)\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
  );

  if (explicit) {
    const base = numberValue(explicit[1]);
    const tendered = numberValue(explicit[2]);

    if (Number.isFinite(base)) {
      result.customerCharge ||= currency(base);
      result.value ||= currency(base);
    }

    if (Number.isFinite(tendered)) {
      result.changeFor = currency(tendered);
    }
  }

  const tokens = [
    ...line.matchAll(
      /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/gi,
    ),
  ].map((match) => ({
    value: numberValue(match[1]),
    index: match.index ?? 0,
  }));

  const changeIndex = line.search(
    /\b(?:troco|voltar)\b/i,
  );

  const baseToken = tokens.find(
    (token) =>
      changeIndex < 0 || token.index < changeIndex,
  );

  if (
    !result.customerCharge &&
    /\b(?:valor|pagamento|pago|pix|cart[aã]o|dinheiro|troco|voltar|cobrar|cliente\s+paga)\b/i.test(
      line,
    ) && !/^\s*(?:cupom|subs[ií]dio|desconto|ifood\s+paga|ifood\s+subsidia)\b/i.test(line) &&
    baseToken &&
    Number.isFinite(baseToken.value)
  ) {
    result.customerCharge = currency(baseToken.value);
    result.value ||= result.customerCharge;
  }

  const base = result.customerCharge
    ? numberValue(result.customerCharge)
    : baseToken?.value;

  const tendered = line.match(
    /\btroco\s+(?:para|pra|pro|p\/?|de)\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
  );

  const returned =
    line.match(
      /\b(?:troco|voltar)\s*(?!para\b|pra\b|pro\b|p\/?\b|de\b)(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
    ) ||
    line.match(
      /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s+de\s+troco\b/i,
    );

  if (!result.changeFor && tendered) {
    const value = numberValue(tendered[1]);
    if (Number.isFinite(value)) {
      result.changeFor = currency(value);
    }
  } else if (
    !result.changeFor &&
    returned &&
    Number.isFinite(base)
  ) {
    const value = numberValue(returned[1]);
    if (Number.isFinite(value)) {
      result.changeFor = currency(
        (base as number) + value,
      );
    }
  }

  const subsidy =
    line.match(
      /\b(?:cupom|subs[ií]dio|desconto\s+ifood|ifood\s+paga|ifood\s+subsidia)\s*[:\-]?\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
    ) ||
    line.match(
      /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:de\s+)?(?:cupom|subs[ií]dio)\b/i,
    );

  if (subsidy) {
    const value = numberValue(subsidy[1]);

    if (Number.isFinite(value) && value >= 0) {
      result.subsidy = currency(value);

      if (result.customerCharge) {
        const charge = numberValue(
          result.customerCharge,
        );

        if (Number.isFinite(charge)) {
          result.value = currency(charge + value);
        }
      }
    }
  }

  const total = line.match(
    /\b(?:valor\s+total|total\s+do\s+pedido|total)\s*[:\-]?\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
  );

  if (total && !/\btroco\b/i.test(line)) {
    const value = numberValue(total[1]);

    if (Number.isFinite(value)) {
      result.value = currency(value);

      if (
        !result.customerCharge &&
        !result.subsidy
      ) {
        result.customerCharge = result.value;
      }
    }
  }
}

function reconcileCashChangeFromWholeText(
  text: string,
  result: ParsedIfoodOrder,
) {
  const normalized = spaces(text.replace(/\r?\n/g, ' '));

  // R179: "troco para" informa o valor entregue, inclusive quando
  // o valor do pedido está em outra linha. Nunca confundir com troco a devolver.
  // Protege valores explícitos já conciliados e pagamentos não monetários.
  const requestedTender = normalized.match(
    /\btroco\s*(?:para|pra|pro|p\/?)\s*:?\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
  );
  if (requestedTender && result.paymentMethod !== 'cartao' && result.paymentMethod !== 'pix') {
    const tender = numberValue(requestedTender[1]);
    const before = normalized.slice(0, requestedTender.index);
    const priorAmounts = [...before.matchAll(/r\$\s*(\d+(?:[.,]\d{1,2})?)/gi)];
    const evidentCharge = priorAmounts.length === 1 ? priorAmounts[0][1] : '';
    const charge = numberValue(result.customerCharge || result.value || evidentCharge);
    if (tender > 0 && charge > 0 && tender >= charge) {
      result.paymentMethod = 'dinheiro';
      result.isPaid = false;
      result.customerCharge ||= currency(charge);
      result.value ||= result.customerCharge;
      result.changeFor = currency(tender);
      return;
    }
  }

  // Contrato operacional:
  // "27 troco para 30" => cliente paga 27 e entrega 30.
  // "27 troco 3"      => cliente paga 27 e precisa receber 3; entrega 30.
  const explicitTendered = normalized.match(
    /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:[,;|\-]\s*)?(?:em\s+)?(?:dinheiro\s*)?(?:com\s+)?\(?\s*troco\s*(?:para|pra|pro|p\/?|de)\s*:?\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
  );

  if (explicitTendered) {
    const charge = numberValue(explicitTendered[1]);
    const tendered = numberValue(explicitTendered[2]);
    if (charge > 0 && tendered >= charge) {
      result.paymentMethod = 'dinheiro';
      result.isPaid = false;
      result.customerCharge = currency(charge);
      result.value ||= result.customerCharge;
      result.changeFor = currency(tendered);
      return;
    }
  }

  const returnedChange = normalized.match(
    /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:[,;|\-]\s*)?(?:em\s+)?(?:dinheiro\s*)?(?:com\s+)?\(?\s*troco\s*(?!para\b|pra\b|pro\b|p\/?\b|de\b):?\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
  );

  if (returnedChange) {
    const charge = numberValue(returnedChange[1]);
    const change = numberValue(returnedChange[2]);
    if (charge > 0 && change >= 0) {
      result.paymentMethod = 'dinheiro';
      result.isPaid = false;
      result.customerCharge = currency(charge);
      result.value ||= result.customerCharge;
      result.changeFor = currency(charge + change);
    }
  }
}

export function parseIfoodOrderText(
  text: string,
  context: IfoodParserContext = {},
): ParsedIfoodOrder {
  const result = emptyResult();
  text = normalizeSpokenMoney(text);

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let idLine = -1;
  let authoritativeName='';

  /*
   * Memória operacional:
   * bairros e clientes já cadastrados são evidência, não hardcode.
   * Um cadastro novo passa a ajudar o parser automaticamente.
   */
  let neighborhood = ''; // Only infer from address evidence, never notes/another customer.

  // Cliente conhecido não é inferido do texto inteiro.
  // O nome só ganha autoridade em linha explícita ou na posição esperada
  // depois do cabeçalho do pedido.

  // Primeira passada: IDs reservados e link do Maps.
  const detachedIds = findDetachedIfoodIdentifiers(text);
  lines.forEach((line, index) => {
    const url = mapUrl(line);

    if (url) result.mapsLink = url;

    const header = explicitIfoodHeader(line);
    if (header) {
      result.orderId ||= header.orderId;
      result.ifoodId ||= header.ifoodId;
      if ('customerName' in header && typeof header.customerName === 'string') {
        if(authoritativeName&&normalizedComparable(authoritativeName)!==normalizedComparable(header.customerName))result.identityReview=true;
        authoritativeName ||= header.customerName;
        result.customerName ||= header.customerName;
      }
      if (idLine < 0) idLine = index;
      return;
    }

    // V85: dois identificadores em linhas distintas, sem depender da ordem.
    // Só aceitamos linhas inteiramente numéricas e adjacentes para não
    // capturar telefone, CEP, valores ou número do endereço.
    if (!result.orderId || !result.ifoodId) {
      const current = line.trim().match(/^#?(\d{4}|\d{8})$/)?.[1];
      const adjacent = lines[index + 1]?.trim().match(/^#?(\d{4}|\d{8})$/)?.[1];
      if (current && adjacent && current.length !== adjacent.length && !/^(?:cep|telefone|celular|whats?app|zap|c[oó]digo(?: de confirma[cç][aã]o)?)\s*:?\s*$/i.test(lines[index-1]||'')) {
        result.orderId ||= current.length === 4 ? current : adjacent;
        result.ifoodId ||= current.length === 8 ? current : adjacent;
        if (idLine < 0) idLine = index;
      }
    }

    const explicitId = explicitIfoodId(line);
    const explicitOrder = explicitOrderNumber(line);
    const explicitCode = explicitConfirmationCode(line);

    if (explicitId) {
      result.ifoodId ||= explicitId;
      if (idLine < 0) idLine = index;
    }

    if (explicitOrder) {
      result.orderId ||= explicitOrder;
    }

    if (explicitCode) {
      result.confirmationCode ||= explicitCode;
    }

    /*
     * Fallback legado, agora protegido:
     * um número de 8 dígitos só concorre a ID se a linha não
     * for CEP/endereço/telefone/financeiro.
     */
    const fallbackId =
      !result.ifoodId
        ? safeEightDigitCandidate(line)
        : '';

    if (fallbackId) {
      result.ifoodId = fallbackId;
      if (idLine < 0) idLine = index;
    }

    if (!result.orderId || !result.confirmationCode) {
      const tokens = idTokens(line);
      const short = tokens.filter(
        (token) =>
          token.length === 4 ||
          token.length === 5,
      );

      if (!result.orderId && (idLine === index || tokens.some((token) => token.length === 8))) {
        result.orderId =
          short.find(
            (token) =>
              token !== result.confirmationCode,
          ) ?? '';
      }

      if (!result.confirmationCode && idLine === index) {
        result.confirmationCode =
          short.find(
            (token) =>
              token.length === 4 &&
              token !== result.orderId,
          ) ?? '';
      }
    }
  });

  if (detachedIds) {
    result.orderId ||= detachedIds.orderId;
    result.ifoodId ||= detachedIds.ifoodId;
  }

  lines.forEach((original, index) => {
    const line = spaces(
      original.replace(URL, ' '),
    );

    if (!line || index === idLine || explicitIfoodHeader(line) || explicitIfoodId(line) || explicitOrderNumber(line) || explicitConfirmationCode(line) || /^#?\d{4,8}$/.test(line)) return;

    // CEP isolado nunca é endereço, bairro, bebida ou número da casa.
    if (POSTAL_ONLY.test(line)) return;

    const nb = explicitNeighborhood(line);

    if (nb) {
      neighborhood = nb;
      return;
    }

    if (/^(?:cliente|nome)\s*:/i.test(line)) {
      const name=line.replace(/^(?:cliente|nome)\s*:\s*/i,'').trim();
      if(authoritativeName&&name&&normalizedComparable(authoritativeName)!==normalizedComparable(name))result.identityReview=true;
      if(name){authoritativeName ||= name;result.customerName=name;}
      return;
    }

    if (OBS_PREFIX.test(line)) {
      addUnique(result.observations,line.replace(OBS_PREFIX,''));
      return;
    }
    // Linha de item do pedido é observação, jamais endereço ou cliente.
    if (ITEM_LINE.test(line) && !STREET.test(line) && !DRINK_WORD.test(line)) {
      addUnique(result.observations, line);
      return;
    }
    // Endereço vem antes de bebida para impedir que "123 Lote..."
    // ou textos semelhantes sejam classificados como volume.
    if (looksLikeAddress(line)) {
      const parsedAddress = cleanAddress(
        original,
        result.observations,
        neighborhood || longestKnownMatch(original,context.knownNeighborhoods) || undefined,
      );

      // Uma linha de item ("1x Combo - Casa 2") não substitui um endereço com logradouro.
      if (parsedAddress && (STREET.test(line) || !result.address || !STREET.test(result.address))) {
        result.address = parsedAddress;
      }

      return;
    }

    if (!result.customerName && looksLikeCustomerNameLine(line)) {
      const cleanedCandidate = line.replace(/^[-•*]\s*/, '').trim();
      // O nome copiado do iFood e autoridade textual, nunca o nome mais proximo
      // de cadastros antigos; preservado mesmo quando aparece antes ou várias linhas após o ID.
      result.customerName = cleanedCandidate;
      return;
    }

    const phone = line.match(
      /^(?:(?:telefone|celular|whats?app|zap|contato|fone)\s*[:\-]?\s*)?((?:\+?55\s*)?\(?\d{2}\)?\s*\d{4,5}[-\s]?\d{4})\s*$/i,
    )?.[1];

    if (
      phone &&
      !result.phone &&
      !POSTAL.test(line)
    ) {
      let digits = phone.replace(/\D/g, '');
      if (digits.startsWith('55') && digits.length >= 12) {
        digits = digits.slice(2);
      }

      // Celular brasileiro antigo com DDD + 8 dígitos:
      // insere o nono dígito somente quando o primeiro dígito local
      // é compatível com celular, sem alterar telefone fixo.
      if (digits.length === 10 && /^[1-9]{2}[6-9]/.test(digits)) {
        digits = `${digits.slice(0, 2)}9${digits.slice(2)}`;
      }

      if (digits.length >= 10 && digits.length <= 11) {
        result.phone = digits;
      }
    }

    if (
      INSTRUCTION.test(line) &&
      !FINANCIAL.test(line)
    ) {
      addUnique(result.observations, line);
      return;
    }

    // Bebida exige evidência lexical explícita.
    // "2 L" sozinho não é mais suficiente.
    if (
      DRINK_WORD.test(line) &&
      !POSTAL.test(line)
    ) {
      addUnique(
        result.drinks,
        line.replace(
          /^[-•*]\s*/,
          '',
        ),
      );
      return;
    }

    parseRouteHint(line, result);

    if (
      result.routeNumber &&
      /\brota\b/i.test(line)
    ) {
      return;
    }

    parsePayment(line, result);
    // A standalone currency line is a real amount; do not turn product
    // quantity, telephone, fee or address into customer charge.
    const standaloneMoney=line.match(/^r\$\s*(\d+(?:[.,]\d{1,2})?)\s*$/i);
    if(standaloneMoney&&!result.customerCharge){result.customerCharge=currency(numberValue(standaloneMoney[1]));result.value||=result.customerCharge;}
    if(!/^(?:taxa|frete|subtotal|entrega)\b/i.test(line))parseFinancial(line, result);
  });

  if (result.address && neighborhood) {
    result.address = cleanAddress(
      `${result.address} - ${neighborhood}`,
      result.observations,
      neighborhood,
    );
  }

  // Invariante final: CEP completo nunca pertence ao endereço operacional.
  // O formato sem hífen só é removido quando veio rotulado como CEP; assim
  // um identificador numérico de 8 dígitos não é apagado por acidente.
  if (result.address) {
    result.address = stripPostalResidue(result.address);
  }

  // Taxa de entrega só com rótulo inequívoco; "Entrega: R$" pode ser outra coisa.
  const fees=new Set(lines.filter(line=>!OBS_PREFIX.test(line)).flatMap(line=>{
    const clean=line.replace(/^[-•*\s]+/,'');
    const paid=clean.match(/^(?:taxa\s+de\s+entrega|frete)\s*[:\-–]?\s*r\$\s*(\d+(?:[.,]\d{1,2})?)\s*$/i);
    if(paid)return [currency(numberValue(paid[1]))];
    return /^(?:(?:taxa\s+de\s+entrega|frete)\s*[:\-–]?\s*(?:gr[aá]tis|gratuit[ao])|entrega\s+gr[aá]tis)\s*[.!]?$/i.test(clean)?['0,00']:[];
  }));
  if(fees.size===1)result.deliveryFee=Array.from(fees)[0];

  // Última reconciliação sobre o texto inteiro. Isso impede que a ordem
  // das linhas ou outro detector apague a semântica explícita do troco.
  // Whole-text cash recovery may join financial lines only, never street
  // numbers, IDs or another block into a monetary expression.
  const financialLines=lines.filter(line=>!OBS_PREFIX.test(line)&&!looksLikeAddress(line)&&!explicitIfoodHeader(line)&&!explicitIfoodId(line)&&!explicitOrderNumber(line)&&!explicitConfirmationCode(line)&&(/\b(?:troco|voltar|dinheiro|valor|total|cliente\s+paga|pagamento)\b/i.test(line)||/^r\$\s*\d/i.test(line)));
  reconcileCashChangeFromWholeText(financialLines.join('\n'), result);
  // Situação do pagamento pelo texto inteiro: a ordem das linhas não decide.
  const spoken=lines.filter(line=>!OBS_PREFIX.test(line)&&!looksLikeAddress(line)).map(plain);
  const collected=spoken.map(line=>line.replace(NO_COLLECT,' '));
  const settled=result.isPaid||spoken.some((line,i)=>line!==collected[i].trim()||PAID_ONLINE.test(line)||/\b(?:pago|quitado)\b/.test(collected[i]));
  const unpaid=collected.some(line=>NOT_PAID.test(line));
  if(settled){
    // Pago junto de cobrança, pendência ou troco é contradição: a pessoa decide.
    if(unpaid||collected.some(line=>CHARGE_DUE.test(line))||result.changeFor){result.isPaid=false;result.paymentReview=true;}
    else result.isPaid=true;
  } else if(unpaid) result.isPaid=false;
  if(result.paymentMethod==='dinheiro'&&!result.isPaid&&result.changeFor&&!result.customerCharge){result.changeFor='';result.cashChangeReview=true;}
  // Labelled finance has authority independent of line order. A coupon
  // is not a customer charge. Never silently double-add a subsidy.
  const amountPattern='((?:\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:[.,]\\d{1,2})?)';
  const moneyEvidence=(prefix:string)=>{const re=new RegExp('^'+prefix+'\\s*[:\\-]?\\s*(?:R\\$\\s*)?'+amountPattern+'(?:\\s|$)','i');return [...new Set(lines.flatMap(line=>{const m=line.match(re);return m?[currency(numberValue(m[1]))]:[];}))];};
  const charges=moneyEvidence('(?:cliente\\s+paga|valor\\s+a\\s+(?:cobrar|receber|pagar)|a\\s+cobrar|cobrar|valor\\s+do\\s+cliente)').filter(value=>value!=='0,00');
  const subsidies=moneyEvidence('(?:cupom(?:\\s+ifood)?|subs[ií]dio|desconto\\s+ifood|ifood\\s+paga|ifood\\s+subsidia)');
  const totals=moneyEvidence('(?:valor\\s+total|total(?:\\s+do\\s+pedido)?|valor\\s+bruto)');
  // Compact format: the exact commercial pair plus a separately recognized customer
  // and the immediately following amount establish its role, never an address or ID.
  const compactHeader=lines.findIndex(line=>Boolean(explicitIfoodHeader(line)));
  const compactName=compactHeader>=0&&Boolean(result.customerName)&&normalizedComparable(lines[compactHeader+1]||'')===normalizedComparable(result.customerName);
  const compactLine=compactName?lines[compactHeader+2]:'';
  const compactMatch=compactLine?.match(/^(?:(pago)\s+)?(R\$\s*)?(\d{1,6}(?:[.,]\d{1,2})?)(?:\s+(pago))?$/i);
  if(compactMatch&&(compactMatch[1]||compactMatch[2]||compactMatch[4]||/[.,]/.test(compactMatch[3])||compactMatch[3].length<=3)){
    const compactAmount=currency(numberValue(compactMatch[3]));
    if(!charges.includes(compactAmount))charges.push(compactAmount);
  }

  // O valor escrito junto da forma ("2,00 (Dinheiro)", "Pix: 12,00") é a cobrança
  // do cliente, com ou sem "R$". Total e cupom continuam separados.
  const tenders=tenderEvidence(lines);
  if(!charges.length&&tenders.length){
    const fits=tenders.every(t=>totals.length!==1||numberValue(t.amount)<=numberValue(totals[0]));
    if(tenders.length===1&&fits)charges.push(tenders[0].amount);
    // Duas formas ou dois valores: dividir é decisão da pessoa, nunca palpite.
    else if(tenders.length>1){result.financialReview=true;charges.push(...tenders.map((_,i)=>'conferir'+i));}
  }
  if(charges.length>1||subsidies.length>1||totals.length>1){result.financialReview=true;result.customerCharge='';result.value='';result.changeFor='';if(subsidies.length>1)result.subsidy='';}
  else if(charges.length===1){result.customerCharge=charges[0];if(subsidies.length===1)result.subsidy=subsidies[0];result.value=currency(numberValue(result.customerCharge)+numberValue(result.subsidy||'0'));if(totals.length===1&&numberValue(totals[0])!==numberValue(result.value))result.financialReview=true;}
  else if(subsidies.length===1){result.subsidy=subsidies[0];const direct=lines.filter(line=>!/^\s*(?:cupom|subs[ií]dio|desconto|ifood\s+paga|ifood\s+subsidia|total|valor\s+total)\b/i.test(line)).some(line=>/\b(?:dinheiro|cart[aã]o|pix)\b/i.test(line)&&/r\$\s*\d/i.test(line));if(!direct){result.customerCharge='';result.value='';result.changeFor='';result.financialReview=true;}}
  else if(totals.length===1){result.customerCharge=totals[0];result.value=totals[0];}
  if (!result.customerCharge && result.value) {
    result.customerCharge = result.value;
  }
  // Explicit tender below the charge is inconsistent; never persist a fictional cash amount.
  if (result.paymentMethod === 'dinheiro' && result.changeFor && result.customerCharge &&
      numberValue(result.changeFor) < numberValue(result.customerCharge)) {
    result.changeFor = '';
    result.cashChangeReview = true;
  }

  if (
    result.subsidy &&
    result.customerCharge
  ) {
    const charge = numberValue(
      result.customerCharge,
    );
    const subsidy = numberValue(result.subsidy);

    if (
      Number.isFinite(charge) &&
      Number.isFinite(subsidy)
    ) {
      result.value = currency(charge + subsidy);
    }
  }

  if(result.financialReview){result.customerCharge='';result.value='';result.changeFor='';}
  if(result.identityReview){result.customerName='';result.address='';result.phone='';result.mapsLink='';result.observations=[];}
  return result;
}

export function parseIfoodOrdersText(
  text: string,
  context: IfoodParserContext = {},
): ParsedIfoodOrder[] {
  if(!text.trim()||text.length>16000)return [];
  const lines = text.split(/\r?\n/);

  /*
   * V31.2 — um bloco de pedido só pode começar por um ID iFood
   * plausível. O detector antigo aceitava qualquer token de 8
   * dígitos retornado por idTokens(), permitindo que números
   * estranhos partissem o texto em pedidos falsos.
   *
   * CEP continua sendo domínio reservado: explicitIfoodId() e
   * safeEightDigitCandidate() já o rejeitam antes daqui.
   */
  const headers: Array<{index:number;id:string}>=[];
  for(let index=0;index<lines.length;index++){
    const line=lines[index];
    const header=explicitIfoodHeader(line);
    const adjacent=line.trim().match(/^#?(\d{4}|\d{8})$/)?.[1];
    const following=lines[index+1]?.trim().match(/^#?(\d{4}|\d{8})$/)?.[1];
    const paired=adjacent&&following&&adjacent.length!==following.length&&!/^(?:cep|telefone|celular|c[oó]digo)\s*:?\s*$/i.test(lines[index-1]?.trim()||'');
    const id=header?.ifoodId||explicitIfoodId(line)||(paired?(adjacent!.length===8?adjacent:following):'');
    if(!id)continue;
    if(headers.at(-1)?.id===id){if(paired)index++;continue;}
    let start=index;
    // Labelled order immediately before ID belongs to this block.
    if(!header&&index>0&&explicitOrderNumber(lines[index-1])&&!explicitIfoodHeader(lines[index-1]))start=index-1;
    headers.push({index:start,id});
    if(paired)index++;
  }
  // Explicit distinct short numbers without a distinct ID boundary are not
  // safely splittable. Refuse instead of silently dropping another order.
  const explicitOrders=new Set(lines.map(line=>explicitIfoodHeader(line)?.orderId||(/^\s*(?:pedido|n[º°o.]?\s*(?:do\s+)?pedido|order)\b/i.test(line)?explicitOrderNumber(line):'')).filter(Boolean));
  if(explicitOrders.size>Math.max(1,headers.length))return [];
  if(headers.length<=1)return [parseIfoodOrderText(text,context)];
  // Never borrow customer, phone, map, address, payment or notes from a
  // different order. Only first block receives its preceding context.
  return headers.map((header,position)=>{const sourceText=lines.slice(position===0?0:header.index,headers[position+1]?.index??lines.length).join('\n');return {...parseIfoodOrderText(sourceText,context),sourceText};});
}
