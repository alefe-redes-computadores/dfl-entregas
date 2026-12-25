'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Activity, Archive, BellRing, CheckCircle2, CircleAlert, CircleDashed, CircleSlash, Clock3, Database, FileCheck2, Hash, MessageCircle, RefreshCw, Server, ShoppingBag, Smartphone, Wifi, Workflow, type LucideIcon } from 'lucide-react';
import { runDiagnosticCheck, runDiagnostics, summarizeDiagnostics, type DiagnosticCheck, type DiagnosticResult, type DiagnosticState } from '@/lib/operation/diagnostic-run';
import { useLiveHealth } from '@/lib/operation/client/live-health-client';
import { combinedHealthRows, HEALTH_DIMENSIONS, type HealthId, type HealthSnapshot } from '@/lib/operation/live-health';
import { readSyncDiagnostics } from '@/lib/sync-diagnostics';
import { readWriteJournal, writeJournalSummary } from '@/lib/operation/operational-write-journal';
import { findDuplicateOrderNumbers } from '@/lib/manual-order-number';
import { useAppStore } from '@/store/useAppStore';
import { isHmlOperator } from '@/lib/access/roles';

const healthIcons: Record<HealthId, LucideIcon> = { server: Server, orders: ShoppingBag, whatsapp: MessageCircle, session: Smartphone, workers: Workflow, integration: RefreshCw, site_sync: RefreshCw, data: Database, backup: Archive };
const stateText: Record<DiagnosticState, string> = { waiting: 'Aguardando verificação', running: 'Verificando…', ok: 'Verificado', attention: 'Requer atenção', unverified: 'Sem verificação possível', not_applicable: 'Não se aplica', failed: 'Falhou', timeout: 'Tempo limite', cancelled: 'Cancelada' };
const stateTone: Record<DiagnosticState, string> = { waiting: 'text-zinc-500', running: 'text-sky-300', ok: 'text-emerald-300', attention: 'text-amber-300', unverified: 'text-zinc-400', not_applicable: 'text-zinc-500', failed: 'text-rose-300', timeout: 'text-amber-300', cancelled: 'text-zinc-400' };
const stateIcon: Record<DiagnosticState, LucideIcon> = { waiting: Clock3, running: RefreshCw, ok: CheckCircle2, attention: CircleAlert, unverified: CircleDashed, not_applicable: CircleSlash, failed: CircleAlert, timeout: Clock3, cancelled: CircleSlash };
const when = (value: string | number) => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const retryable: readonly DiagnosticState[] = ['attention', 'unverified', 'failed', 'timeout', 'cancelled'];

type Item = DiagnosticCheck & { Icon: LucideIcon };

