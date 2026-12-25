import type { TrackingInspection } from '@/lib/tracking/gate1/readiness';

/** L27: uma linha discreta; o operador decide revogar ou gerar outro. */
export function linkHealthLine(link:NonNullable<TrackingInspection['link']>,state:string,now=Date.now()){
  if(link.state==='revoked')return 'Link revogado · o cliente não acessa mais';
  const minutes=link.last_opened_at?Math.max(0,Math.round((now-Date.parse(link.last_opened_at))/60000)):null;
  const opened=minutes===null?'ainda não aberto pelo cliente':minutes<60?`aberto há ${minutes} min`:minutes<1440?`aberto há ${Math.floor(minutes/60)} h`:`aberto há ${Math.floor(minutes/1440)} d`;
  return ['Link ativo',opened,state==='delivered'||state==='cancelled'?'só consulta, prazo encerrando':'expira após concluir'].join(' · ');
}
