'use client';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { Suspense,useMemo, useRef, useState } from 'react';
import { useRouter,useSearchParams } from 'next/navigation';
import { Edit3, Plus, Save, Search, X, ChevronDown, Archive, ArchiveRestore } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { RelatedPurchases } from '@/components/stock-supplies/RelatedPurchases';
import { useAppStore } from '@/store/useAppStore';
import { groupSuppliers } from '@/lib/supplier-groups';
import { STOCK_SUPPLIER_TYPE_LABELS } from '@/lib/stock-suppliers';
import { StockSupplierIcon,supplierAvatarDefaults } from '@/components/stock-supplies/StockSupplierIcon';
import { ProfileAvatarPicker } from '@/components/customers/ProfileAvatar';
import { AddressAutocomplete } from '@/components/deliveries/AddressAutocomplete';
import { NavigationLinkAssistance } from '@/components/deliveries/NavigationLinkAssistance';
import { sameAddressPinAnchor } from '@/lib/operational-address';
import { locationEvidence } from '@/lib/location-evidence';
import { claimSubmission, releaseSubmission } from '@/lib/operation/submissionGate';
import type { StockSupplier, StockSupplierType } from '@/types';

const formatSupplierPhone=(value:string)=>{let n=value.replace(/\D/g,'');if(n.length>11&&n.startsWith('55'))n=n.slice(2);n=n.slice(0,11);if(n.length<=2)return n;const rest=n.slice(2),cut=rest.length>8?5:4;return '('+n.slice(0,2)+') '+rest.slice(0,cut)+(rest.length>cut?'-'+rest.slice(cut):'');};
const blank = { name: '', type: 'supermercado' as StockSupplierType, phone: '', address: '', mapsLink: '', avatar:'', observation: '' };

