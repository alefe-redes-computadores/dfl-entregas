/** R78: preferencias visuais de sessao. Nunca persistir dados comerciais ou autenticação. */
const KEY = 'dfl:r78:visual:';
export function readAccordionFlag(id: string): boolean | null {
  if (typeof window === 'undefined' || !/^[a-z0-9:_-]{1,120}$/i.test(id)) return null;
  try { const saved = window.sessionStorage.getItem(KEY + id); return saved === '1' ? true : saved === '0' ? false : null; }
  catch { return null; }
}
export function writeAccordionFlag(id: string, value: boolean): void {
  if (typeof window === 'undefined' || !/^[a-z0-9:_-]{1,120}$/i.test(id)) return;
  try { window.sessionStorage.setItem(KEY + id, value ? '1' : '0'); } catch { /* indisponivel */ }
}

/** R85: only bounded presentation counters; no customer/search text is stored. */
export function readVisualLimit(id: string, fallback: number): number {
  if (typeof window === 'undefined' || !/^[a-z0-9:_-]{1,120}$/i.test(id)) return fallback;
  try {
    const raw=window.sessionStorage.getItem(KEY+id);
    if(raw===null||!/^\d{1,5}$/.test(raw))return fallback;
    const value=Number(raw);
    return value>=fallback&&value<=10000?value:fallback;
  } catch {return fallback;}
}
export function writeVisualLimit(id: string, value: number): void {
  if(typeof window==='undefined'||!/^[a-z0-9:_-]{1,120}$/i.test(id)||!Number.isInteger(value)||value<1||value>10000)return;
  try{window.sessionStorage.setItem(KEY+id,String(value));}catch{/* optional */}
}

/** Only allowlisted presentation choices, scoped by owner and surface. */
export function readVisualChoice<T extends string>(id:string, choices:readonly T[], fallback:T):T{
  if(typeof window==='undefined'||!/^[a-z0-9:_-]{1,120}$/i.test(id))return fallback;
  try{const saved=window.sessionStorage.getItem(KEY+id);return choices.find(choice=>choice===saved)??fallback;}catch{return fallback;}
}
export function writeVisualChoice<T extends string>(id:string,choices:readonly T[],value:T):void{
  if(typeof window==='undefined'||!/^[a-z0-9:_-]{1,120}$/i.test(id)||!choices.includes(value))return;
  try{window.sessionStorage.setItem(KEY+id,value);}catch{/* optional */}
}
