/** Evidence of the last client sync is not a health check of the server. */
const zone='America/Sao_Paulo';
const clock=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:zone});
const day=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:zone});
export const SYNC_PRESENTATION_FRESH_MS=5*60_000;
export function syncPresentation(input:{online:boolean;syncing:boolean;failed:boolean;lastSuccess?:string;now:number}){
 if(!input.online)return {state:'offline',label:'Sem conexão · dados locais'} as const;
 if(input.syncing)return {state:'busy',label:'Sincronizando...'} as const;
 if(input.failed)return {state:'failed',label:'Falha na atualização · Tentar novamente'} as const;
 const at=Date.parse(input.lastSuccess||'');
 if(!Number.isFinite(at)||!Number.isFinite(input.now)||at>input.now)return {state:'unknown',label:'Ainda não atualizado'} as const;
 const elapsed=input.now-at;
 const label=elapsed<60_000?'Atualizado agora':elapsed<60*60_000?'Atualizado há '+Math.floor(elapsed/60_000)+' min':day.format(at)===day.format(input.now)?'Última atualização às '+clock.format(at):'Última atualização '+day.format(at)+' · '+clock.format(at);
 return {state:elapsed<SYNC_PRESENTATION_FRESH_MS?'recent':'previous',label} as const;
}