function SuppliersContent() {
  const router=useRouter();
  const params=useSearchParams();
  const supplierId=params.get('id');
  const suppliers = useAppStore((state) => state.stockSuppliers);
  const add = useAppStore((state) => state.addStockSupplier);
  const update = useAppStore((state) => state.updateStockSupplier);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<StockSupplier | null | undefined>();
  const [form, setForm] = useState(blank);
  const [categoryOpen,setCategoryOpen]=useState(false);
  const [busy, setBusy] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const saveLock = useRef({ current: false });
  const archiveLocks = useRef(new Set<string>());
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
  const filtered = useMemo(() => suppliers.filter((supplier) =>
    supplierId?supplier.id===supplierId:`${supplier.name} ${STOCK_SUPPLIER_TYPE_LABELS[supplier.type] || ''}`.toLocaleLowerCase('pt-BR').includes(normalizedQuery),
  ), [normalizedQuery, suppliers,supplierId]);
  const supplies = useAppStore((state) => state.stockSupplies);
  const activeCount = useMemo(() => groupSuppliers(suppliers.filter(supplier => supplier.active), supplies).length, [suppliers, supplies]);
  const groups = useMemo(() => groupSuppliers(filtered, supplies), [filtered, supplies]);
  const openNew = () => { if (busy || (saveLock.current.current && editing !== undefined)) return; releaseSubmission(saveLock.current); setCategoryOpen(false); setForm({ ...blank }); setEditing(null); };
  const openEdit = (supplier: StockSupplier) => {
    if (busy || (saveLock.current.current && editing !== undefined)) return;
    releaseSubmission(saveLock.current);
    setCategoryOpen(false);
    setForm({ name: supplier.name, type: supplier.type, phone: formatSupplierPhone(supplier.phone || ''), address: supplier.address || '', mapsLink:supplier.maps_link||'', avatar:supplier.avatar||'', observation: supplier.observation || '' });
    setEditing(supplier);
  };
  const closeEditor = () => { if (!saveLock.current.current) {setCategoryOpen(false);setEditing(undefined);} };

  const save = async () => {
    if (!form.name.trim() || form.name.trim().length < 2) return toast.error('Informe o nome do fornecedor.');
    if(form.mapsLink.trim()&&!['link','coordinate'].includes(locationEvidence(form.address,form.mapsLink).kind))return toast.error('Informe um link válido do Maps ou Waze.');
    const norm=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    const duplicate=suppliers.find(x=>x.id!==editing?.id&&norm(x.name)===norm(form.name)&&(!x.address||!form.address||norm(x.address)===norm(form.address)));
    if(duplicate&&!editing)return toast.warning('Já existe um fornecedor com esse nome. Confira o cadastro antes de criar outro.');
    if (!claimSubmission(saveLock.current)) return;
    setBusy(true);
    let saved = false;
    try {
      const data = {
        name: form.name.trim(), type: form.type,
        phone: form.phone.trim() || undefined,
        address: form.address.trim(),
        maps_link: form.mapsLink.trim(),
        avatar: form.avatar,
        observation: form.observation.trim() || undefined,
      };
      if (editing) await update(editing.id, data);
      else {
        const now = new Date().toISOString();
        await add({ id: `supplier-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ...data, active: true, created_at: now, updated_at: now });
      }
      toast.success(editing ? 'Fornecedor atualizado.' : 'Fornecedor cadastrado.');
      saved = true;
      setEditing(undefined);
    } catch {
      toast.error('Não foi possível salvar o fornecedor.');
    } finally {
      // Após sucesso, manter a trava até o modal sair da tela.
      if (!saved) releaseSubmission(saveLock.current);
      setBusy(false);
    }
  };

  const toggleArchived = async (supplier: StockSupplier) => {
    if (archiveLocks.current.has(supplier.id)) return;
    archiveLocks.current.add(supplier.id);
    setArchivingId(supplier.id);
    try {
      await update(supplier.id, { active: !supplier.active });
      toast.success(supplier.active ? 'Fornecedor arquivado.' : 'Fornecedor reativado.');
    } catch {
      toast.error('Não foi possível alterar o fornecedor.');
    } finally {
      archiveLocks.current.delete(supplier.id);
      setArchivingId((current) => current === supplier.id ? null : current);
    }
  };

  return <div className="dfl-page gap-3">
    <PageHeader title="Fornecedores" subtitle={`${activeCount} locais ativos`} to="/estoque" />
    <button onClick={openNew} disabled={busy} className="mb-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60">
      <Plus size={18} />Cadastrar fornecedor
    </button>
    {supplierId?<div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/20 p-2 text-xs text-sky-300">Fornecedor vinculado à compra <button type="button" onClick={()=>{const next=new URLSearchParams(params.toString());next.delete('id');router.replace('/estoque/fornecedores?'+next.toString(),{scroll:false});}} className="min-h-10 font-bold underline">Ver todos</button></div>:<div className="relative mb-4">
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" size={18} />
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar fornecedor" aria-label="Buscar fornecedor" className="min-h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900 pl-12 pr-4 text-zinc-100 outline-none focus:border-amber-500" />
    </div>}
    {groups.some(group => group.others.length) && <div className="mb-2"><LigeiroNote domain="estoque" text={`${groups.filter(group => group.others.length).length === 1 ? '1 fornecedor tem' : groups.filter(group => group.others.length).length + ' fornecedores têm'} cadastro repetido. Nada foi fundido: confira em cada um antes de arquivar.`} /></div>}
    <div className="space-y-2">
      {groups.length === 0 && <p className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 text-sm text-zinc-400">Nenhum fornecedor encontrado.</p>}
      {groups.map(({ primary: supplier, others }) => {
        const archiving = archivingId === supplier.id;
        return <article key={supplier.id} className={`rounded-2xl border p-3 ${supplier.active ? 'border-zinc-800 bg-zinc-900/60' : 'border-zinc-900 bg-zinc-950/60 opacity-70'}`}>
          <div className="flex items-center gap-3">
            <StockSupplierIcon supplier={supplier}/>
            <div className="min-w-0 flex-1">
              <p className="truncate font-heading text-sm font-black text-zinc-100">{supplier.name}</p>
              <p className="mt-1 text-[11px] text-zinc-500">{STOCK_SUPPLIER_TYPE_LABELS[supplier.type]}</p>
            </div>
            <button onClick={() => openEdit(supplier)} disabled={busy || archiving} aria-label={`Editar ${supplier.name}`} className="grid h-10 w-10 place-items-center rounded-xl bg-zinc-800 text-zinc-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-50"><Edit3 size={16} /></button>
          </div>
          {(supplier.address || supplier.phone) && <p className="mt-2 break-words text-xs text-zinc-500">{[supplier.phone, supplier.address].filter(Boolean).join(' · ')}</p>}
          {(supplier.address||supplier.maps_link)&&<details className="mt-3 rounded-xl border border-zinc-800 p-2"><summary className="cursor-pointer text-xs text-sky-300">Localização e navegação</summary><div className="mt-2"><NavigationLinkAssistance address={supplier.address||''} mapsLink={supplier.maps_link}/></div></details>}
          <div className="mt-3"><RelatedPurchases kind="supplier" entityId={supplier.id}/></div>
          {others.length>0&&<details className="mt-3 rounded-xl bg-amber-500/[.07] p-2"><summary className="cursor-pointer text-xs font-bold text-amber-200">{others.length===1?'1 cadastro repetido':`${others.length} cadastros repetidos`} · cada um com seu histórico</summary>
            <ul className="mt-2 space-y-3">{others.map(other=><li key={other.id} className="rounded-xl border border-zinc-800 p-2"><div className="flex items-center gap-2"><p className="min-w-0 flex-1 break-words text-xs text-zinc-300">{other.name}{other.address?` · ${other.address}`:''}{other.active?'':' · arquivado'}</p><button type="button" onClick={()=>openEdit(other)} disabled={busy} aria-label={`Editar cadastro repetido de ${other.name}`} className="grid h-10 w-10 place-items-center rounded-xl bg-zinc-800 text-zinc-300"><Edit3 size={15}/></button><button type="button" onClick={()=>void toggleArchived(other)} disabled={archivingId===other.id} className="min-h-10 rounded-xl bg-zinc-800 px-3 text-xs font-bold text-zinc-300">{other.active?'Arquivar':'Reativar'}</button></div><div className="mt-2"><RelatedPurchases kind="supplier" entityId={other.id}/></div></li>)}</ul>
          </details>}
          <button onClick={() => void toggleArchived(supplier)} disabled={archiving} className={`mt-3 inline-flex min-h-9 items-center gap-2 rounded-xl px-3 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-50 ${supplier.active ? 'bg-zinc-800 text-zinc-300' : 'bg-emerald-500/10 text-emerald-400'}`}>{supplier.active?<Archive size={15}/>:<ArchiveRestore size={15}/>} {archiving ? 'Salvando...' : supplier.active ? 'Arquivar' : 'Reativar'}</button>
        </article>;
      })}
    </div>
    {editing !== undefined && <div onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }} className="fixed inset-0 z-[90] flex items-end bg-black/80 p-3 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label={editing ? 'Editar fornecedor' : 'Novo fornecedor'} className="mx-auto max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[24px] border border-zinc-800 bg-zinc-950 p-5">
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="font-heading text-lg font-black text-zinc-100">{editing ? 'Editar fornecedor' : 'Novo fornecedor'}</h2><p className="mt-1 text-xs text-zinc-500">Cadastro sincronizado na nuvem.</p></div>
          <button onClick={closeEditor} disabled={busy} aria-label="Fechar formulário" className="grid h-10 w-10 place-items-center rounded-full bg-zinc-900 text-zinc-400 disabled:opacity-50"><X size={18} /></button>
        </div>
        <input autoFocus value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} placeholder="Nome do fornecedor" aria-label="Nome do fornecedor" className="mt-5 min-h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 text-zinc-100 outline-none focus:border-amber-500" />
        <button type="button" onClick={()=>setCategoryOpen(v=>!v)} aria-expanded={categoryOpen} className="mt-3 flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm font-bold text-zinc-200"><StockSupplierIcon fallbackType={form.type} size={16}/><span className="flex-1 text-left">{STOCK_SUPPLIER_TYPE_LABELS[form.type]}</span><ChevronDown size={16}/></button>{categoryOpen&&<div className="mt-2 grid grid-cols-2 gap-2">{Object.entries(STOCK_SUPPLIER_TYPE_LABELS).map(([type, label]) => <button key={type} onClick={() => {setForm((value) => ({ ...value, type: type as StockSupplierType }));setCategoryOpen(false);}} aria-pressed={form.type === type} className={`min-h-11 rounded-xl border px-2 text-xs font-bold ${form.type === type ? 'border-amber-500/50 bg-amber-500/10 text-amber-400' : 'border-zinc-800 text-zinc-500'}`}>{label}</button>)}</div>}
        {(['phone', 'observation'] as const).map((key) => <input key={key} value={form[key]} inputMode={key==='phone'?'tel':'text'} onChange={(event) => setForm((value) => ({ ...value, [key]: key==='phone'?formatSupplierPhone(event.target.value):event.target.value }))} placeholder={key === 'phone' ? 'Telefone (opcional)' : 'Observação (opcional)'} aria-label={key === 'phone' ? 'Telefone' : 'Observação'} className="mt-3 min-h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 text-zinc-100 outline-none focus:border-amber-500" />)}
        <div className="mt-3"><ProfileAvatarPicker value={form.avatar} fallbackIcon={supplierAvatarDefaults(form.type,form.name).icon} fallbackTone={supplierAvatarDefaults(form.type,form.name).tone} onChange={avatar=>setForm(v=>({...v,avatar}))}/>{form.avatar&&<button type="button" onClick={()=>setForm(v=>({...v,avatar:''}))} className="mt-2 min-h-10 text-xs text-zinc-400">Restaurar ícone sugerido</button>}</div>
        <div className="mt-3 space-y-2"><AddressAutocomplete label="Endereço do fornecedor (opcional)" value={form.address} onChange={address=>setForm(v=>({...v,address,mapsLink:sameAddressPinAnchor(v.address,address)?v.mapsLink:''}))} onMapsLinkDetected={mapsLink=>setForm(v=>({...v,mapsLink}))}/><input aria-label="Link do Maps do fornecedor" placeholder="Link Maps / Waze (opcional)" value={form.mapsLink} onChange={e=>setForm(v=>({...v,mapsLink:e.target.value}))} className="min-h-12 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100"/><NavigationLinkAssistance address={form.address} mapsLink={form.mapsLink}/></div>
        <button onClick={() => void save()} disabled={busy} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"><Save size={18} />{busy ? 'Salvando...' : 'Salvar fornecedor'}</button>
      </div>
    </div>}
  </div>;
}

export default function SuppliersPage(){return <Suspense fallback={<p className="py-10 text-center text-zinc-400">Carregando fornecedores…</p>}><SuppliersContent/></Suspense>;}
