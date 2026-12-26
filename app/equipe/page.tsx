// app/equipe/page.tsx
'use client';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { buildPeople } from '@/lib/people';
import { PeopleViews } from '@/components/team/PeopleViews';
import {RelatedPurchases} from '@/components/stock-supplies/RelatedPurchases';
import {CreateAction} from '@/components/layout/CreateAction';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bike,
  ChevronRight,
  Edit3,
  Save,
  Search,
  UserCheck,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAppStore } from '@/store/useAppStore';
import { matchesOperationSearch } from '@/lib/operation/searchR99';
import type { TeamMember, TeamMemberRole } from '@/types';
import { TeamMemberAvatar } from '@/components/team/TeamMemberAvatar';
import { ProfileAvatar, ProfileAvatarPicker } from '@/components/customers/ProfileAvatar';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { selectedShiftContext } from '@/lib/operation/shift-context';
import { saoPauloDateKey } from '@/lib/reports/time';
import { PremiumEmptyState } from '@/components/ui/premium';

const roles: Array<[TeamMemberRole, string]> = [
  ['administracao', 'Administração'],
  ['compras', 'Compras'],
  ['cozinha', 'Cozinha'],
  ['atendimento', 'Atendimento'],
  ['entrega', 'Apoio de entrega'],
  ['outro', 'Outro'],
];

