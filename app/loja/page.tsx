'use client';

import { stockLevel, stockBelowConfiguredMinimum } from '@/lib/stock';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Power, Users, UsersRound, UserRound, Store, BellRing, Bike, TrendingUp, Package, Wallet, PackagePlus, Boxes, AlertTriangle, Check, ChevronRight, X, Calendar, Clock, Trash2, Plus, Info, ChevronDown, ChevronLeft, Crosshair, ReceiptText, ShieldCheck, Inbox, SlidersHorizontal, Truck, ChartNoAxesCombined, type LucideIcon, CalendarClock, Banknote, Sparkles } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { PageHeader } from '@/components/layout/PageHeader';
import { AddressAutocomplete } from '@/components/deliveries/AddressAutocomplete';
import { useStoreDashboard } from '@/hooks/useStoreDashboard';
import { PerformanceModals } from '@/components/store/PerformanceModals';
import { OperationalCalendar } from '@/components/store/OperationalCalendar';
import { StoreTimePicker } from '@/components/store/StoreTimePicker';
import { PremiumDateField } from '@/components/ui/PremiumTemporalFields';
import { useDeliveryIntelligence } from '@/hooks/useDeliveryIntelligence';
import { isWithinSchedule, validateSchedule } from '@/lib/operational-time';
import type { DaySchedule, StorePause, Shift, HolidayOverride } from '@/types';
import { requestDeviceLocation, LocationFailure, type LocationFailureCode } from '@/lib/device-location';
import { LocationPermissionGuide } from '@/components/location/LocationPermissionGuide';
import { storedOriginPoint, hasSpecificStoreAddress } from '@/lib/store-origin';
import { extractLatLngFromMapsUrl, parseCoordinateString } from '@/lib/maps';
import { SiteAdminHub } from '@/components/store/SiteAdminHub';
import { OperationalAttentionQueue } from '@/components/store/OperationalAttentionQueue';
import { loadHolidayCalendar } from '@/lib/store/holidayCache';
import { configuredMarketplaceMode, mergeMarketplacePreference } from '@/lib/operation/marketplace-modes';
import { ShiftBriefing } from '@/components/home/ShiftBriefing';
import { OperationalAssistant } from '@/components/home/OperationalAssistant';
import { SiteKnowledgeCard } from '@/components/store/SiteKnowledgeCard';
import { OperationalDemandCard } from '@/components/home/OperationalDemandCard';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { selectedShiftContext, currentOpenShift } from '@/lib/operation/shift-context';
import { ShiftRosterSheet } from '@/components/store/ShiftRosterSheet';
import { isSuperadminUid } from '@/lib/access/roles';
import { confirmOperationalAction } from '@/lib/operation/operational-confirmation';
import { PremiumEmptyState } from '@/components/ui/premium';
import { EarlierOpenRoutesNotice } from '@/components/routes/EarlierOpenRoutesNotice';

const DAYS_OF_WEEK = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

// Feedback tatil e estritamente nao bloqueante: falha do Android nunca impede persistencia.
const touchFeedback = (style: ImpactStyle): void => {
  if (!Capacitor.isNativePlatform()) return;
  try { void Haptics.impact({ style }).catch(() => undefined); } catch { /* plugin indisponivel */ }
};

const formatMoney = (val: number) => val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Entrada de gestão em linha: ícone semântico, nome e seta. */
function StoreRow({ icon: Icon, tone, label, ariaLabel, onClick }: { icon: LucideIcon; tone: string; label: string; ariaLabel?: string; onClick: () => void }) {
  return <button type="button" aria-label={ariaLabel} onClick={onClick} className="flex min-h-[52px] w-full items-center gap-3.5 px-1 text-left active:bg-white/[.04]">
    <Icon size={20} strokeWidth={1.9} className={`shrink-0 ${tone}`} aria-hidden="true"/><span className="min-w-0 flex-1 text-sm font-medium text-zinc-100">{label}</span><ChevronRight size={16} className="shrink-0 text-zinc-600" aria-hidden="true"/>
  </button>;
}

