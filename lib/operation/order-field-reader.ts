/**
 * Leitor por campo dos textos de Keeta e 99Food (um pedido por trecho).
 * Cada linha é classificada uma vez; nada vira dinheiro sem "R$", centavos ou rótulo de total,
 * e número de pedido, telefone ou endereço nunca são lidos como valor. O texto original fica em sourceText.
 */
import { tenderEvidence, type ParsedIfoodOrder } from '@/lib/ifood-order-parser';

export type FieldReaderSource = 'keeta' | 'food99';

type Field = 'id' | 'name' | 'phone' | 'address' | 'district' | 'complement' | 'subtotal' | 'fee' | 'discount'
  | 'subsidy' | 'total' | 'change' | 'payment' | 'drinks' | 'note';

/** Ordem importa: o rótulo mais específico vem antes ("subtotal" antes de "total"). */
const LABELS: Array<[Field, RegExp]> = [
  ['subtotal', /^(?:sub-?\s?total|(?:valor\s+dos\s+)?(?:itens|produtos))(?![\p{L}])/iu],
  ['fee', /^(?:taxa(?:\s+de\s+(?:entrega|servi[çc]o|conveni[êe]ncia))?|frete|valor\s+da\s+entrega)(?![\p{L}])/iu],
  ['discount', /^(?:desconto|cupom|voucher|promo[çc][ãa]o)(?![\p{L}])/iu],
  ['subsidy', /^(?:subs[íi]dio|incentivo)(?![\p{L}])/iu],
  ['change', /^(?:troco(?:\s+(?:para|pra|p\/|de))?|precisa\s+de\s+troco(?:\s+para)?)(?![\p{L}])/iu],
  ['total', /^(?:total(?:\s+(?:do\s+pedido|geral|a\s+(?:pagar|receber|cobrar)|pago))?|valor(?:\s+(?:total|do\s+pedido|a\s+(?:pagar|receber|cobrar)|pago))?|cliente\s+(?:paga|pagar[áa]|vai\s+pagar)|a\s+(?:receber|cobrar)|cobrar(?:\s+(?:do\s+cliente|na\s+entrega))*|receber(?:\s+na\s+entrega)?)(?![\p{L}])/iu],
  ['payment', /^(?:(?:forma|m[ée]todo|tipo)(?:\s+de)?\s+pagamento|forma|pagamento)(?![\p{L}])/iu],
  ['id', /^(?:(?:n[úu]mero|n[º°]|no\.|c[óo]digo)\s*(?:do\s+)?pedido|(?:novo\s+)?pedido(?:\s*n[º°o]\.?)?|id(?:\s+do\s+pedido)?|order(?:\s*(?:id|number|no\.?))?|n[º°])(?![\p{L}])/iu],
  ['name', /^(?:nome(?:\s+d[oe]\s+cliente)?|cliente|destinat[áa]rio|recebedor)(?![\p{L}])/iu],
  ['phone', /^(?:telefone|tel\.?|celular|whatsapp|contato|fone)(?![\p{L}])/iu],
  ['address', /^(?:endere[çc]o(?:\s+(?:d[ea]\s+entrega|para\s+entrega|d[oe]\s+cliente))?|entregar\s+em|local\s+de\s+entrega|destino)(?![\p{L}])/iu],
  ['district', /^bairro(?![\p{L}])/iu],
  ['complement', /^(?:complemento|ponto\s+de\s+refer[êe]ncia|refer[êe]ncia)(?![\p{L}])/iu],
  ['drinks', /^bebidas?(?![\p{L}])/iu],
  ['note', /^(?:obs(?:erva[cç][aã]o|erva[cç][oõ]es)?|nota|instru[cç][oõ]es)(?![\p{L}])\.?/iu],
];

