'use client';
import { confirmOperationalAction } from '@/lib/operation/operational-confirmation';

import { useCallback, useEffect, useRef, useState } from 'react';
import {REPORT_READ_TIMEOUT_MS,REPORT_WRITE_TIMEOUT_MS,manualReportOutcome,manualReportRunning} from '@/lib/operation/report-maintenance';
import { Activity, CalendarClock, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { auth } from '@/lib/firebase';
import {Capacitor} from '@capacitor/core';
import {useAppStore} from '@/store/useAppStore';
const SERVER_ORIGIN=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');

type MonitorState = {
  lastReportsAt: string | null;
  lastManualAt: string | null;
  lastManualRunId?: string | null;
  manualRunningUntil?: string | null;
  lastManualStatus: string | null;
  lastManualDurationMs: number | null;
  lastManualProcessed: number | null;
  lastManualError: string | null;
  lastQuotaAt: string | null;
  nextAutomaticReports: string;
  manualCooldownMinutes: number;
};

function dateTime(value: string | null) {
  if (!value) return 'Ainda não registrado';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(value));
}

export function ReportMaintenanceCard() {
  const [state, setState] = useState<MonitorState | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [operationId,setOperationId]=useState<string|null>(null);
  const [needsCheck,setNeedsCheck]=useState(false);
  const busy=useRef(false);

  const request = useCallback(async (method: 'GET' | 'POST',operation?:string) => {
    const user = auth.currentUser;
    if (!user) throw new Error('Entre novamente para atualizar os relatórios.');
    const token = await user.getIdToken();
    if(auth.currentUser!==user||useAppStore.getState().user?.uid!==user.uid)throw new Error('Sessão alterada.');
    const controller=new AbortController();const timer=window.setTimeout(()=>controller.abort(),method==='POST'?REPORT_WRITE_TIMEOUT_MS:REPORT_READ_TIMEOUT_MS);
    const response = await fetch((Capacitor.isNativePlatform()?SERVER_ORIGIN:'')+'/api/integration/maintenance', { method, headers: { authorization: `Bearer ${token}`, ...(method==='POST'?{'content-type':'application/json'}:{}) }, ...(method==='POST'?{body:JSON.stringify({operationId:operation})}:{}), cache: 'no-store',credentials:'omit',redirect:'error',signal:controller.signal }).finally(()=>window.clearTimeout(timer));
    const body = await response.json() as { ok?: boolean; error?: string; processed?: number; state?: MonitorState };
    if(auth.currentUser!==user||useAppStore.getState().user?.uid!==user.uid)throw new Error('Sessão alterada.');
    if (body.state) setState(body.state);
    if(method==='GET'&&(!response.ok||!body.ok||!body.state))throw Error('MONITOR_UNAVAILABLE');
    return {...body,accepted:response.ok&&body.ok===true};
  }, []);

  useEffect(() => {
    request('GET').catch(() => setMessage('Monitor indisponível agora. Os relatórios continuam funcionando.')).finally(() => setLoading(false));
  }, [request]);

  function present(current:MonitorState|null,id:string|null){
    const result=id?manualReportOutcome(current,id):'unknown';
    if(result==='success'){
      const n=current!.lastManualProcessed!;
      setMessage(`Atualização concluída · ${n} registro${n===1?'':'s'} processado${n===1?'':'s'}.`);
      setOperationId(null);setNeedsCheck(false);return;
    }
    if(result==='failed'){
      setMessage('A atualização não foi concluída. Os relatórios existentes foram preservados.');
      setOperationId(null);setNeedsCheck(false);return;
    }
    if(manualReportRunning(current)){
      setMessage('Atualização em andamento no servidor. Consulte a situação sem iniciar outro processamento.');
      setNeedsCheck(true);return;
    }
    setMessage(id?'Não foi possível confirmar esta tentativa. Os relatórios existentes foram preservados. Você pode solicitar nova atualização quando disponível.':'Situação consultada. Os relatórios existentes foram preservados.');
    setOperationId(null);setNeedsCheck(false);
  }

  async function checkOnly(){
    if(busy.current)return;
    busy.current=true;setRunning(true);
    const user=auth.currentUser;
    try{const result=await request('GET');if(auth.currentUser===user)present(result.state||null,operationId);}
    catch{if(auth.currentUser===user){setNeedsCheck(true);setMessage('Não foi possível consultar a atualização. Nenhum novo processamento foi solicitado.');}}
    finally{busy.current=false;setRunning(false);}
  }

  async function refresh() {
    if(busy.current)return;
    if(needsCheck||manualReportRunning(state)){await checkOnly();return;}
    busy.current=true;
    const user=auth.currentUser;
    try{
      if(!(await confirmOperationalAction({title:'Atualizar relatórios?',description:'A projeção será atualizada agora. O botão ficará protegido por 30 minutos.',confirmLabel:'Atualizar relatórios'}))||auth.currentUser!==user)return;
      const id=crypto.randomUUID();
      setOperationId(id);setRunning(true);setMessage(null);
      try{
        const result=await request('POST',id);
        if(auth.currentUser!==user)return;
        if(result.state){present(result.state,id);return;}
        throw Error('RESULT_UNKNOWN');
      }catch{
        if(auth.currentUser!==user)return;
        // One read-only check after a lost response; never automatically repeat POST.
        try{const checked=await request('GET');if(auth.currentUser===user)present(checked.state||null,id);}
        catch{if(auth.currentUser===user){setNeedsCheck(true);setMessage('A resposta não foi confirmada. Confira a situação antes de tentar novamente.');}}
      }
    }finally{busy.current=false;setRunning(false);}
  }

  const checking=needsCheck||manualReportRunning(state);
  const healthy = !!state?.lastReportsAt && state?.lastManualStatus !== 'error' && state?.lastManualStatus !== 'quota' && !checking && (!message||message.startsWith('Atualização concluída'));
  return (
    <section className="rounded-[26px] border border-emerald-500/15 bg-gradient-to-br from-emerald-500/10 to-zinc-900/70 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.18em] text-emerald-400">Controle de leituras</p>
          <h2 className="mt-1 font-heading text-lg font-black text-zinc-100">Relatórios sob controle</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">Atualização automática {state?.nextAutomaticReports || 'terça-feira às 04:00'}. O histórico visível nunca é apagado se uma tentativa falhar.</p>
        </div>
        {healthy ? <ShieldCheck className="shrink-0 text-emerald-400" size={23} /> : <TriangleAlert className="shrink-0 text-amber-400" size={23} />}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-zinc-950/55 p-3"><CalendarClock size={15} className="text-emerald-400" /><p className="mt-2 text-[9px] font-bold uppercase text-zinc-600">Última projeção</p><strong className="mt-1 block text-xs text-zinc-200">{loading ? 'Consultando…' : dateTime(state?.lastReportsAt || null)}</strong></div>
        <div className="rounded-2xl bg-zinc-950/55 p-3"><Activity size={15} className="text-amber-400" /><p className="mt-2 text-[9px] font-bold uppercase text-zinc-600">Última execução</p><strong className="mt-1 block text-xs text-zinc-200">{manualReportRunning(state)?'Em andamento':state?.lastManualStatus==='running'?'Resultado não confirmado':state?.lastManualStatus==='error'||state?.lastManualStatus==='quota'?'Não concluída':state?.lastManualProcessed != null ? `${state.lastManualProcessed} processados` : 'Automática protegida'}</strong></div>
      </div>

      {message && <p className={`mt-3 rounded-2xl px-3 py-2 text-xs ${message.startsWith('Atualização concluída') ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-200'}`}>{message}</p>}
      {state?.lastManualError && !message && <p className="mt-3 text-xs text-amber-300">A última atualização registrou uma falha. Os relatórios existentes foram preservados.</p>}

      <button type="button" disabled={running || loading} onClick={refresh} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-4 py-3.5 text-sm font-black text-zinc-950 transition active:scale-[.98] disabled:opacity-50">
        <RefreshCw size={17} className={running ? 'animate-spin' : ''} />
        {running ? 'Consultando com segurança…' : checking?'Conferir situação':'Atualizar relatórios agora'}
      </button>
      <p className="mt-2 text-center text-[9px] font-bold uppercase tracking-wider text-zinc-600">Proteção contra repetição: {state?.manualCooldownMinutes || 30} minutos</p>
    </section>
  );
}