export default function LojaPage() {
  const router = useRouter();
  const [isMounted, setIsMounted] = useState(false);
  const [consultationOpen,setConsultationOpen]=useState(false);
  const isOwner=useAppStore(s=>isSuperadminUid(s.user?.uid));
  const [rosterMode,setRosterMode]=useState<'open'|'edit'|null>(null);

  const motoboys = useAppStore((state) => state.motoboys);
  const isPrivacyMode = useAppStore((state) => state.isPrivacyMode);
  const togglePrivacyMode = useAppStore((state) => state.togglePrivacyMode);

  const hasHydrated = useAppStore((state) => state.hasHydrated);
  const storeSettings = useAppStore((state) => state.storeSettings) || {};
  const updateStoreSettings = useAppStore((state) => state.updateStoreSettings);
  const routeAlertsEnabled = useAppStore((state) => state.routeAlertsEnabled);
  const setRouteAlertsEnabled = useAppStore((state) => state.setRouteAlertsEnabled);
  const routeOrderingMode = storeSettings.routeOrderingMode === 'smart' ? 'smart' : 'manual';
  const routeReminderActive = storeSettings.routeReminderEnabled !== false;
  const sitePrepLead = ([15,30,60] as const).find(v => v === storeSettings.sitePreparationLeadMinutes) || 30;
  const autoCloseActive = storeSettings.autoCloseCompletedRoutes !== false;
  // R197: preferências remotas têm gravação única e feedback somente após persistência.
  const quickPreferenceInFlight = useRef(false);
  const [quickPreferenceBusy, setQuickPreferenceBusy] = useState(false);
  const saveQuickPreference = async (patch: Parameters<typeof updateStoreSettings>[0]) => {
    if (quickPreferenceInFlight.current || storeSettingsBusy || storeToggleBusy) return;
    quickPreferenceInFlight.current = true;
    setQuickPreferenceBusy(true);
    try {
      await updateStoreSettings(patch);
      toast.success('Preferência operacional salva.');
      touchFeedback(ImpactStyle.Light);
    } catch {
      toast.error('Não foi possível salvar a preferência.', { description: 'A configuração anterior foi preservada.' });
    } finally {
      quickPreferenceInFlight.current = false;
      setQuickPreferenceBusy(false);
    }
  };

  const [isStoreOpen, setIsStoreOpen] = useState(false);
  const toggleInFlight = useRef(false);
  const settingsInFlight = useRef(false);
  const [storeToggleBusy, setStoreToggleBusy] = useState(false);
  const [storeSettingsBusy, setStoreSettingsBusy] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [storeAddress, setStoreAddress] = useState('Patos de Minas, MG');
  const [storePoint, setStorePoint] = useState<{lat:number;lng:number}|null>(null);
  const [storeLocationReference,setStoreLocationReference]=useState('');

  // Dashboard Hook
  const dashboardData = useStoreDashboard();

  const intelligence = useDeliveryIntelligence({
    lookbackDays: 30,
    minimumSample: 5,
    highlightLimit: 2,
  });
  const [isLogisticsModalOpen, setIsLogisticsModalOpen] = useState(false);
  const [isRevenueModalOpen, setIsRevenueModalOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isScheduleEditorOpen, setIsScheduleEditorOpen] = useState(false);
  const [showStoreSettings, setShowStoreSettings] = useState(false);
  const [manageShift, setManageShift] = useState(false);
  const stockProducts = useAppStore(state => state.stockProducts);
  const restock = useMemo(() => (stockProducts || []).filter(item => item.active && (stockLevel(item) === 'zero' || stockBelowConfiguredMinimum(item))).length, [stockProducts]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // R54: links profundos vindos das Preferências abrem o editor canônico.
  useEffect(() => {
    const hash = window.location.hash;
    if (hash === '#dfl-loja-configuracoes') setIsSettingsOpen(true);
    if (hash === '#dfl-loja-expediente') setIsScheduleEditorOpen(true);
  }, []);

  // Expediente Avançado
  const [activeTab, setActiveTab] = useState<'horarios' | 'pausas' | 'feriados'>('horarios');
  const [schedule, setSchedule] = useState<Record<number, DaySchedule>>({});
  const activeMotoboys = useMemo(() => motoboys.filter((motoboy) => motoboy.active), [motoboys]);
  const activeScheduleDays = useMemo(() => DAYS_OF_WEEK.map((name, index) => ({ name, index, data: schedule[index] || { active: false, shifts: [] } })).filter((item) => item.data.active && item.data.shifts.length > 0), [schedule]);
  const [pauses, setPauses] = useState<StorePause[]>([]);
  const [holidaysOverrides, setHolidaysOverrides] = useState<Record<string, HolidayOverride>>({});
  const [apiHolidays, setApiHolidays] = useState<any[]>([]);

  // Editores
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [editingDays,setEditingDays]=useState<number[]>([]);
  const [editingHoliday,setEditingHoliday]=useState<string|null>(null);
  const [exceptionDate,setExceptionDate]=useState('');
  const [tempDaySchedule, setTempDaySchedule] = useState<DaySchedule>({ active: false, shifts: [] });
  const [isPauseModalOpen, setIsPauseModalOpen] = useState(false);
  const [tempPause, setTempPause] = useState<StorePause>({ id: '', start_date: '', end_date: '', reason: '' });

  const [timePicker, setTimePicker] = useState<{ isOpen: boolean; shiftIndex: number; field: 'start' | 'end'; hour: string; minute: string; } | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;

    setIsStoreOpen(storeSettings.isOpen ?? false);
    setAlertsEnabled(storeSettings.alertsEnabled ?? false);
    setStoreAddress(
      storeSettings.storeAddress ||
        'Patos de Minas, MG',
    );

    setStorePoint(
      Number.isFinite(storeSettings.storeLatitude) &&
        Number.isFinite(storeSettings.storeLongitude)
        ? {
            lat: Number(storeSettings.storeLatitude),
            lng: Number(storeSettings.storeLongitude),
          }
        : null,
    );

    setStoreLocationReference(
      storeSettings.storeMapsLink || '',
    );

    setSchedule(storeSettings.schedule || {});
    setPauses(storeSettings.pauses || []);
    setHolidaysOverrides(
      storeSettings.holidaysOverrides || {},
    );
  }, [hasHydrated, storeSettings]);

  useEffect(() => {
    if (!hasHydrated) return;
    let mounted = true;
    void loadHolidayCalendar(new Date().getFullYear())
      .then((holidays) => {
        if (!mounted) return;
        const yesterday = Date.now() - 86_400_000;
        setApiHolidays(holidays.filter(holiday => new Date(holiday.date).getTime() >= yesterday));
      })
      .catch(() => { /* Feriados externos são opcionais e não bloqueiam a Loja. */ });
    return () => { mounted = false; };
  }, [hasHydrated]);

  const toggleStore = async () => {
    if (toggleInFlight.current || settingsInFlight.current || !shiftContext.canManage) return;
    toggleInFlight.current = true;
    setStoreToggleBusy(true);
    touchFeedback(ImpactStyle.Heavy);

    const previousState = isStoreOpen;
    const newState = !previousState;

    try {
      if (!newState && !await confirmOperationalAction({title:'Encerrar expediente?',description:'Esta ação encerra o expediente da loja. Não finaliza rotas, confirma pagamentos nem registra acertos automaticamente.',confirmLabel:'Encerrar expediente',danger:true})) return;
      await updateStoreSettings({isOpen:newState});
      setIsStoreOpen(useAppStore.getState().storeSettings.isOpen);

      toast.success(
        newState
          ? 'Operação aberta!'
          : 'Operação fechada!',
      );
    } catch (error) {
      setIsStoreOpen(useAppStore.getState().storeSettings.isOpen);

      toast.error(
        'Não foi possível alterar a operação.',
        {
          description:
            'A alteração não foi confirmada. Atualize a operação antes de tentar novamente.',
        },
      );
    } finally {
      toggleInFlight.current = false;
      setStoreToggleBusy(false);
    }
  };

  const handleSaveAllSettings = async (
    e?: React.FormEvent,
  ) => {
    if (e) e.preventDefault();
    if (settingsInFlight.current || toggleInFlight.current) return;
    settingsInFlight.current = true;
    setStoreSettingsBusy(true);
    touchFeedback(ImpactStyle.Medium);

    try {
      await updateStoreSettings({
        storeAddress: storeAddress.trim(),
        storeLatitude: storePoint?.lat,
        storeLongitude: storePoint?.lng,
        storeMapsLink:
          storeLocationReference.trim() ||
          undefined,
        alertsEnabled,
        schedule,
        pauses,
        holidaysOverrides,
      });

      toast.success(
        'Configurações da operação salvas.',
      );
    } catch (error) {
      toast.error(
        'Não foi possível salvar as configurações.',
        {
          description:
            'Confira sua conexão e tente novamente.',
        },
      );
    } finally {
      settingsInFlight.current = false;
      setStoreSettingsBusy(false);
    }
  };

  const [capturingStoreLocation, setCapturingStoreLocation] = useState(false);
  const [locationFailure, setLocationFailure] = useState<LocationFailureCode | null>(null);
  const captureStoreLocation = async () => {
    if (capturingStoreLocation) return;
    setCapturingStoreLocation(true);
    setLocationFailure(null);
    try {
      const point = await requestDeviceLocation();
      await updateStoreSettings({ storeLatitude: point.lat, storeLongitude: point.lng });
      setStorePoint(point);
      toast.success('Origem das rotas salva com a localização atual.');
      if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light);
    } catch (error) {
      setLocationFailure(error instanceof LocationFailure ? error.code : 'unknown');
      toast.error('Não foi possível salvar a localização.', { description: error instanceof Error ? error.message : 'Confira as permissões do dispositivo.' });
    } finally {
      setCapturingStoreLocation(false);
    }
  };
  const applyStoreReference=()=>{const point=parseCoordinateString(storeLocationReference)||extractLatLngFromMapsUrl(storeLocationReference);if(!point)return toast.error('Cole coordenadas ou um link completo do Maps com latitude e longitude.');setStorePoint(point);toast.success('Origem da loja reconhecida. Salve as configurações.')};

  const openDayEditor = (dayIndex: number) => {
    if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light);
    setEditingHoliday(null);setEditingDays([dayIndex]);setEditingDay(dayIndex);
    const day=schedule[dayIndex]||{active:false,shifts:[]};
    setTempDaySchedule({...day,shifts:day.shifts.map(s=>({...s}))});
  };

  const openHolidayEditor=(key:string)=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return;
    const weekday=new Date(key+'T12:00:00Z').getUTCDay();
    const day=holidaysOverrides[key]||schedule[weekday]||{active:false,shifts:[]};
    setEditingHoliday(key);setEditingDays([weekday]);setEditingDay(weekday);
    setTempDaySchedule({active:day.active,shifts:day.shifts.map(s=>({...s}))});
  };
  const [savingSchedule, setSavingSchedule] = useState(false);
  const saveDayEditor = async () => {
    if (savingSchedule || editingDay === null) return;
    const error = validateSchedule(tempDaySchedule);
    if (error) { toast.error('Confira os horários', { description: error }); return; }
    const nextSchedule = {...schedule};
    for(const day of editingDays.length?editingDays:[editingDay])nextSchedule[day]={...tempDaySchedule,shifts:tempDaySchedule.shifts.map(shift=>({...shift}))};
    setSavingSchedule(true);
    try {
      if(editingHoliday){
        const next={...holidaysOverrides,[editingHoliday]:{date:editingHoliday,active:tempDaySchedule.active,shifts:tempDaySchedule.shifts.map(shift=>({...shift}))}};
        await updateStoreSettings({holidaysOverrides:next});setHolidaysOverrides(next);
      }else{await updateStoreSettings({ schedule: nextSchedule });setSchedule(nextSchedule);}
      setEditingHoliday(null);
      setEditingDay(null);
      toast.success('Horário salvo na operação.');
      if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Medium);
    } catch {
      toast.error('Não foi possível salvar o horário.', { description: 'O editor foi mantido aberto para tentar novamente.' });
    } finally {
      setSavingSchedule(false);
    }
  };

  const applyQuickAdjustment = (type: '24h' | 'almoco' | 'janta' | 'ambos') => {
    if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light);
    let s: Shift[] = [];
    if (type === '24h') s = [{ start: '00:00', end: '23:59' }];
    if (type === 'almoco') s = [{ start: '11:00', end: '15:00' }];
    if (type === 'janta') s = [{ start: '18:00', end: '23:00' }];
    if (type === 'ambos') s = [{ start: '11:00', end: '15:00' }, { start: '18:00', end: '23:00' }];
    setTempDaySchedule(p => ({ ...p, active: true, shifts: s }));
  };

  const confirmTimePicker = (selected?:{hour:string;minute:string}) => {
    if (!timePicker) return;
    if (editingDay !== null) {
      setTempDaySchedule(prev => {
        const ns = prev.shifts.map(shift => ({ ...shift }));
        const t = `${selected?.hour??timePicker.hour}:${selected?.minute??timePicker.minute}`;
        if (timePicker.field === 'start') ns[timePicker.shiftIndex].start = t; else ns[timePicker.shiftIndex].end = t;
        return { ...prev, shifts: ns };
      });
    }
    setTimePicker(null);
  };

  const scheduledOpenNow = isWithinSchedule(
    new Date(),
    schedule,
    pauses,
    holidaysOverrides,
  );

  const todayKey=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
  const shiftContext=selectedShiftContext(storeSettings,dashboardData.selectedDateKey,todayKey);
  const activeShift=currentOpenShift(storeSettings,new Date());
  const otherShift=Boolean(activeShift&&activeShift.date!==dashboardData.selectedDateKey);
  const liveContext=shiftContext.state==='open'||(dashboardData.selectedDateKey===todayKey&&!otherShift);
  const historical=!liveContext;
  const selectedOpenRoutes=dashboardData.selectedDateRoutes.filter(r=>r.status==='aberta').length;
  const shiftClock=(value:string)=>{const date=new Date(value);const time=date.toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).replace(':','h');const day=date.toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});return (day===todayKey?'hoje':date.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit'}))+' às '+time;};
  const todaySchedule=holidaysOverrides[todayKey]||schedule[new Date(todayKey+'T12:00:00').getDay()];
  const plannedHours=!historical&&todaySchedule?.active&&todaySchedule.shifts.length?{end:todaySchedule.shifts[todaySchedule.shifts.length-1].end.replace(':','h'),label:todaySchedule.shifts.map(shift=>`${shift.start.replace(':','h')}–${shift.end.replace(':','h')}`).join(' · ')}:null;
  const roster=shiftContext.receipt?.roster;
  const rosterSize=roster?roster.motoboyIds.length+roster.teamMemberIds.length:0;
  if (!isMounted || !hasHydrated) return null;

  return (
    <div className="dfl-page dfl-loja-v7 flex flex-col gap-4 animate-in fade-in duration-300 relative">
      <PageHeader root title="Minha Loja" subtitle="Operação, pessoas e gestão do negócio" to="/" />
      {historical&&<div className="flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[.05] px-3 py-2"><Calendar size={16} className="shrink-0 text-amber-300"/><span className="min-w-0 flex-1 text-xs font-bold text-amber-200">{dashboardData.formattedDateLabel} <small className="block text-[10px] font-normal text-zinc-400">Consultando histórico</small></span><button type="button" onClick={()=>dashboardData.setSelectedDateKey(activeShift?.date||todayKey)} className="min-h-10 rounded-lg bg-amber-500/10 px-3 text-xs font-bold text-amber-200">{activeShift?'Expediente':'Hoje'}</button></div>}
      <section id="dfl-loja-abertura" className={'rounded-[22px] p-4 '+(shiftContext.state==='open'?'bg-emerald-500/[.09]':'bg-zinc-900/70')}>
        <div className="flex items-center gap-3.5">
          <span className={'grid h-12 w-12 shrink-0 place-items-center rounded-2xl '+(shiftContext.state==='open'?'bg-emerald-500/15 text-emerald-300':'bg-zinc-800 text-zinc-300')}><Store size={23} aria-hidden="true"/></span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-black text-zinc-50">{shiftContext.state==='open'?'Expediente aberto':shiftContext.state==='closed'?'Expediente encerrado':!historical&&isStoreOpen?'Loja aberta · início não registrado':historical?'Abertura não registrada':'Expediente não iniciado'}</p>
            <p className="mt-0.5 text-xs text-zinc-400">{shiftContext.receipt?(shiftContext.receipt.closedAt?'Das '+shiftClock(shiftContext.receipt.openedAt)+' às '+shiftClock(shiftContext.receipt.closedAt):'Iniciado em '+shiftClock(shiftContext.receipt.openedAt)):historical?'Nenhuma abertura registrada neste período.':scheduledOpenNow?'Dentro do horário programado.':'Fora do horário programado.'}</p>
          </div>
          {shiftContext.state==='open'&&<span className="h-2.5 w-2.5 shrink-0 self-start rounded-full bg-emerald-400" aria-hidden="true"/>}
        </div>
        {(plannedHours||shiftContext.receipt?.roster)&&<dl className="mt-4 grid grid-cols-2 gap-3">
          {plannedHours&&<div><dt className="text-[11px] text-zinc-500">{shiftContext.state==='open'?'Encerramento previsto':'Horário de hoje'}</dt><dd className="mt-0.5 text-sm font-black tabular-nums text-zinc-100">{shiftContext.state==='open'?plannedHours.end:plannedHours.label}</dd></div>}
          {shiftContext.receipt?.roster&&<div><dt className="text-[11px] text-zinc-500">Equipe confirmada</dt><dd className="mt-0.5 text-sm font-black text-zinc-100">{rosterSize} {rosterSize===1?'pessoa':'pessoas'}</dd></div>}
        </dl>}
        {activeShift&&otherShift&&<button type="button" onClick={()=>dashboardData.setSelectedDateKey(activeShift.date)} className="mt-3 min-h-11 w-full rounded-xl bg-emerald-500/10 text-xs font-bold text-emerald-300">Consultar expediente em andamento</button>}
        {shiftContext.canManage&&<>
          {isStoreOpen&&selectedOpenRoutes>0&&<p className="mt-3 text-xs text-amber-300">Há rotas abertas. Conclua as entregas normalmente, mesmo após o horário previsto.</p>}
          <button type="button" aria-expanded={isStoreOpen?manageShift:undefined} onClick={()=>{if(isStoreOpen){setManageShift(value=>!value);return;}if(isOwner)setRosterMode('open');else void toggleStore();}} disabled={storeToggleBusy||storeSettingsBusy} aria-busy={storeToggleBusy} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/15 text-sm font-bold text-emerald-200 disabled:opacity-50"><Power size={16} aria-hidden="true"/>{storeToggleBusy?'Confirmando…':isStoreOpen?'Gerenciar expediente':'Abrir expediente'}</button>
          {isStoreOpen&&manageShift&&<div className="mt-2 grid gap-2">
            {isOwner&&shiftContext.state==='open'&&<button type="button" onClick={()=>setRosterMode('edit')} disabled={storeToggleBusy||storeSettingsBusy} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-violet-500/10 px-3 text-left text-xs font-bold text-violet-200"><Users size={16}/><span className="flex-1">{shiftContext.receipt?.roster?'Alterar equipe do expediente':'Confirmar equipe do expediente'}</span><ChevronRight size={16}/></button>}
            <button type="button" onClick={()=>void toggleStore()} disabled={storeToggleBusy||storeSettingsBusy} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-rose-500/10 px-3 text-left text-xs font-bold text-rose-200"><Power size={16}/><span className="flex-1">Encerrar expediente</span></button>
          </div>}
        </>}
        <button type="button" onClick={()=>{setShowStoreSettings(true);setIsScheduleEditorOpen(true);setActiveTab('horarios');setTimeout(()=>document.getElementById('dfl-loja-expediente')?.scrollIntoView({block:'start'}),50);}} className="mt-1 flex min-h-12 w-full items-center gap-3 text-left text-sm text-zinc-300"><CalendarClock size={17} className="text-zinc-400" aria-hidden="true"/><span className="flex-1">Programação semanal</span><ChevronRight size={15} className="text-zinc-500" aria-hidden="true"/></button>
      </section>
      {!historical&&!isStoreOpen&&scheduledOpenNow&&<details className="rounded-xl border border-zinc-800 p-2"><summary className="cursor-pointer px-2 py-2 text-xs font-bold text-zinc-400">Conferência de abertura · opcional</summary><ShiftBriefing showOpenAction={false}/></details>}
      {rosterMode&&<ShiftRosterSheet mode={rosterMode} onClose={()=>setRosterMode(null)}/>}
      <section id="dfl-loja-acessos" aria-label="Centro de acessos da Loja" className="scroll-mt-24 space-y-3">
        <h2 className="px-1 font-heading text-sm font-black text-zinc-100">Operação de hoje</h2>
        {liveContext&&<OperationalAttentionQueue orders={dashboardData.selectedDateOrders} selectedDateKey={dashboardData.selectedDateKey} onFinance={()=>setIsRevenueModalOpen(true)}/>}
        <div className="grid grid-cols-3 gap-2" aria-label="Operação da Loja">
          <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/loja/caixa-de-entrada',true))} className="flex min-h-[84px] flex-col justify-center gap-2.5 rounded-2xl bg-zinc-900/70 p-2.5 text-left"><Inbox size={24} className="text-violet-300"/><b className="text-[11px] leading-tight min-[360px]:whitespace-nowrap">Caixa de Entrada</b></button>
          <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/entregas?date=${encodeURIComponent(dashboardData.selectedDateKey)}`,true))} aria-label={`Abrir pedidos: ${dashboardData.selectedDateOrderCount} no período · Todos os pedidos`} className="flex min-h-[84px] flex-col justify-center gap-2.5 rounded-2xl bg-zinc-900/70 p-2.5 text-left"><Package size={24} className="text-emerald-300"/><b className="text-[11px]">Pedidos</b></button>
          <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/rotas?date=${encodeURIComponent(dashboardData.selectedDateKey)}`,true))} aria-label={`Abrir rotas: ${dashboardData.selectedDateRoutes.length} no período · Acompanhar sequência e motoboys`} className="flex min-h-[84px] flex-col justify-center gap-2.5 rounded-2xl bg-zinc-900/70 p-2.5 text-left"><Bike size={24} className="text-sky-300"/><b className="text-[11px]">Rotas<span className="block text-[10px] font-semibold tabular-nums text-zinc-400">{dashboardData.selectedDateRoutes.length} neste dia</span></b></button>
        </div>
        <SiteAdminHub selectedDateOrders={dashboardData.selectedDateAllOrders} selectedDateLabel={dashboardData.formattedDateLabel} liveContext={liveContext}/>
        {liveContext&&<EarlierOpenRoutesNotice/>}
        {liveContext&&<SiteKnowledgeCard onReview={domain=>{if(domain==='platform'){router.push(withCurrentOperationalReturnTo('/mais/preferencias',true));return;}setShowStoreSettings(true);if(domain==='hours'){setIsScheduleEditorOpen(true);setActiveTab('horarios');}setTimeout(()=>document.getElementById(domain==='hours'?'dfl-loja-expediente':'dfl-loja-ajustes')?.scrollIntoView({block:'start'}),50);}}/>}
        <nav aria-label="Acesso rápido a confirmações">
          <StoreRow icon={ShieldCheck} tone="text-red-300" label="Confirmar iFood" ariaLabel="Confirmar códigos pendentes do iFood" onClick={()=>router.push(withCurrentOperationalReturnTo('/confirmacoes',true))}/>
        </nav>
        <h3 className="px-1 pt-2 text-sm font-black text-zinc-100">Gestão e abastecimento</h3>
        <div id="dfl-loja-gestao" aria-label="Gestão e financeiro">
          <StoreRow icon={PackagePlus} tone="text-amber-300" label="Compras" onClick={()=>router.push(withCurrentOperationalReturnTo('/abastecimentos',true))}/>
          <StoreRow icon={Boxes} tone="text-emerald-300" label="Estoque" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque',true))}/>
          <StoreRow icon={Truck} tone="text-sky-300" label="Coletas" onClick={()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/coletas',true))}/>
          <StoreRow icon={ReceiptText} tone="text-orange-300" label="Despesas operacionais" onClick={()=>router.push(withCurrentOperationalReturnTo('/despesas',true))}/>
          <StoreRow icon={Truck} tone="text-sky-300" label="Fornecedores" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/fornecedores',true))}/>
          <StoreRow icon={ChartNoAxesCombined} tone="text-violet-300" label="Preços e cotações" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/precos',true))}/>
          <StoreRow icon={Wallet} tone="text-emerald-300" label="Acertos" onClick={()=>router.push(withCurrentOperationalReturnTo('/motoboys?filter=acertos',true))}/>
        </div>
        <h3 className="px-1 pt-2 text-sm font-black text-zinc-100">Pessoas e equipe</h3>
        <nav aria-label="Pessoas e entregadores · acesso imediato">
          <StoreRow icon={UserRound} tone="text-sky-300" label="Clientes" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes',true))}/>
          <StoreRow icon={Bike} tone="text-emerald-300" label="Motoboys" onClick={()=>router.push(withCurrentOperationalReturnTo('/motoboys',true))}/>
          <StoreRow icon={UsersRound} tone="text-violet-300" label="Equipe" onClick={()=>router.push(withCurrentOperationalReturnTo('/equipe',true))}/>
        </nav>
      </section>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <div>
                        <h2 className="font-heading text-[15px] font-black text-zinc-100">Resumo operacional</h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); dashboardData.goToPreviousDay(); }}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-500 active:scale-95"
              aria-label="Dia anterior"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              onClick={() => setIsCalendarOpen(true)}
              className="min-w-[82px] rounded-full border border-zinc-800 bg-zinc-900 px-3 py-2 text-[10px] font-black text-zinc-300 active:scale-95"
            >
              {dashboardData.formattedDateLabel}
            </button>
            <button
              onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); dashboardData.goToNextDay(); }}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-500 active:scale-95"
              aria-label="Próximo dia"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setIsLogisticsModalOpen(true)} className="flex min-w-0 flex-col rounded-[20px] bg-sky-500/[.09] p-3.5 text-left active:scale-[.99]">
            <span className="flex items-center gap-2 text-xs font-bold text-sky-300"><Bike size={17} aria-hidden="true"/>Rotas e entregas</span>
            <span className="mt-2 font-heading text-2xl font-black tabular-nums text-zinc-50">{dashboardData.totalEntregas}</span>
            <span className="text-[11px] text-zinc-500">{dashboardData.totalEntregas === 1 ? 'entrega' : 'entregas'}</span>
            <span className="mt-2 text-[11px] text-zinc-400">{dashboardData.completedDeliveries} concluída{dashboardData.completedDeliveries === 1 ? '' : 's'} · {dashboardData.selectedDateRoutes.length} rota{dashboardData.selectedDateRoutes.length === 1 ? '' : 's'}</span>
            <span className="mt-auto flex items-center justify-between pt-3 text-xs font-bold text-sky-300">Ver resumo<ChevronRight size={15} aria-hidden="true"/></span>
          </button>
          <button type="button" onClick={() => setIsRevenueModalOpen(true)} className="flex min-w-0 flex-col rounded-[20px] bg-emerald-500/[.09] p-3.5 text-left active:scale-[.99]">
            <span className="flex items-center gap-2 text-xs font-bold text-emerald-300"><Banknote size={17} aria-hidden="true"/>Pedidos</span>
            <span className="mt-2 break-words font-heading text-xl font-black tabular-nums text-emerald-300">{isPrivacyMode ? 'R$ •••••' : `R$ ${formatMoney(dashboardData.faturamentoTotal)}`}</span>
            <span className="mt-2 text-[11px] text-zinc-400">Valor dos pedidos no período</span>
            <span className="mt-auto flex items-center justify-between pt-3 text-xs font-bold text-emerald-300">Ver resumo<ChevronRight size={15} aria-hidden="true"/></span>
          </button>
        </div>
        {(intelligence.summary.total > 0 || restock > 0) && <section className="rounded-[20px] bg-zinc-900/70 p-4" aria-label="Ferramentas de consulta">
          <p className="flex items-center gap-2 text-xs font-bold text-amber-300"><Sparkles size={16} aria-hidden="true"/>Ligeiro<span className="ml-auto font-medium text-zinc-500">Leitura do dia</span></p>
          <p className="mt-3 text-[15px] font-black leading-snug text-zinc-50">{liveContext && restock > 0 ? `${restock} ${restock === 1 ? 'produto precisa' : 'produtos precisam'} de reposição` : intelligence.highlights[0]?.title || intelligence.insights[0]?.title || 'Há leituras disponíveis para este período'}</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">{liveContext && restock > 0 ? 'Zerados ou abaixo do mínimo configurado.' : `${intelligence.summary.total} ${intelligence.summary.total === 1 ? 'sinal' : 'sinais'} no período, com evidências nos Relatórios.`}</p>
          {liveContext && restock > 0 && <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo('/estoque/compras',true))} className="mt-3 flex min-h-11 w-full items-center justify-between border-t border-white/[.07] text-[13px] font-bold text-amber-300">Revisar abastecimento<ChevronRight size={16} aria-hidden="true"/></button>}
          {intelligence.summary.total > 0 && <button type="button" aria-expanded={consultationOpen} onClick={() => setConsultationOpen(value => !value)} className={`flex min-h-11 w-full items-center justify-between border-t border-white/[.07] text-[13px] font-bold text-amber-300 ${liveContext && restock > 0 ? '' : 'mt-3'}`}>Entender o desempenho<ChevronDown size={16} className={consultationOpen ? 'rotate-180' : ''} aria-hidden="true"/></button>}
          {consultationOpen&&<div className="space-y-2 pt-2"><OperationalAssistant dayDeliveries={dashboardData.selectedDateOrders} dateKey={dashboardData.selectedDateKey} insightsOnly/><OperationalDemandCard /><button
          type="button"
          onClick={() => router.push(withCurrentOperationalReturnTo('/relatorios',true))}
          className="w-full rounded-[20px] border border-indigo-500/12 bg-indigo-500/[.025] p-3.5 text-left active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-500/[.08] text-indigo-400">
              <TrendingUp size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-x-2 gap-y-1 text-[9px] font-black">
                {intelligence.summary.warning > 0 && (
                  <span className="text-red-400">{intelligence.summary.warning} alerta{intelligence.summary.warning === 1 ? '' : 's'}</span>
                )}
                {intelligence.summary.attention > 0 && (
                  <span className="text-amber-400">{intelligence.summary.attention} atenção</span>
                )}
                {intelligence.summary.positive > 0 && (
                  <span className="text-emerald-400">{intelligence.summary.positive} positivo{intelligence.summary.positive === 1 ? '' : 's'}</span>
                )}
                {intelligence.summary.info > 0 && (
                  <span className="text-sky-400">{intelligence.summary.info} leitura{intelligence.summary.info === 1 ? '' : 's'}</span>
                )}
                {intelligence.summary.total === 0 && (
                  <span className="text-zinc-500">Ainda sem sinais suficientes</span>
                )}
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] font-black leading-snug text-zinc-300">
                {intelligence.highlights[0]?.title || 'Ainda não há recomendações para este período'}
              </p>
              <p className="mt-1 text-[9px] text-zinc-600">
                Toque para abrir evidências e contexto nos Relatórios.
              </p>
            </div>
            <ChevronRight size={16} className="shrink-0 text-zinc-700" />
          </div>
        </button><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/inteligencia',true))} className="flex min-h-11 w-full items-center gap-2 px-2 text-left text-xs font-bold text-sky-300"><span className="flex-1">Abrir inteligência avançada</span><ChevronRight size={16}/></button></div>}
        </section>}
      </section>

      <button type="button" aria-expanded={showStoreSettings} aria-controls="dfl-loja-ajustes" onClick={()=>setShowStoreSettings(value=>!value)} className="flex min-h-[56px] w-full items-center gap-3.5 border-t border-zinc-800 px-1 text-left">
        <SlidersHorizontal size={20} className="shrink-0 text-zinc-400" aria-hidden="true"/><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-zinc-100">Configurações da loja</span><span className="block text-[11px] text-zinc-500">Horários, pausas, feriados e regras</span></span>
        <ChevronDown size={17} className={`shrink-0 text-zinc-600 ${showStoreSettings?'rotate-180':''}`} aria-hidden="true"/>
      </button>
      <div id="dfl-loja-ajustes" hidden={!showStoreSettings} className={showStoreSettings?'flex flex-col gap-4':undefined}>
        <p className="px-1 text-xs text-zinc-500">Mudar a programação não altera o expediente já registrado.</p>
      <section id="dfl-loja-expediente" className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="font-heading text-base font-black text-zinc-100">Horários de funcionamento</h2>
          </div>
          <button
            onClick={() => { setActiveTab('horarios'); setIsScheduleEditorOpen((value) => !value); }}
            className="text-[10px] font-black text-emerald-300"
          >
            {isScheduleEditorOpen ? 'Fechar editor' : 'Editar semana'}
          </button>
        </div>

        {isScheduleEditorOpen && (
          <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/[.06] px-3 py-2 text-[11px] font-medium text-emerald-300">
            Toque em um dia, ajuste os horários e confirme. Você também pode aplicar a outros dias. O relógio não encerra o expediente real. O horário que o cliente vê é definido no Admin do Site.
          </p>
        )}
        {!isScheduleEditorOpen && (() => {
          const hours = Array.from(new Set(activeScheduleDays.length ? DAYS_OF_WEEK.map((_, index) => schedule[index]).filter(day => day?.active && day.shifts.length).map(day => day.shifts.map(shift => `${shift.start} às ${shift.end}`).join(' e ')) : []));
          return <div>
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map(index => {
                const dayData = schedule[index] || { active: false, shifts: [] };
                const active = dayData.active && dayData.shifts.length > 0;
                const short = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][index];
                return <button type="button" key={index} onClick={() => openDayEditor(index)} aria-label={`${DAYS_OF_WEEK[index]}: ${active ? dayData.shifts.map(shift => `${shift.start} às ${shift.end}`).join(', ') : 'fechada'}. Editar`}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl text-xs font-bold active:scale-95 ${active ? 'bg-emerald-500/20 text-emerald-200' : 'bg-zinc-900 text-zinc-500'}`}>
                  {short}<span aria-hidden="true">{active ? '✓' : '–'}</span>
                </button>;
              })}
            </div>
            <div className="mt-3 rounded-2xl bg-emerald-500/[.07] px-4 py-3">
              <p className="text-sm font-bold text-zinc-100">{activeScheduleDays.length} {activeScheduleDays.length === 1 ? 'dia' : 'dias'} de funcionamento por semana</p>
              <p className="mt-0.5 text-xs text-zinc-400">{hours.length === 0 ? 'Nenhum horário definido' : hours.length === 1 ? `Das ${hours[0]}` : 'Horários diferentes por dia: toque no dia para ver'}</p>
            </div>
            <button type="button" onClick={() => { setActiveTab('feriados'); setIsScheduleEditorOpen(true); }} className="mt-1 flex min-h-[52px] w-full items-center gap-3.5 px-1 text-left">
              <Calendar size={19} className="shrink-0 text-sky-300" aria-hidden="true"/><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-zinc-100">Horários especiais e feriados</span>{(Object.keys(holidaysOverrides).length > 0 || pauses.length > 0) && <span className="block text-[11px] text-zinc-500">{Object.keys(holidaysOverrides).length} {Object.keys(holidaysOverrides).length === 1 ? 'data especial' : 'datas especiais'} · {pauses.length} {pauses.length === 1 ? 'pausa' : 'pausas'}</span>}</span><ChevronRight size={16} className="shrink-0 text-zinc-600" aria-hidden="true"/>
            </button>
          </div>;
        })()}

        {isScheduleEditorOpen && (
          <div className="flex flex-col overflow-hidden rounded-[28px] border border-zinc-800 bg-zinc-900/45">
            <div className="flex items-center justify-between border-b border-zinc-800 px-4">
              <button onClick={() => setActiveTab('horarios')} className={`flex-1 py-4 text-[10px] font-black text-center border-b-2 ${activeTab === 'horarios' ? 'border-emerald-500 text-emerald-300' : 'border-transparent text-zinc-500'}`}>Horários</button>
              <button onClick={() => setActiveTab('pausas')} className={`flex-1 py-4 text-[10px] font-black text-center border-b-2 ${activeTab === 'pausas' ? 'border-amber-500 text-amber-400' : 'border-transparent text-zinc-500'}`}>Pausas</button>
              <button onClick={() => setActiveTab('feriados')} className={`flex-1 py-4 text-[10px] font-black text-center border-b-2 ${activeTab === 'feriados' ? 'border-emerald-500 text-emerald-400' : 'border-transparent text-zinc-500'}`}>Feriados</button>
            </div>

            <div className="flex flex-col gap-4 p-4">
              {activeTab === 'horarios' && (
                <div className="flex flex-col gap-2">
                  {DAYS_OF_WEEK.map((dayName, index) => {
                    const dayData = schedule[index] || { active: false, shifts: [] };
                    return (
                      <button key={index} onClick={() => openDayEditor(index)} className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/45 p-4 text-left active:scale-[0.99]">
                        <div>
                          <p className="text-sm font-black text-zinc-200">{dayName}</p>
                          <p className="mt-1 text-[10px] font-medium text-zinc-600">
                            {dayData.active && dayData.shifts.length > 0 ? dayData.shifts.map((shift) => `${shift.start} às ${shift.end}`).join(' · ') : 'Fechada'}
                          </p>
                        </div>
                        <ChevronRight size={16} className="text-zinc-700" />
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'pausas' && (
                <div className="flex flex-col gap-3">
                  {pauses.length === 0 ? (
                    <PremiumEmptyState compact title="Nenhuma pausa programada"/>
                  ) : (
                    pauses.map((pause) => (
                      <div key={pause.id} className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/45 p-4">
                        <div>
                          <p className="text-xs font-black text-zinc-300">{pause.reason || 'Pausa programada'}</p>
                          <p className="mt-1 text-[10px] text-zinc-600">{pause.start_date.split('T')[0]} até {pause.end_date.split('T')[0]}</p>
                        </div>
                        <button onClick={() => setPauses(pauses.filter((item) => item.id !== pause.id))} className="rounded-full p-2 text-red-500 active:bg-red-500/10"><Trash2 size={16} /></button>
                      </div>
                    ))
                  )}
                  <button onClick={() => setIsPauseModalOpen(true)} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-zinc-800 text-xs font-black text-zinc-200 active:scale-95"><Plus size={15} /> Criar pausa</button>
                </div>
              )}

              {activeTab === 'feriados' && (
                <div className="flex flex-col gap-2">
                  <div className="rounded-2xl border border-sky-500/15 bg-sky-500/[.06] p-3 text-[10px] leading-relaxed text-sky-400">
                    Feriados podem alterar a operação. Os próximos feriados nacionais aparecem abaixo.
                  </div>
                  <div className="space-y-2 rounded-xl border border-zinc-800 p-3"><PremiumDateField label="Data excepcional" value={exceptionDate} onChange={setExceptionDate}/><button type="button" disabled={!exceptionDate} onClick={()=>openHolidayEditor(exceptionDate)} className="min-h-11 w-full rounded-xl bg-sky-500/10 text-xs font-bold text-sky-300 disabled:opacity-40">Configurar exceção</button></div>
                  {Object.values(holidaysOverrides).filter(item=>!apiHolidays.some(h=>h.date===item.date)).map(item=><button key={item.date} type="button" onClick={()=>openHolidayEditor(item.date)} className="flex min-h-12 items-center justify-between rounded-xl border border-zinc-800 px-3 text-xs text-zinc-200"><span>{item.date.split('-').reverse().join('/')} · {item.active?'Horário especial':'Fechada'}</span><ChevronRight size={16}/></button>)}
                  {apiHolidays.length === 0 ? (
                    <p className="py-6 text-center text-xs font-bold text-zinc-600">Nenhum feriado próximo encontrado.</p>
                  ) : (
                    apiHolidays.map((holiday, idx) => {
                      const override = holidaysOverrides[holiday.date];
                      return (
                        <button key={idx} onClick={()=>openHolidayEditor(holiday.date)} className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/45 p-4 text-left active:scale-[0.99]">
                          <div>
                            <p className="text-xs font-black text-zinc-300">{holiday.name}</p>
                            <p className="mt-1 text-[10px] text-zinc-600">{holiday.date.split('-').reverse().join('/')} · {override ? 'Horário especial' : 'Horário normal'}</p>
                          </div>
                          <ChevronRight size={16} className="text-zinc-700" />
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section id="dfl-loja-configuracoes" className="flex flex-col gap-3">
        <button
          onClick={() => setIsSettingsOpen((value) => !value)}
          className="flex items-center justify-between rounded-[20px] border border-zinc-800/70 bg-zinc-900/25 px-4 py-3.5 text-left active:scale-[0.99]"
        >
          <div>
            <p className="text-[10px] font-black text-zinc-600">Configurações</p>
            <p className="mt-1 flex items-center gap-2 text-sm font-black text-zinc-200"><SlidersHorizontal size={16} className="shrink-0 text-emerald-300"/>Logística, plataformas e preferências</p>
          </div>
          <ChevronDown size={18} className={`text-zinc-600 transition-transform ${isSettingsOpen ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/preferencias',true))} className="flex min-h-14 w-full items-center gap-2 rounded-2xl border border-emerald-500/20 bg-zinc-900/40 p-3 text-left"><SlidersHorizontal size={18} className="shrink-0 text-emerald-300"/><span className="min-w-0 flex-1"><strong className="block text-xs text-zinc-100">Preferências em vigor</strong><span className="mt-1 block break-words text-[11px] text-zinc-400">Rotas: {routeOrderingMode==='smart'?'Inteligentes':'Manuais'} · Avisos: {routeReminderActive?'Ativos':'Pausados'} · Fechamento: {autoCloseActive?'Automático':'Manual'}</span><span className="mt-1 block text-xs font-bold text-emerald-300">Editar em Preferências</span></span><ChevronRight size={16} className="shrink-0"/></button>
        {quickPreferenceBusy && <p role="status" className="px-4 pb-2 text-[11px] text-sky-300">Salvando preferência no sistema…</p>}

        {isSettingsOpen && (
          <div className="flex flex-col gap-4 rounded-[28px] border border-zinc-800 bg-zinc-900/45 p-4">
            <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/notificacoes',true))} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[.05] px-3 text-left text-xs font-bold text-emerald-300">Personalizar notificações, horários e categorias <ChevronRight size={16}/></button>
             <section aria-label="Lembrete de preparo do Site" className="rounded-[24px] border border-sky-500/20 bg-sky-500/[.045] p-3.5">
               <h3 className="text-sm font-black text-zinc-100">Agendados · lembrar preparação</h3>
               <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">Aviso VISUAL na Caixa antes do horário do pedido. Não antecipa despacho, não envia WhatsApp ou push e não altera a janela do Site.</p>
               <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Antecedência visual de preparo">
                 {([15,30,60] as const).map(minutes => <button type="button" key={minutes}
                   disabled={quickPreferenceBusy || storeSettingsBusy || storeToggleBusy || sitePrepLead === minutes}
                   aria-pressed={sitePrepLead === minutes}
                   onClick={() => void saveQuickPreference({sitePreparationLeadMinutes:minutes})}
                   className={`min-h-12 rounded-xl border px-2 text-xs font-black disabled:opacity-60 ${sitePrepLead===minutes?'border-sky-400/40 bg-sky-500/10 text-sky-200':'border-zinc-700 bg-zinc-950/50 text-zinc-400'}`}>{minutes} min</button>)}
               </div>
             </section>
            <section aria-label="Ordenação das entregas" className="rounded-[24px] border border-emerald-500/20 bg-emerald-500/[.045] p-3.5">
              <div className="flex items-center gap-2"><Bike size={17} className="text-emerald-400" /><h3 className="text-sm font-black text-zinc-100">Ordem das entregas</h3></div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">Escolha como novas entregas entram nas rotas. Ajustes manuais confirmados nunca serão reorganizados automaticamente.</p>
              <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Modo de ordenação das rotas">
                {(['manual', 'smart'] as const).map(mode => (
                  <button key={mode} type="button" aria-pressed={routeOrderingMode === mode}
                    disabled={quickPreferenceBusy || storeSettingsBusy || storeToggleBusy || routeOrderingMode === mode}
                    onClick={() => void saveQuickPreference({ routeOrderingMode: mode })}
                    className={`min-h-[72px] rounded-2xl border px-3 py-2.5 text-left transition-colors active:scale-[.99] disabled:opacity-75 ${routeOrderingMode === mode ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-200' : 'border-zinc-700 bg-zinc-950/50 text-zinc-300'}`}>
                    <span className="block text-xs font-black">{mode === 'manual' ? 'Manual' : 'Inteligente'}</span>
                    <span className="mt-1 block text-[10px] leading-snug opacity-75">{mode === 'manual' ? 'Chegada e movimentos definidos por você' : 'Sugestão automática na inserção de novos pedidos'}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">A mudança não altera o histórico nem reorganiza rotas prontas. Na opção inteligente, a distância é considerada somente quando houver origem e localizações suficientes. Se uma rota foi movida manualmente, sua sequência tem prioridade.</p>
            </section>
            <details className="group rounded-[20px] border border-zinc-800/80 bg-zinc-950/35">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-black text-zinc-100">Plataformas parceiras <ChevronDown size={17} className="text-zinc-400 transition-transform group-open:rotate-180" /></summary>
            <section className="rounded-2xl border border-amber-500/20 bg-zinc-950/50 p-3">
              <p className="text-xs font-black text-zinc-100">Entrega por plataforma</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Defina se a plataforma entrega o pedido ou se a DFL precisa de endereço e rota. A alteração vale para novos cadastros; históricos não mudam.</p>
              {(['ifood','food99','keeta'] as const).map(source => {
                const mode = configuredMarketplaceMode(storeSettings.marketplaceDeliveryModes, source);
                const accent = source === 'ifood' ? 'text-red-300' : source === 'food99' ? 'text-amber-300' : 'text-violet-300';
                return <div key={source} className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-xs font-black ${accent}`}>{source === 'ifood' ? 'iFood' : source === 'food99' ? '99Food' : 'Keeta'}</p>
                    <span className="text-[10px] font-semibold text-zinc-500">{mode === 'platform' ? 'Sem rota DFL' : 'Com rota DFL'}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label={`Modo padrão de entrega ${source}`}>
                    {(['dfl','platform'] as const).map(next => <button key={next} type="button"
                      disabled={storeSettingsBusy||quickPreferenceBusy||mode===next} aria-pressed={mode===next}
                      onClick={() => void saveQuickPreference({ marketplaceDeliveryModes: mergeMarketplacePreference(storeSettings.marketplaceDeliveryModes,source,next) })}
                      className={`min-h-12 rounded-xl border px-2 text-[11px] font-black transition-colors disabled:opacity-60 ${mode===next?'border-amber-400/45 bg-amber-400/10 text-amber-200':'border-zinc-700 bg-zinc-950/40 text-zinc-400'}`}>
                      {next === 'dfl' ? 'DFL entrega' : 'Parceira entrega'}
                    </button>)}
                  </div>
                </div>;
              })}
              <p className="px-1 text-[10px] leading-relaxed text-zinc-500">O padrão é aplicado apenas ao cadastrar. Alterar aqui não reclassifica entregas, pagamentos ou acertos anteriores.</p>
            </section>
            </details>
            <details className="group rounded-[20px] border border-zinc-800/80 bg-zinc-950/35">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-black text-zinc-100">Origem e navegação <ChevronDown size={17} className="text-zinc-400 transition-transform group-open:rotate-180" /></summary>
              <div className="px-3.5 pb-3.5">
            <div className="flex flex-col gap-2">
              <AddressAutocomplete value={storeAddress} onChange={setStoreAddress} placeholder="Rua, Número, Bairro, Cidade - MG" label="Endereço Base (Origem)" />
              <p className="px-1 text-[11px] font-medium text-zinc-400">Origem das rotas. Informe rua e número ou salve um ponto exato no mapa.</p>
              {!(storePoint || storedOriginPoint(storeSettings)) && !hasSpecificStoreAddress(storeAddress) && (
                <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/[.05] p-3 text-[11px] leading-relaxed text-amber-200">
                  Cidade ou bairro isolado não define a origem da loja. Para organizar as rotas corretamente, salve a localização precisa ou informe o endereço completo.
                </p>
              )}
              <button type="button" onClick={captureStoreLocation} disabled={capturingStoreLocation} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[.07] px-3 text-xs font-black text-sky-400 disabled:opacity-50"><Crosshair size={15}/>{capturingStoreLocation ? 'Obtendo e salvando localização…' : 'Usar GPS e salvar origem da loja'}</button>
              <LocationPermissionGuide code={locationFailure} />
              <div className="grid grid-cols-[1fr_auto] gap-2"><input value={storeLocationReference} onChange={e=>setStoreLocationReference(e.target.value)} placeholder="Coordenadas ou link completo do Maps" className="h-11 min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-200 outline-none focus:border-sky-500"/><button type="button" onClick={applyStoreReference} className="rounded-xl border border-zinc-700 px-3 text-[10px] font-black text-zinc-300">Usar</button></div>
            </div>
              </div>
            </details>
            <details className="group rounded-[20px] border border-zinc-800/80 bg-zinc-950/35">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-black text-zinc-100">Alertas e automações <ChevronDown size={17} className="text-zinc-400 transition-transform group-open:rotate-180" /></summary>
              <div className="space-y-2 px-3 pb-3">
            <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-500"><AlertTriangle size={18} /></div>
                <div>
                  <p className="text-sm font-black text-zinc-200">Alerta de retorno</p>
                  <p className="text-[10px] text-zinc-600">Avisa quando o motoboy volta</p>
                </div>
              </div>
              <button type="button" onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); setRouteAlertsEnabled(!routeAlertsEnabled); }} className={`relative inline-flex h-8 w-14 items-center rounded-full ${routeAlertsEnabled ? 'bg-amber-500' : 'border border-zinc-700 bg-zinc-800'}`}><span className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform ${routeAlertsEnabled ? 'translate-x-7' : 'translate-x-1'}`} /></button>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500/10 text-sky-400"><BellRing size={18} /></div>
                <div>
                  <p className="text-sm font-black text-zinc-200">Automação da loja</p>
                  <p className="text-[10px] text-zinc-600">Abre e fecha pelos horários</p>
                </div>
              </div>
              <button type="button" onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); setAlertsEnabled(!alertsEnabled); }} className={`relative inline-flex h-8 w-14 items-center rounded-full ${alertsEnabled ? 'bg-sky-500' : 'border border-zinc-700 bg-zinc-800'}`}><span className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform ${alertsEnabled ? 'translate-x-7' : 'translate-x-1'}`} /></button>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4">
              <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-500/10 text-violet-400"><BellRing size={18}/></div><div><p className="text-sm font-black text-zinc-200">Rotas e lembretes</p><p className="text-[10px] text-zinc-500">Lembretes e fechamento são salvos individualmente. Desativar o automático exige finalizar rotas manualmente.</p></div></div>
              <div className="flex min-w-0 flex-col gap-2">
                <button type="button" role="switch" aria-label="Lembretes de rotas" aria-checked={routeReminderActive} aria-busy={quickPreferenceBusy} disabled={storeSettingsBusy||quickPreferenceBusy} onClick={()=>void saveQuickPreference({routeReminderEnabled:!routeReminderActive})} className={`min-h-10 rounded-xl border px-3 text-[10px] font-bold disabled:opacity-50 ${routeReminderActive?'border-violet-500/40 bg-violet-500/10 text-violet-300':'border-zinc-700 text-zinc-400'}`}>Lembretes {routeReminderActive?'ligados':'desligados'}</button>
                <button type="button" role="switch" aria-label="Fechamento automático das rotas" aria-checked={autoCloseActive} aria-busy={quickPreferenceBusy} disabled={storeSettingsBusy||quickPreferenceBusy} onClick={()=>void saveQuickPreference({autoCloseCompletedRoutes:!autoCloseActive})} className={`min-h-10 rounded-xl border px-3 text-[10px] font-bold disabled:opacity-50 ${autoCloseActive?'border-emerald-500/40 bg-emerald-500/10 text-emerald-300':'border-zinc-700 text-zinc-400'}`}>Fechamento auto {autoCloseActive?'ligado':'desligado'}</button>
              </div>
            </div>

              </div>
            </details>
            <button onClick={handleSaveAllSettings} disabled={storeSettingsBusy || storeToggleBusy} aria-busy={storeSettingsBusy} className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-4 text-xs font-black text-zinc-950 active:scale-95"><Check size={16} /> Salvar configurações</button>
          </div>
        )}
      </section>

      </div>
      {editingDay !== null && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-zinc-950 animate-in slide-in-from-bottom duration-300">
           <div className="flex items-center justify-between p-4 border-b border-zinc-800/80 bg-zinc-950 shrink-0"><button onClick={() => setEditingDay(null)} className="p-2 text-zinc-400 active:scale-90 bg-zinc-900 rounded-full"><ChevronLeft size={24}/></button><span className="font-bold text-zinc-50">Editar horários</span><div className="w-10"></div></div>
           <div className="flex-1 overflow-y-auto pb-32">
             <div className="p-6 flex items-center justify-between"><span className="text-2xl font-bold text-zinc-100">{editingHoliday?editingHoliday.split('-').reverse().join('/'):DAYS_OF_WEEK[editingDay]}</span><button type="button" onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); setTempDaySchedule(prev => ({ ...prev, active: !prev.active })); }} className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors duration-300 ${tempDaySchedule.active ? 'bg-indigo-500' : 'bg-zinc-800 border border-zinc-700'}`}><span className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform duration-300 ${tempDaySchedule.active ? 'translate-x-7' : 'translate-x-1'}`} /></button></div>
             {tempDaySchedule.active && (
               <div className="px-6 flex flex-col gap-4">
                 {tempDaySchedule.shifts.map((shift, sIdx) => (
                   <div key={sIdx} className="flex items-center gap-3">
                     <button onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); setTimePicker({ isOpen: true, shiftIndex: sIdx, field: 'start', hour: shift.start.split(':')[0], minute: shift.start.split(':')[1] }); }} className="flex-1 h-14 bg-zinc-900 border border-zinc-800 rounded-2xl px-5 flex items-center justify-between text-zinc-200 font-bold active:bg-zinc-800 transition-colors shadow-sm">{shift.start}<ChevronDown size={18} className="text-zinc-500" /></button>
                     <span className="text-zinc-600 font-black">-</span>
                     <button onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); setTimePicker({ isOpen: true, shiftIndex: sIdx, field: 'end', hour: shift.end.split(':')[0], minute: shift.end.split(':')[1] }); }} className="flex-1 h-14 bg-zinc-900 border border-zinc-800 rounded-2xl px-5 flex items-center justify-between text-zinc-200 font-bold active:bg-zinc-800 transition-colors shadow-sm">{shift.end}<ChevronDown size={18} className="text-zinc-500" /></button>
                     {tempDaySchedule.shifts.length > 1 && <button onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Medium); setTempDaySchedule(p => ({...p, shifts: p.shifts.filter((_, idx) => idx !== sIdx)})); }} className="p-4 text-zinc-500 hover:text-red-500 bg-zinc-900 border border-zinc-800 rounded-2xl transition-colors"><Trash2 size={20}/></button>}
                   </div>
                 ))}
                 <button onClick={() => { if (Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Light); setTempDaySchedule(p => ({...p, shifts: [...p.shifts, { start: '00:00', end: '00:00' }]})); }} className="self-end p-3 bg-zinc-900 border border-zinc-800 rounded-full text-zinc-400 active:scale-90 transition-all mt-2 shadow-sm"><Plus size={20}/></button>
               </div>
             )}
             {tempDaySchedule.active&&tempDaySchedule.shifts.some(s=>s.end<s.start)&&<p className="mx-6 mt-3 rounded-xl bg-sky-500/10 p-3 text-xs text-sky-200">Fechamento previsto no dia seguinte.</p>}
             {!editingHoliday&&<div className="mx-6 mt-6 space-y-2"><p className="text-xs font-bold text-zinc-400">Aplicar a outros dias</p><div className="flex flex-wrap gap-2">{DAYS_OF_WEEK.map((name,index)=><button key={name} type="button" aria-pressed={editingDays.includes(index)} disabled={index===editingDay} onClick={()=>setEditingDays(days=>days.includes(index)?days.filter(d=>d!==index):[...days,index])} className={'min-h-11 rounded-xl border px-3 text-xs '+(editingDays.includes(index)?'border-emerald-500/30 bg-emerald-500/10 text-emerald-200':'border-zinc-800 text-zinc-400')}>{name}</button>)}</div></div>}
             <div className="flex flex-col px-6 mt-10">
                <span className="text-xs font-bold text-zinc-500 mb-2">Ajustes Rápidos</span>
                <button onClick={() => applyQuickAdjustment('24h')} className="text-left py-5 border-b border-zinc-800/80 text-zinc-300 text-sm font-semibold active:bg-zinc-900/50 transition-colors">Aberto 24 horas | 00:00 às 23:59h</button>
                <button onClick={() => applyQuickAdjustment('almoco')} className="text-left py-5 border-b border-zinc-800/80 text-zinc-300 text-sm font-semibold active:bg-zinc-900/50 transition-colors">Almoço | 11:00 às 15:00h</button>
                <button onClick={() => applyQuickAdjustment('janta')} className="text-left py-5 border-b border-zinc-800/80 text-zinc-300 text-sm font-semibold active:bg-zinc-900/50 transition-colors">Janta | 18:00 às 23:00h</button>
             </div>
           </div>
           <div className="dfl-fixed-footer fixed bottom-0 left-1/2 w-full max-w-md -translate-x-1/2 border-t border-zinc-800 bg-zinc-950 p-4 shrink-0"><button onClick={saveDayEditor} disabled={savingSchedule} className="w-full h-14 bg-emerald-500 disabled:opacity-60 text-zinc-950 font-black rounded-xl text-base active:scale-95 transition-all shadow-xl">{savingSchedule ? "Salvando horário…" : editingHoliday?"Salvar exceção":editingDays.length>1?"Salvar dias selecionados":"Salvar horário deste dia"}</button></div>
        </div>
      )}

      {timePicker && <StoreTimePicker field={timePicker.field} hour={timePicker.hour} minute={timePicker.minute} onClose={() => setTimePicker(null)} onConfirm={confirmTimePicker} />}
      {isPauseModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 px-4 animate-in fade-in">
           <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 p-6 rounded-3xl flex flex-col gap-5 shadow-2xl">
             <div className="flex items-center justify-between"><h3 className="font-bold text-zinc-50 text-lg">Criar Nova Pausa</h3><button onClick={() => setIsPauseModalOpen(false)} className="text-zinc-500 bg-zinc-800 p-2 rounded-full active:scale-90"><X size={18}/></button></div>
             <div className="flex flex-col gap-4">
                <input type="text" placeholder="Motivo (Ex: Férias, Reforma...)" onChange={e => setTempPause({...tempPause, reason: e.target.value})} className="h-14 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-zinc-200 outline-none focus:border-amber-500 transition-colors" />
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0"><PremiumDateField label="Data inicial" value={tempPause.start_date} onChange={value => setTempPause(current => ({...current,start_date:value}))} required /></div>
                  <div className="min-w-0"><PremiumDateField label="Data final" value={tempPause.end_date} onChange={value => setTempPause(current => ({...current,end_date:value}))} required /></div>
                </div>
             </div>
             <button type="button" disabled={!(tempPause.reason ?? "").trim() || !tempPause.start_date || !tempPause.end_date || tempPause.end_date < tempPause.start_date} onClick={() => { if(Capacitor.isNativePlatform()) touchFeedback(ImpactStyle.Medium); setPauses(prev => [...prev, { ...tempPause, id: Date.now().toString() }]); setIsPauseModalOpen(false); }} className="w-full h-14 mt-2 text-lg rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60">Salvar Pausa</button>
           </div>
        </div>
      )}

      <PerformanceModals
        isLogisticsOpen={isLogisticsModalOpen} closeLogistics={() => setIsLogisticsModalOpen(false)}
        isRevenueOpen={isRevenueModalOpen} closeRevenue={() => setIsRevenueModalOpen(false)}
        isPrivacyMode={isPrivacyMode}
        togglePrivacyMode={togglePrivacyMode}
        dashboardData={dashboardData}
      />
      {isCalendarOpen && <OperationalCalendar selected={dashboardData.selectedDateKey} markedDates={dashboardData.datesWithOperation} onClose={() => setIsCalendarOpen(false)} onSelect={(key) => { dashboardData.setSelectedDateKey(key); setIsCalendarOpen(false); }} />}
    </div>
  );
}
