/** Digitos de contato informado explicitamente. Nunca acrescentar ou truncar.
 * Um DDD 55 nacional com parenteses nao pode virar codigo do pais. */
function phoneInputParts(value?: string | null) {
  const raw=String(value??'').trim();
  const digits=raw.replace(/\D/g,'');
  const international=/^\+\s*55/.test(raw);
  const foreign=raw.startsWith('+')&&!international;
  const nationalMask=/^\s*\(/.test(raw);
  const country=international||(!nationalMask&&digits.startsWith('55')&&(digits.length===12||digits.length===13));
  return {raw,digits:country?digits.slice(2):digits,foreign,allowed:/^(?:\+\s*55\s*)?[\d\s().-]*$/.test(raw),international};
}
export function explicitBrazilPhone(value?: string | null): string {
  const p=phoneInputParts(value);
  if(p.foreign||!p.allowed||!(/^[1-9][0-9][2-9][0-9]{7,8}$/).test(p.digits))return '';
  return p.digits;
}

/** Compatibilidade de leitura legada R75: somente consumidores de historico.
 * Nao usar para persistir ou autorizar um destinatario informado no formulario. */
export function normalizeBrazilPhone(value?: string | null) {
  const p=phoneInputParts(value);
  if(p.foreign||!p.allowed||p.digits.length>11)return '';
  const digits=p.digits;
  if (digits.length === 10) {
    return `${digits.slice(0, 2)}9${digits.slice(2)}`;
  }
  return digits;
}

export function formatBrazilPhone(value?: string | null) {
  // Durante a digitacao e colagem preservar entradas incompletas/invalidas:
  // esconder o erro por truncamento pode mudar o destinatario.
  const p=phoneInputParts(value),digits=p.digits;
  if(p.foreign||!p.allowed||digits.length>11||(p.international&&digits.length<10))return p.raw;
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}
