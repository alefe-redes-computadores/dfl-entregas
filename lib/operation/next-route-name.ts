type Sequence={family:'number'|'letter';value:number;prefix:string};
export function parseRouteSequence(name:string):Sequence|null{
 const raw=name.trim();if(raw.length>64)return null;const n=/^(Rota\s*|R\s*)?(\d{1,9})$/i.exec(raw);
 if(n)return {family:'number',value:Number(n[2]),prefix:n[1]||''};
 const a=/^(Rota\s+)?([A-Z])$/i.exec(raw);
 return a?{family:'letter',value:a[2].toUpperCase().charCodeAt(0)-64,prefix:a[1]||''}:null;
}
export function suggestNextRouteName(names:readonly string[]):string{
 const recognized=names.map(parseRouteSequence).filter((s):s is Sequence=>s!==null&&s.value>0);
 if(!recognized.length)return 'Rota 1';
 const numbers=recognized.filter(s=>s.family==='number'),letters=recognized.filter(s=>s.family==='letter');
 const group=numbers.length?numbers:letters;
 const max=group.reduce((a,b)=>b.value>a.value?b:a);
 if(max.family==='letter'&&max.value===26)return 'Rota 1';
 return max.prefix+(max.family==='letter'?String.fromCharCode(65+max.value):String(max.value+1));
}
export function sameRouteSequence(a:string,b:string):boolean{
 const x=parseRouteSequence(a),y=parseRouteSequence(b);return x&&y?x.family===y.family&&x.value===y.value:a.trim().toLocaleLowerCase('pt-BR')===b.trim().toLocaleLowerCase('pt-BR');
}

/** Sequence reservations are scoped to the actual driver and operational day.
 * Manual naming retains its existing authority. Reservations are monotonic within the day,
 * including names of removed routes, so a suggested label is not silently recycled. */
export class RouteSequenceConflict extends Error {
 constructor(public readonly suggestedName:string){super('A sequência da rota mudou. Confira a nova sugestão.');this.name='RouteSequenceConflict';}
}
export function routeSequenceClaimKey(driverId:string,day:string):string{
 if(!driverId||driverId.length>256||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('Contexto de sequência inválido.');
 return encodeURIComponent(driverId)+'--'+day;
}
export function routeSequenceClaimNames(record:unknown,driverId:string,day:string):string[]{
 if(record===undefined)return [];
 if(!record||typeof record!=='object'||Array.isArray(record))throw Error('Reserva de sequência requer revisão.');
 const r=record as Record<string,unknown>;
 if(r.driverId!==driverId||r.day!==day||!Array.isArray(r.names)||r.names.length>500||!r.names.every(v=>typeof v==='string'&&v.length<=64&&(parseRouteSequence(v)?.value||0)>0))throw Error('Reserva de sequência requer revisão.');
 return r.names;
}
export function reserveRouteSequence(input:{requested:string;automatic:boolean;knownNames:readonly string[];reserved:readonly string[]}):string[]{
 const parsed=parseRouteSequence(input.requested);
 if(!parsed||parsed.value<=0){if(input.automatic)throw Error('A sugestão de sequência não é válida.');return [...input.reserved];}
 if(input.automatic){
  const next=suggestNextRouteName([...input.knownNames,...input.reserved]);
  if(!sameRouteSequence(input.requested,next))throw new RouteSequenceConflict(next);
 }
 if(input.reserved.some(name=>sameRouteSequence(name,input.requested)))return [...input.reserved];
 if(input.reserved.length>=500)throw Error('Limite de sequências deste expediente. Confira as rotas.');
 return [...input.reserved,input.requested];
}
