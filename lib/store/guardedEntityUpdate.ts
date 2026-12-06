import { doc, runTransaction, type Firestore, type DocumentData } from 'firebase/firestore';

/** undefined is reserved for existing internal callers; null means a legacy
 * document was opened without an updated_at field, not an unrestricted write. */
export function assertEntityRevision(record: {updated_at?: unknown}, expected: string|null|undefined) {
  if(expected!==undefined && (record.updated_at??null)!==expected) throw new Error('Cadastro alterado em outro aparelho. Reabra a ficha antes de salvar.');
}
export function nextEntityRevision(expected?: string|null, now=Date.now()) {
  const previous=typeof expected==='string'?Date.parse(expected):NaN;
  return new Date(Number.isFinite(previous)?Math.max(now,previous+1):now).toISOString();
}
export async function guardedEntityUpdate(db:Firestore,collection:string,id:string,patch:DocumentData,expected:string|null) {
  const ref=doc(db,collection,id);
  await runTransaction(db,async tx=>{
    const current=await tx.get(ref);
    if(!current.exists())throw new Error('Cadastro removido em outro aparelho.');
    assertEntityRevision(current.data(),expected);
    tx.update(ref,patch);
  });
}