const empty = {
  name: '',
  phone: '',
  observation: '',
  role: 'compras' as TeamMemberRole,
  avatar:'',
  motoboy_id:'',
};

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export default function TeamPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedMemberId=searchParams.get('id');
  const members = useAppStore((state) => state.teamMembers);
  const motoboys = useAppStore((state) => state.motoboys);
  const settings=useAppStore(s=>s.storeSettings),selectedDate=useAppStore(s=>s.selectedDate);
  const roster=selectedShiftContext(settings,saoPauloDateKey(selectedDate),saoPauloDateKey(new Date())).receipt?.roster;
  const add = useAppStore((state) => state.addTeamMember);
  const update = useAppStore((state) => state.updateTeamMember);
  const updateMotoboy = useAppStore((state) => state.updateMotoboy);

  const [editing, setEditing] = useState<TeamMember | null | undefined>(undefined);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  // R99: bloqueio síncrono por registro; impede dois toques antes do render.
  const activeWritesRef = useRef(new Set<string>());
  const [activeWrites, setActiveWrites] = useState<Set<string>>(() => new Set());
  const savingRef = useRef(false);
  const [query, setQuery] = useState('');
  const [showInactiveMotoboys, setShowInactiveMotoboys] = useState(false);
  const [viewReady,setViewReady]=useState(false);
  useEffect(()=>{try{const raw=window.sessionStorage.getItem('dfl:r79:equipe:consulta');if(raw){const saved=JSON.parse(raw) as {query?:unknown;inactive?:unknown};if(typeof saved.query==='string')setQuery(saved.query.slice(0,100));if(typeof saved.inactive==='boolean')setShowInactiveMotoboys(saved.inactive);}}catch{}setViewReady(true);},[]);
  useEffect(()=>{if(!viewReady)return;try{window.sessionStorage.setItem('dfl:r79:equipe:consulta',JSON.stringify({query,inactive:showInactiveMotoboys}));}catch{}},[viewReady,query,showInactiveMotoboys]);

  useEffect(() => {
    if (searchParams.get('add') === 'interno') {
      setForm(empty);
      setEditing(null);
    router.replace('/equipe', { scroll: false });
    }
  }, [searchParams, router]);

  const filteredMembers = useMemo(() => {
    const term = normalize(query.trim());
    return [...members]
      .filter((member) => !selectedMemberId||member.id===selectedMemberId)
      .filter((member) => selectedMemberId || !term || matchesOperationSearch([member.name, member.phone || '', roles.find(([role]) => role === member.role)?.[1] || member.role].join(' '), term))
      .sort(
        (a, b) =>
          Number(b.active) - Number(a.active) ||
          a.name.localeCompare(b.name, 'pt-BR'),
      );
  }, [members, query,selectedMemberId]);

  const filteredMotoboys = useMemo(() => {
    const term = normalize(query.trim());
    return [...motoboys]
      .filter((motoboy) => !term || matchesOperationSearch([motoboy.name, motoboy.type || ''].join(' '), term))
      .sort(
        (a, b) =>
          Number(b.active) - Number(a.active) ||
          a.name.localeCompare(b.name, 'pt-BR'),
      );
  }, [motoboys, query]);

  const inactiveMotoboyCount = useMemo(
    () => filteredMotoboys.reduce((count, motoboy) => count + (motoboy.active ? 0 : 1), 0),
    [filteredMotoboys],
  );
  const people = useMemo(() => buildPeople(members, motoboys), [members, motoboys]);
  const linkPerson = (member: TeamMember, motoboyId: string) =>
    withWriteLock('interno:' + member.id, async () => { await update(member.id, { motoboy_id: motoboyId }); toast.success(motoboyId ? 'Cadastros ligados à mesma pessoa.' : 'Vínculo desfeito. Os dois cadastros continuam.'); }, 'Não foi possível atualizar o vínculo.');

  const displayedMotoboys =
    filteredMotoboys.filter(
      (motoboy) =>
        motoboy.active ||
        showInactiveMotoboys ||
        Boolean(query.trim()),
    );

  const openNew = () => {
    setForm(empty);
    setEditing(null);
  };

  const openEdit = (member: TeamMember) => {
    setForm({
      name: member.name,
      phone: member.phone || '',
      observation: member.observation || '',
      role: member.role,
      avatar:member.avatar||'',
      motoboy_id:member.motoboy_id||'',
    });
    setEditing(member);
  };

  const save = async () => {
    if (savingRef.current) return;
    if (form.name.trim().length < 2) {
      toast.error('Informe o nome.');
      return;
    }

    savingRef.current = true;
    setBusy(true);
    try {
      if (editing) {
        await update(editing.id, {
          name: form.name.trim(),
          phone: form.phone.trim() || undefined,
          observation: form.observation.trim() || undefined,
          role: form.role,
          avatar:form.avatar,
          motoboy_id:form.motoboy_id,
        });
        toast.success('Integrante atualizado.');
      } else {
        const now = new Date().toISOString();
        await add({
          id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: form.name.trim(),
          phone: form.phone.trim() || undefined,
          observation: form.observation.trim() || undefined,
          role: form.role,
          avatar:form.avatar,
          motoboy_id:form.motoboy_id||undefined,
          active: true,
          created_at: now,
          updated_at: now,
        });
        toast.success('Integrante cadastrado.');
      }

      setEditing(undefined);
    } catch {
      toast.error('Não foi possível salvar.');
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  // R99: serializa ações por pessoa, evitando estados inversos por toques repetidos.
  const withWriteLock = async (key: string, action: () => Promise<unknown>, error: string) => {
    if (activeWritesRef.current.has(key)) return;
    activeWritesRef.current.add(key);
    setActiveWrites(new Set(activeWritesRef.current));
    try {
      await action();
    } catch {
      toast.error(error);
    } finally {
      activeWritesRef.current.delete(key);
      setActiveWrites(new Set(activeWritesRef.current));
    }
  };

  const toggleMember = async (member: TeamMember) =>
    withWriteLock('interno:' + member.id, () => update(member.id, { active: !member.active }), 'Não foi possível alterar o status.');

  const toggleMotoboy = async (id: string, active: boolean) =>
    withWriteLock('motoboy:' + id, () => updateMotoboy(id, { active: !active }), 'Não foi possível alterar a escala.');

  return (
    <div className="dfl-page gap-4">
      <PageHeader globalSearch={false}
        title="Equipe"
        action={<CreateAction label="Novo integrante" onClick={openNew} tone="violet" kind="team"/>}
        subtitle={selectedMemberId?'Integrante vinculado à operação':'Pessoas da loja e entregadores'}
        to="/loja"
      />

      {!selectedMemberId&&<PeopleViews current="todas"/>}
      <div className="rounded-2xl border border-violet-500/15 bg-violet-500/[.035] px-3 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold text-zinc-200">Acessos e permissões</p><button type="button" onClick={()=>router.push('/mais/acessos')} className="min-h-9 rounded-xl border border-violet-500/25 bg-violet-500/10 px-3 text-[11px] font-black text-violet-200">Gerenciar acessos</button></div><p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Cadastro de pessoas não concede acesso ao app. Os convites de acesso ainda estão em preparação.</p></div>
      {(()=>{const missing=selectedMemberId?[]:members.filter(m=>m.active&&!m.phone?.trim());return missing.length?<LigeiroNote domain="clientes" text={`${missing.length} ${missing.length===1?'integrante ativo está':'integrantes ativos estão'} sem telefone cadastrado.`} action={`Completar ${missing[0].name}`} onAction={()=>router.push(`/equipe?id=${encodeURIComponent(missing[0].id)}`)}/>:null;})()}
      {!selectedMemberId&&people.suggestions.slice(0,3).map(({member,motoboy})=><div key={member.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-zinc-900/70 p-3"><p className="min-w-0 flex-1 text-xs text-zinc-300"><b className="text-zinc-100">{member.name}</b> está na equipe e nos motoboys.</p><button type="button" disabled={activeWrites.has('interno:'+member.id)} onClick={()=>linkPerson(member,motoboy.id)} className="min-h-10 rounded-xl bg-sky-500/15 px-3 text-xs font-bold text-sky-300">É a mesma pessoa</button></div>)}
      <div className="grid grid-cols-3 gap-1.5">
        <Metric
          value={people.counts.internal}
          label="Internos ativos"
        />
        <Metric
          value={people.counts.couriers}
          label="Entregadores"
        />
        <Metric
          value={people.counts.people}
          label="Pessoas ativas"
        />
      </div>

      <p className="rounded-xl border border-zinc-800 p-3 text-[11px] text-zinc-400">{roster?`Equipe confirmada no expediente: ${roster.teamMemberIds.length} internos e ${roster.motoboyIds.length} ${roster.motoboyIds.length===1?'motoboy':'motoboys'}.`:'Presença do expediente não registrada.'} Cadastro ativo não equivale a presença.</p>
      <div className="relative">
        <Search
          size={16}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600"
        />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar pessoa"
          className="dfl-search pl-11 pr-16 focus:border-violet-500/50"
        />
        {query && <button type="button" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-2 text-[10px] font-bold text-violet-300" aria-label="Limpar busca de equipe">Limpar</button>}
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <p className="text-[10px] font-black text-violet-400">
              Lanchonete
            </p>
            <h2 className="mt-0.5 font-heading text-base font-black text-zinc-100">
              Equipe interna
            </h2>
          </div>

        </div>

        <div className="space-y-2">
          {filteredMembers.map((member) => (
            <article
              key={member.id}
              className={`rounded-[20px] border p-3.5 ${
                member.active
                  ? 'border-zinc-800 bg-zinc-900/45'
                  : 'border-zinc-900 bg-zinc-950/30 opacity-60'
              }`}
            >
              <div className="flex items-center gap-3">
                <TeamMemberAvatar member={member}/>

                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-black leading-tight text-zinc-100">
                    {member.name}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-500">
                    {roles.find(([role]) => role === member.role)?.[1] || member.role}
                    {member.phone ? ` · ${member.phone}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleMember(member)}
                  disabled={activeWrites.has('interno:' + member.id)}
                  aria-label={`Alterar status de ${member.name}`}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black ${
                    member.active
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {member.active ? 'Ativo' : 'Inativo'}
                </button>

                <button
                  type="button"
                  onClick={() => openEdit(member)}
                  aria-label={`Editar ${member.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800 text-zinc-400"
                >
                  <Edit3 size={14} />
                </button>
              </div>
              {(()=>{const courier=people.motoboyByMember.get(member.id);return courier?<div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[.06] pt-3"><span className="text-[11px] font-bold text-sky-300">Também é motoboy</span><button type="button" onClick={() => toggleMotoboy(courier.id, courier.active)} disabled={activeWrites.has('motoboy:' + courier.id)} aria-label={`Alterar escala de ${courier.name}`} className={`min-h-9 rounded-lg px-2.5 text-[11px] font-black ${courier.active?'bg-amber-500/10 text-amber-400':'bg-zinc-800 text-zinc-500'}`}>{courier.active?'Escalado':'Fora'}</button><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${courier.id}`,true))} className="ml-auto flex min-h-9 items-center gap-1 text-[11px] font-bold text-zinc-200">Acerto e histórico<ChevronRight size={14} aria-hidden="true"/></button></div>:null;})()}
              {selectedMemberId===member.id&&<div className="mt-3"><RelatedPurchases kind="buyer" entityId={member.id}/></div>}
            </article>
          ))}

          {filteredMembers.length === 0 && (
            <Empty text="Nenhum integrante interno neste filtro." />
          )}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <p className="text-[10px] font-black text-sky-400">
              Entregas
            </p>
            <h2 className="mt-0.5 font-heading text-base font-black text-zinc-100">
              Entregadores / motoboys
            </h2>
          </div>

        </div>

        <div className="space-y-2">
          {displayedMotoboys.filter(motoboy=>!filteredMembers.some(member=>people.motoboyByMember.get(member.id)?.id===motoboy.id)).map((motoboy) => (
            <article
              key={motoboy.id}
              className={`rounded-[20px] border p-3.5 ${
                motoboy.active
                  ? 'border-sky-500/15 bg-sky-500/[.025]'
                  : 'border-zinc-800 bg-zinc-900/35 opacity-65'
              }`}
            >
              <div className="flex items-start gap-3">
                <ProfileAvatar value={motoboy.avatar} fallbackIcon="bike" fallbackTone="sky" inactive={!motoboy.active}/>

                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${motoboy.id}`,true))}
                    className="block w-full text-left"
                  >
                    <p className="break-words text-sm font-black leading-tight text-zinc-100">
                      {motoboy.name}
                    </p>
                    <p className="mt-0.5 text-[10px] text-zinc-500">
                      Cadastro, regra de pagamento, histórico e acerto
                    </p>
                  </button>

                  {/* Vínculo e escala abaixo do nome: o nome usa a largura do cartão. */}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-black uppercase text-zinc-400">
                      {motoboy.type || 'fixo'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleMotoboy(motoboy.id, motoboy.active)}
                      disabled={activeWrites.has('motoboy:' + motoboy.id)}
                      aria-label={`Alterar escala de ${motoboy.name}`}
                      className={`min-h-9 rounded-lg px-2.5 py-1.5 text-[11px] font-black ${
                        motoboy.active
                          ? 'bg-amber-500/10 text-amber-400'
                          : 'bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {motoboy.active ? 'Escalado' : 'Fora'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${motoboy.id}`,true))}
                  aria-label={`Abrir cadastro de ${motoboy.name}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-500"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </article>
          ))}

          {displayedMotoboys.filter(motoboy=>!filteredMembers.some(member=>people.motoboyByMember.get(member.id)?.id===motoboy.id)).length === 0 && (
            <Empty text={displayedMotoboys.length?'Os entregadores deste filtro aparecem junto da equipe interna.':'Nenhum entregador neste filtro.'} />
          )}
        </div>

        {!query.trim() && inactiveMotoboyCount > 0 && (
          <button
            type="button"
            onClick={() =>
              setShowInactiveMotoboys(
                (value) => !value,
              )
            }
            className="flex h-10 w-full items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/30 text-[10px] font-black text-zinc-500"
          >
            {showInactiveMotoboys
              ? 'Ocultar fora da escala'
              : `Ver ${inactiveMotoboyCount} fora da escala`}
          </button>
        )}

        <button
          type="button"
          onClick={() => router.push('/motoboys')}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 text-xs font-black text-zinc-400"
        >
          <UsersRound size={15} />
          Abrir gestão completa de entregadores
        </button>
      </section>

      {editing !== undefined && (
        <div
          className="fixed inset-0 z-[100] flex items-end bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:justify-center"
          onClick={() => !busy && setEditing(undefined)}
        >
          <section
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[30px] border border-zinc-800 bg-zinc-950 p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-violet-400">
                  Equipe interna
                </p>
                <h2 className="mt-1 text-lg font-black text-zinc-100">
                  {editing ? 'Editar integrante' : 'Novo integrante'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !busy && setEditing(undefined)}
                disabled={busy}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-zinc-500"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              {!editing&&<button type="button" disabled={busy} onClick={()=>router.push(withCurrentOperationalReturnTo('/motoboys/novo',true))} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[.07] px-4 text-left text-xs font-bold text-sky-200"><span>É motoboy? Cadastrar com diária e acerto</span><ChevronRight size={16} aria-hidden="true"/></button>}
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="Nome"
                className="h-12 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-sm outline-none focus:border-violet-500"
              />

              <input
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                placeholder="Telefone"
                className="h-12 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-sm outline-none focus:border-violet-500"
              />

              <PremiumChoicePicker label="Função da equipe" value={form.role}
                onChange={value => setForm(previous => ({...previous, role:value as TeamMemberRole}))}
                options={roles.map(([value,label])=>({value,label}))} />
              {motoboys.length>0&&<PremiumChoicePicker label="Também é motoboy" value={form.motoboy_id}
                onChange={motoboy_id => setForm(previous => ({...previous, motoboy_id}))}
                options={[{value:'',label:'Não é motoboy'},...motoboys.filter(item=>!people.memberByMotoboy.has(item.id)||people.memberByMotoboy.get(item.id)?.id===editing?.id).map(item=>({value:item.id,label:item.name}))]} />}

              <ProfileAvatarPicker value={form.avatar} fallbackTone="violet" onChange={avatar=>setForm(v=>({...v,avatar}))}/>
              <textarea
                rows={3}
                value={form.observation}
                onChange={(event) =>
                  setForm({ ...form, observation: event.target.value })
                }
                placeholder="Observações"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-sm outline-none focus:border-violet-500"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={save}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-black text-zinc-950 disabled:opacity-50"
            >
              <Save size={16} />
              {busy ? 'Salvando...' : 'Salvar integrante'}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

function Metric({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-2.5">
      <p className="text-xl font-black text-zinc-100">{value}</p>
      <p className="mt-0.5 text-[11px] font-bold leading-tight text-zinc-500">
        {label}
      </p>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <PremiumEmptyState compact icon={<UserRound size={21}/>} title={text}/>
  );
}