const PLATFORM = /(?<![\p{L}\d])(?:keeta|99\s?food|food\s?99|ifood)(?![\p{L}\d])/giu;
const STREET = /^(?:rua|r\.|r:|avenida|av\.?|travessa|tv\.|alameda|pra[çc]a|rodovia|estrada|beco|viela|largo)\s/iu;
/** "Major Gote, 500 - Centro": logradouro sem o tipo, reconhecido pela vírgula seguida do número da casa. */
const STREET_AND_NUMBER = /^(?!(?:total|valor|taxa|troco|pedido|sub)(?![\p{L}]))\p{Lu}[\p{L}'’. ]{2,60},\s*(?:n[º°o.]{0,2}\s*)?\d{1,5}(?![\d]|[.,]\d)/u;
const isStreet = (line: string) => STREET.test(line) || STREET_AND_NUMBER.test(line);
const PHONE = /^(?:\+?55\s*)?\(?[1-9]\d\)?\s*9?\d{4}[- ]?\d{4}$/;
const ITEM = /^\d{1,3}\s*[x×]\s*\p{L}/iu;
const DRINK = /^(?:\d{1,2}\s*[x×]\s*)?(?:coca(?:-cola)?|guaran[aá]|fanta|sprite|suco|refrigerante|refri|[aá]gua|schweppes|del valle|kuat|pepsi|soda|t[oô]nica)(?![\p{L}])[\p{L}\d .,-]{0,60}$/iu;
/** Valor inteiro da linha: "R$ 60", "60,00", "R$ 1.234,56". Inteiro puro só vale depois de rótulo. */
const AMOUNT = /^(R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?(?![\d.,])/i;
const STATUS_TAIL = /^[\s,()\-–—:/]*(?:(?:j[aá]\s+)?pag[oa](?:\s+(?:online|no\s+app|pelo\s+app|(?:na|pela)\s+plataforma))?|(?:a\s+)?pagar|pendente|pix|dinheiro|(?:no\s+)?cart[aã]o(?:\s+de)?|cr[eé]dito|d[eé]bito|na\s+entrega|\(?a\s+receber\)?)*[\s).]*$/iu;
const PAID = /(?<![\p{L}])(?:pag[oa](?![\p{L}])|pagamento\s+(?:aprovado|confirmado|realizado)|pr[eé]-?pago)/iu;
const NOT_PAID = /n[aã]o\s+(?:(?:est[aá]|foi)\s+)?pag[oa]|pagamento\s+(?:pendente|recusado|n[aã]o\s+aprovado)|a\s+pagar|(?<![\p{L}])pendente|cobrar\s+na\s+entrega|pagar\s+na\s+entrega/iu;
const PERSON = /^\p{L}[\p{L}'’.-]*(?: \p{L}[\p{L}'’.-]*){1,6}$/u;
const NOT_A_NAME = /(?<![\p{L}])(?:pix|pago|paga|pagamento|dinheiro|cart[aã]o|cr[eé]dito|d[eé]bito|total|valor|entrega|retirada|pedido|troco|lanche|combo|hamb[uú]rguer|pizza|coca|bebida|taxa|desconto|sem|com|cliente|loja|apto|bloco|torre|confirmar|centro|bairro|casa|fundos|port[aã]o|sim|n[aã]o|novo|online|receber|cobrar)(?![\p{L}])/iu;

const brl = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

function amountOf(text: string, labelled: boolean): { cents: number; tail: string } | 'invalid' | null {
  const value = text.trim();
  const match = value.match(AMOUNT);
  if (!match) return null;
  const [whole, symbol, units, decimals] = match;
  const tail = value.slice(whole.length);
  if (!STATUS_TAIL.test(tail)) return null;
  if (!symbol && !decimals && !labelled) return null;
  // Sequência longa sem "R$" nem centavos é identificador, não dinheiro.
  if (!symbol && !decimals && units.replace(/\./g, '').length > 4) return 'invalid';
  const cents = Number(units.replace(/\./g, '')) * 100 + Number((decimals || '').padEnd(2, '0') || 0);
  if (!Number.isFinite(cents) || cents > 99999900) return 'invalid';
  return { cents, tail };
}

const emptyOrder = (): ParsedIfoodOrder => ({
  orderId: '', ifoodId: '', confirmationCode: '', customerName: '', phone: '', address: '', mapsLink: '',
  isPaid: false, paymentMethod: null, value: '', customerCharge: '', subsidy: '', changeFor: '',
  drinks: [], observations: [], routeNumber: '', motoboyHint: '',
});

