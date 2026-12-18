/** Use the same normalized length as the domain guard. */
export function FieldRequirement({id,length,min,max,label}:{id:string;length:number;min:number;max?:number;label:string}){
  const missing=Math.max(0,min-length);
  const range=min===1?'':`Mínimo de ${min}${max?' e máximo de '+max:''} caracteres.`;
  return <p id={id} role="status" aria-atomic="true" className="text-xs leading-5 text-zinc-300">
    {missing ? (min===1?label:`${missing===1?'Falta 1 caractere':'Faltam '+missing+' caracteres'} para salvar. ${range}`) : max?`${length} de ${max} caracteres`:null}
  </p>;
}
