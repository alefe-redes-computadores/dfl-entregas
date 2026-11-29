/** R85 — contacto brasileiro sem inferência de dígitos, revisão independente de status. */
export const contactRevisionPattern=/^contact-r85-[a-f0-9]{64}$/;
export const contactText=(v:unknown)=>typeof v==='string'?v.trim():'';
export const contactDigits=(v:unknown)=>contactText(v).replace(/\D/g,'');
export function contactComparable(v:unknown){
  const d=contactDigits(v);
  return d.startsWith('55')&&(d.length===12||d.length===13)?d.slice(2):d;
}
export function contactE164(v:unknown):string|null{
  const raw=contactText(v);
  if(!/^(?:\+\s*55\s*)?[\d\s().-]+$/.test(raw))return null;
  const all=contactDigits(raw);
  const d=/^\s*\+\s*55/.test(raw)?all.slice(2):contactComparable(raw);
  if(!/^[1-9][0-9][2-9][0-9]{7,8}$/.test(d)||/^(\d)\1{7,}$/.test(d.slice(2)))return null;
  return '+55'+d;
}
export function contactChanged(before:unknown,after:unknown){
  return contactComparable(before)!==contactComparable(after);
}
export function contactMirrorDecision(currentRevision:unknown,previousRevision:string,revision:string){
  if(contactText(currentRevision)===revision)return 'duplicate';
  return contactText(currentRevision)===previousRevision?'apply':'conflict';
}