function idFrom(text: string, source: FieldReaderSource): string {
  const value = text.replace(/^[\s:#\-–—]+/, '').trim();
  const match = source === 'food99' ? value.match(/^(\d{6}|\d{4})(?![\d,.])/) : value.match(/^([A-Z0-9][A-Z0-9-]{2,39})(?![\w,.])/i);
  return match && /\d/.test(match[1]) ? match[1] : '';
}

function pieces(raw: string): string[] {
  // "0535 50,00 Nome Sobrenome" numa linha só: número, valor e nome são três campos.
  const spread = raw.replace(/^(\s*#?\d{3,6})[ ]+(R\$\s*)?(\d+[.,]\d{2})[ ]+(\p{L}[\p{L}'’ .-]+)$/gimu, '$1\n$2$3\n$4');
  return spread.split(/\r?\n/).flatMap(line => {
    const clean = line.trim().replace(/^(?:[•*]|\p{Extended_Pictographic}|\uFE0F)+\s*/u, '');
    if (!clean || /^[-—–=_*]{2,}$/.test(clean)) return [];
    const parts = clean.split(/\s*[•·|;\t]\s*/u);
    return parts.flatMap(part => (isStreet(part) || LABELS.some(([f, re]) => (f === 'address' || f === 'note') && re.test(part))
      ? [part] : part.split(/\s+[-–—\/]\s+/u)));
  }).map(part => part.trim().replace(/[ ]{2,}/g, ' ')).filter(Boolean);
}

export function readOrderFields(source: FieldReaderSource, raw: string): ParsedIfoodOrder[] {
  if (!raw || raw.length > 16000) return [];
  const lines = pieces(raw);
  const order = emptyOrder();
  const ids = new Set<string>(), names = new Set<string>(), phones = new Set<string>(), addresses = new Set<string>();
  const totals = new Set<number>(), loose = new Set<number>(), changes = new Set<number>();
  const lone: string[] = [], districts: string[] = [], complements: string[] = [], paymentText: string[] = [];
  let invalidAmount = false;
  const coupons = new Set<number>(), explicitCoupons = new Set<number>();

  const settle = (tail: string) => { if (tail.trim()) paymentText.push(tail); };
  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index].replace(PLATFORM, ' ').replace(/[ ]{2,}/g, ' ').replace(/^[\s:\-–—]+|[\s:\-–—]+$/g, '');
    if (!line || /^(?:novo\s+pedido|pedido|retirada|entrega)$/iu.test(line) && !/^\s*#?\d/.test(lines[index + 1] || '')) continue;

    // "50 troco para 100" / "50 troco 10": valor do pedido e troco na mesma linha.
    const combined = line.match(/^(?:R\$\s*)?(\d{1,4}(?:[.,]\d{2})?)\s*\(?\s*troco\s*(para|pra|p\/|de)?\s*(?:R\$\s*)?(\d{1,4}(?:[.,]\d{2})?)\s*\)?$/i);
    if (combined) {
      const due = Math.round(Number(combined[1].replace(',', '.')) * 100), other = Math.round(Number(combined[3].replace(',', '.')) * 100);
      if (due > 0) loose.add(due);
      if (other > 0) changes.add(combined[2] ? other : due + other);
      continue;
    }
    const found = LABELS.find(([, re]) => re.test(line));
    if (found) {
      const [field, re] = found;
      let value = line.replace(re, '').replace(/^\s*[:=\-–—]\s*/, '').trim();
      // Rótulo sozinho: o valor é a linha seguinte, se ela não for outro rótulo.
      if (!value) {
        const next = (lines[index + 1] || '').trim();
        if (next && !LABELS.some(([f, other]) => other.test(next) && !(f === 'payment' && field === 'payment'))) { value = next; index += 1; }
      }
      if (!value) continue;
      if (field === 'id') { const id = idFrom(value.replace(/^n[º°o.]+\s*/i, ''), source); if (id) ids.add(id); continue; }
      if (field === 'name') {
        if (PERSON.test(value) || /^\p{L}[\p{L}'’.-]{1,40}$/u.test(value)) { if (!/^a\s+confirmar$/i.test(value)) names.add(value); }
        continue;
      }
      if (field === 'phone') { if (PHONE.test(value)) phones.add(value.replace(/\D/g, '')); continue; }
      if (field === 'address') { addresses.add(value); continue; }
      if (field === 'district') { districts.push(value); continue; }
      if (field === 'complement') { complements.push(value); continue; }
      if (field === 'note') { order.observations.push(value.slice(0, 300)); continue; }
      if (field === 'drinks') { if (!/^(?:nenhuma|sem\s+bebidas?|n[aã]o\s+informad)/i.test(value)) order.drinks.push(value.slice(0, 150)); continue; }
      if (field === 'payment') { paymentText.push(value); const inside = amountOf(value, false); if (inside && inside !== 'invalid') loose.add(inside.cents); continue; }
      if (field === 'change') {
        const change = amountOf(value, true);
        if (change && change !== 'invalid' && change.cents > 0) changes.add(change.cents);
        if (/^(?:n[aã]o|sem)/i.test(value)) paymentText.push('dinheiro');
        continue;
      }
      if (field === 'discount') {
        const coupon = amountOf(value, true);
        if (coupon && coupon !== 'invalid' && coupon.cents > 0) { coupons.add(coupon.cents); if(/^cupom\b/i.test(line))explicitCoupons.add(coupon.cents); }
        continue;
      }
      const amount = amountOf(value, true);
      if (amount === 'invalid') { if (field === 'total') invalidAmount = true; continue; }
      if (!amount) {
        if (field === 'total' || field === 'subtotal') settle(value);
        // "Cliente paga no dinheiro": o rótulo traz a forma, não o valor.
        continue;
      }
      if (field === 'fee') order.deliveryFee = brl(amount.cents);
      else if (field === 'subsidy') order.subsidy = amount.cents ? brl(amount.cents) : '';
      else if (field === 'total') { if (amount.cents > 0) totals.add(amount.cents); settle(amount.tail); if (/cobrar|receber/i.test(line)) paymentText.push('a pagar'); }
      continue;
    }

    const bareId = line.match(source === 'food99' ? /^#?(\d{6}|\d{4})$/ : /^(?:#([A-Z0-9][A-Z0-9-]{2,39})|(\d{3,6}))$/i);
    if (bareId) { const id = bareId[1] || bareId[2]; if (/\d/.test(id)) ids.add(id); continue; }
    const prefixedPaid=line.match(/^pago\s+(.+)$/i);
    const compactAmount=Boolean(ids.size&&(names.size||lone.length===1)&&/^\d{1,3}(?:\s+pago)?$/i.test(line));
    const paidTail=/^\d{1,6}\s+pago$/i.test(line);
    const amount = amountOf(prefixedPaid?prefixedPaid[1]:line, compactAmount||paidTail||Boolean(prefixedPaid));
    if (amount === 'invalid') { invalidAmount = true; continue; }
    if (amount) { if (amount.cents > 0) loose.add(amount.cents); settle(amount.tail); if(prefixedPaid)settle('pago'); continue; }
    if (PHONE.test(line)) { phones.add(line.replace(/\D/g, '')); continue; }
    if (isStreet(line)) { addresses.add(line); continue; }
    if (DRINK.test(line)) { order.drinks.push(line.slice(0, 150)); continue; }
    if (ITEM.test(line)) continue;
    if (/^https?:\/\/\S+$/i.test(line)) { if (/maps|goo\.gl/i.test(line)) order.mapsLink = line; continue; }
    if (/^(?:(?:j[aá]\s+)?pag[oa](?:\s+(?:online|no\s+app|pelo\s+app|(?:na|pela)\s+plataforma))?|pagamento\s+\p{L}+|pr[eé]-?pago|a\s+pagar|cobrar\s+na\s+entrega|pix|dinheiro|cart[aã]o(?:\s+de\s+(?:cr[eé]dito|d[eé]bito))?|cr[eé]dito|d[eé]bito)$/iu.test(line)) { paymentText.push(line); continue; }
    if (PERSON.test(line) && !NOT_A_NAME.test(line)) { names.add(line); continue; }
    if (/^\p{Lu}[\p{Ll}'’-]{2,29}$/u.test(line) && !NOT_A_NAME.test(line)) lone.push(line);
  }
  if (!names.size && lone.length === 1 && (ids.size || totals.size || loose.size)) names.add(lone[0]);

  // Dois números comerciais no mesmo trecho: não se escolhe um; o trecho fica para revisão.
  if (new Set([...ids].map(id => id.toUpperCase())).size > 1) return [];
  order.orderId = [...ids][0] || '';
  if (names.size === 1) order.customerName = [...names][0];
  if (phones.size === 1) order.phone = [...phones][0];
  if (addresses.size === 1) {
    const extras = [...districts, ...complements].filter(part => !([...addresses][0]).toLocaleLowerCase('pt-BR').includes(part.toLocaleLowerCase('pt-BR')));
    order.address = [[...addresses][0], ...extras].join(', ');
  }
  if (names.size > 1 || phones.size > 1 || addresses.size > 1) order.identityReview = true;

  // Valor junto da forma ("2,00 (Dinheiro)") é o que o cliente paga; total e cupom ficam separados.
  const tenders = tenderEvidence(lines);
  const tender = tenders.length === 1 ? Math.round(Number(tenders[0].amount.replace(',', '.')) * 100) : 0;
  let gross = 0;
  if (tender) {
    paymentText.push(tenders[0].form);
    if (!totals.size) loose.add(tender);
    else if (totals.size === 1 && tender < [...totals][0]) {
      const total = [...totals][0];
      if (coupons.size === 1 && tender + [...coupons][0] === total) { gross = total; order.subsidy = brl(total - tender); totals.clear(); totals.add(tender); }
      else order.financialReview = true;
    }
  }
  const amounts = totals.size ? totals : loose;
  if (invalidAmount || amounts.size > 1) order.financialReview = true;
  else if (amounts.size === 1) { order.customerCharge = brl([...amounts][0]); order.value = gross ? brl(gross) : order.customerCharge; }

  if(explicitCoupons.size>1)order.financialReview=true;
  if(explicitCoupons.size===1&&order.customerCharge&&!totals.size&&!order.financialReview&&!gross&&!order.subsidy){
    const coupon=[...explicitCoupons][0];
    order.subsidy=brl(coupon);
    order.value=brl([...amounts][0]+coupon);
  }

  const payment = paymentText.join(' \n ');
  const methods = [/(?<![\p{L}])pix(?![\p{L}])/iu.test(payment) && 'pix', /cart[aã]o|cr[eé]dito|d[eé]bito/i.test(payment) && 'cartao',
    /dinheiro/i.test(payment) && 'dinheiro'].filter(Boolean) as Array<'pix' | 'cartao' | 'dinheiro'>;
  if (methods.length === 1) order.paymentMethod = methods[0];
  else if (!methods.length && changes.size) order.paymentMethod = 'dinheiro';
  const denied = NOT_PAID.test(payment);
  const affirmed = paymentText.some(part => PAID.test(part) && !NOT_PAID.test(part));
  order.isPaid = affirmed && !denied;
  if ((affirmed && denied) || methods.length > 1) order.paymentReview = true;
  if (changes.size === 1) {
    const tender = [...changes][0];
    if (amounts.size === 1 && !order.financialReview && tender < [...amounts][0]) order.cashChangeReview = true;
    else order.changeFor = brl(tender);
  }
  order.drinks = [...new Set(order.drinks)].slice(0, 16);
  order.observations = [...new Set(order.observations)].slice(0, 8);
  const anything = order.orderId || order.customerName || order.phone || order.address || order.customerCharge
    || order.financialReview || order.identityReview || order.drinks.length;
  if (!anything) return [];
  order.sourceText = raw;
  return [order];
}