export function DiagnosticRunner() {
  const uid = useAppStore(state => state.user?.uid);
  const health = useLiveHealth();
  const refreshRef = useRef(health.refresh);
  refreshRef.current = health.refresh;
  const [results, setResults] = useState<Record<string, DiagnosticResult>>({});
  const [running, setRunning] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);
  useEffect(() => { controllerRef.current?.abort(); setResults({}); }, [uid]);

  // Uma única consulta compartilhada por execução alimenta as áreas de serviço.
  const sharedRead = useRef<Promise<HealthSnapshot | undefined> | null>(null);

  const items = useMemo<Item[]>(() => {
    const service = (id: HealthId, label: string): Item => ({
      id: 'health:' + id, label, Icon: healthIcons[id], timeoutMs: 20000,
      run: async () => {
        if (uid && isHmlOperator(uid)) return { state: 'not_applicable', detail: 'Consulta desligada na homologação.' };
        sharedRead.current ??= refreshRef.current() ?? Promise.resolve(undefined);
        const snapshot = await sharedRead.current;
        const row = snapshot && combinedHealthRows(snapshot, Date.now()).find(item => item.id === id);
        if (!row) return { state: 'unverified', detail: 'A consulta de serviços não está disponível para esta conta.' };
        if (row.state === 'operational' || row.state === 'observed') return { state: 'ok', detail: row.detail };
        if (row.state === 'attention' || row.state === 'unavailable' || row.state === 'recovering') return { state: 'attention', detail: row.detail };
        if (row.state === 'disabled') return { state: 'not_applicable', detail: row.detail };
        return { state: 'unverified', detail: row.detail };
      },
    });
    return [
      { id: 'storage', label: 'Armazenamento local', Icon: Database, timeoutMs: 8000, run: async () => {
        const probe = 'dfl:diagnostic-probe';
        window.localStorage.setItem(probe, '1');
        const read = window.localStorage.getItem(probe);
        window.localStorage.removeItem(probe);
        if (read !== '1') return { state: 'attention', detail: 'O aparelho não devolveu a gravação de teste.' };
        const estimate = await navigator.storage?.estimate?.();
        const used = typeof estimate?.usage === 'number' ? ' Uso estimado: ' + (estimate.usage / 1048576).toFixed(1) + ' MiB.' : '';
        return { state: 'ok', detail: 'Gravação e leitura de teste concluídas.' + used };
      } },
      { id: 'network', label: 'Conectividade', Icon: Wifi, timeoutMs: 3000, run: async () => navigator.onLine === false
        ? { state: 'attention', detail: 'Aparelho sem conexão.' }
        : { state: 'ok', detail: 'O aparelho informa conexão. Não confirma os serviços.' } },
      { id: 'sync', label: 'Última sincronização', Icon: RefreshCw, timeoutMs: 3000, run: async () => {
        const last = readSyncDiagnostics(uid ?? null)[0];
        if (!last) return { state: 'unverified', detail: 'Nenhuma sincronização registrada neste aparelho.' };
        return last.status === 'error' || useAppStore.getState().syncError
          ? { state: 'attention', detail: 'A tentativa de ' + when(last.finishedAt) + ' falhou.' }
          : { state: 'ok', detail: 'Concluída em ' + when(last.finishedAt) + '.' };
      } },
      { id: 'writes', label: 'Confirmações de operações', Icon: FileCheck2, timeoutMs: 3000, run: async () => {
        const summary = writeJournalSummary(readWriteJournal(uid));
        const open = summary.pending + summary.unverified + summary.failed;
        return open ? { state: 'attention', detail: summary.pending + ' aguardando · ' + summary.unverified + ' sem confirmação · ' + summary.failed + ' falhas.' }
          : { state: 'ok', detail: 'Nada aguardando confirmação neste aparelho.' };
      } },
      { id: 'numbers', label: 'Numeração dos pedidos', Icon: Hash, timeoutMs: 8000, run: async () => {
        const deliveries = useAppStore.getState().deliveries;
        if (!deliveries.length) return { state: 'unverified', detail: 'Nenhum pedido carregado para conferir.' };
        const repeated = findDuplicateOrderNumbers(deliveries).size;
        return repeated ? { state: 'attention', detail: repeated + (repeated === 1 ? ' número repetido' : ' números repetidos') + ' nos pedidos carregados.' }
          : { state: 'ok', detail: 'Sem repetição nos ' + deliveries.length + ' pedidos carregados.' };
      } },
      { id: 'notifications', label: 'Notificações do aparelho', Icon: BellRing, timeoutMs: 8000, run: async () => {
        if (!Capacitor.isNativePlatform()) return { state: 'not_applicable', detail: 'Disponível no aplicativo Android.' };
        const permission = await LocalNotifications.checkPermissions();
        if (permission.display !== 'granted') return { state: 'attention', detail: 'Permissão de notificações não concedida.' };
        const pending = await LocalNotifications.getPending();
        return { state: 'ok', detail: 'Permitidas · ' + pending.notifications.length + ' agendadas.' };
      } },
      ...HEALTH_DIMENSIONS.map(([id, label]) => service(id, label)),
    ];
  }, [uid]);

  const save = (id: string, result: DiagnosticResult) => setResults(current => ({ ...current, [id]: result }));
  const execute = async (only?: Item) => {
    if (controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    sharedRead.current = null;
    setRunning(true);
    if (only) {
      save(only.id, { state: 'running', detail: 'Verificando…' });
      save(only.id, await runDiagnosticCheck(only, controller.signal));
    } else {
      setResults(Object.fromEntries(items.map(item => [item.id, { state: 'waiting', detail: '' } as DiagnosticResult])));
      await runDiagnostics(items, controller.signal, save);
    }
    controllerRef.current = null;
    setRunning(false);
  };

  const started = Object.keys(results).length > 0;
  const summary = summarizeDiagnostics(items.map(item => results[item.id] ?? { state: 'waiting', detail: '' }));

  return <section aria-label="Verificação completa" className="mb-3 space-y-2">
    <div className="rounded-2xl bg-sky-500/[.08] p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-zinc-100" role="status"><Activity size={18} className="shrink-0 text-sky-300" aria-hidden="true" />{started ? summary.title : 'Verificação completa'}</p>
      {started ? <>
        <p className="mt-3 text-2xl font-black tabular-nums text-zinc-50">{summary.done} de {summary.total}</p>
        <p className="text-xs text-zinc-400">verificações concluídas{summary.inconclusive && !running ? ' · ' + summary.inconclusive + ' sem resultado' : ''}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label="Progresso da verificação" aria-valuemin={0} aria-valuemax={summary.total} aria-valuenow={summary.done}><div className="h-full rounded-full bg-sky-400 transition-[width]" style={{ width: (summary.done / summary.total) * 100 + '%' }} /></div>
      </> : <p className="mt-2 text-xs leading-relaxed text-zinc-400">{items.length} verificações, uma a uma. Só leitura: nada é enviado nem alterado.</p>}
      {running
        ? <button type="button" onClick={() => controllerRef.current?.abort()} className="mt-3 min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-200">Cancelar verificação</button>
        : <button type="button" onClick={() => void execute()} className="mt-3 min-h-12 w-full rounded-xl bg-sky-400 text-sm font-black text-zinc-950 active:scale-[.98]">{started ? 'Verificar tudo novamente' : 'Verificar tudo'}</button>}
    </div>
    {started && <ul className="space-y-1.5">{items.map(item => {
      const result = results[item.id] ?? { state: 'waiting' as const, detail: '' };
      const Glyph = stateIcon[result.state];
      return <li key={item.id} data-diagnostic={item.id} data-diagnostic-state={result.state} className="rounded-2xl bg-zinc-900/70 p-3">
        <div className="flex items-start gap-3">
          <item.Icon size={18} className="mt-0.5 shrink-0 text-zinc-400" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-zinc-100">{item.label}</p>
            <p className={'text-xs font-bold ' + stateTone[result.state]}>{stateText[result.state]}</p>
            {result.detail && result.state !== 'running' && <p className="mt-1 break-words text-[11px] leading-relaxed text-zinc-400">{result.detail}</p>}
          </div>
          <Glyph size={20} className={'shrink-0 ' + stateTone[result.state] + (result.state === 'running' ? ' animate-spin' : '')} aria-hidden="true" />
        </div>
        {!running && retryable.includes(result.state) && <button type="button" aria-label={'Tentar novamente · ' + item.label} onClick={() => void execute(item)} className="ml-7 min-h-11 text-xs font-bold text-sky-300">Tentar novamente</button>}
      </li>;
    })}</ul>}
  </section>;
}
