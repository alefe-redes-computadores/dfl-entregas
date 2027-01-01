'use client';
import { SUPPLY_STATUS_LABELS } from '@/lib/stock-supply';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { Suspense,useMemo, useRef, useState } from 'react';
import { useRouter,useSearchParams } from 'next/navigation';
import { Edit3, Plus, Save, Search, X, ChevronDown, ChevronRight, Archive, ArchiveRestore, Phone, MapPin, ShoppingCart, Package, TrendingUp, Truck } from 'lucide-react';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { RelatedPurchases } from '@/components/stock-supplies/RelatedPurchases';
import { useAppStore } from '@/store/useAppStore';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { groupSuppliers } from '@/lib/supplier-groups';
import { STOCK_SUPPLIER_TYPE_LABELS } from '@/lib/stock-suppliers';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { FilterSheet, FilterTrigger } from '@/components/ui/FilterSheet';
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
  const selected=supplierId?suppliers.find(item=>item.id===supplierId):undefined;
  const [addressOpen,setAddressOpen]=useState(false);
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
  const [typeFilter,setTypeFilter]=useState(''),[filterOpen,setFilterOpen]=useState(false);
  const groups = useMemo(() => groupSuppliers(filtered, supplies).filter(group => !typeFilter || group.primary.type === typeFilter), [filtered, supplies, typeFilter]);
  const openNew = () => { if (busy || (saveLock.current.current && editing !== undefined)) return; releaseSubmission(saveLock.current); setCategoryOpen(false); setForm({ ...blank }); setEditing(null); };
  const openEdit = (supplier: StockSupplier) => {
    if (busy || (saveLock.current.current && editing !== undefined)) return;
    releaseSubmission(saveLock.current);
    setCategoryOpen(false);
    setForm({ name: supplier.name, type: supplier.type, phone: formatSupplierPhone(supplier.phone || ''), address: supplier.address || '', mapsLink:supplier.maps_link||'', avatar:supplier.avatar||'', observation: supplier.observation || '' });
    setEditing(supplier);
  };
  const editorRef = useRef<HTMLDivElement>(null);
  const closeEditor = () => { if (!saveLock.current.current) {setCategoryOpen(false);setEditing(undefined);} };
  useOperationalDialog(editorRef, closeEditor, { enabled: editing !== undefined, priority: 90 });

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
    {supplierId&&selected
      ?<PageHeader title="Fornecedor" to="/estoque/fornecedores" action={<button type="button" onClick={()=>openEdit(selected)} disabled={busy||archivingId===selected.id} aria-label={`Editar ${selected.name}`} className="grid h-11 w-11 place-items-center rounded-xl text-zinc-200"><Edit3 size={19}/></button>}/>
      :<PageHeader title="Fornecedores" subtitle={`${activeCount} ${activeCount===1?'local ativo':'locais ativos'}`} to="/estoque" action={<button type="button" onClick={openNew} disabled={busy} aria-label="Cadastrar fornecedor" className="grid h-11 w-11 place-items-center rounded-full bg-amber-500 text-zinc-950 active:scale-95 disabled:opacity-50"><Plus size={20}/></button>}/>}
    {supplierId?null:<div className="mb-4 flex items-center gap-2"><div className="relative min-w-0 flex-1">
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" size={18} />
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar fornecedor" aria-label="Buscar fornecedor" className="min-h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900 pl-12 pr-4 text-zinc-100 outline-none focus:border-amber-500" />
    </div><FilterTrigger count={typeFilter?1:0} onClick={()=>setFilterOpen(true)}/></div>}
    {filterOpen&&<FilterSheet title="Filtrar fornecedores" onClose={()=>setFilterOpen(false)} preview={groups.length+' fornecedores'}><PremiumChoicePicker label="Tipo" value={typeFilter} onChange={setTypeFilter} options={[{value:'',label:'Todos'},...Object.entries(STOCK_SUPPLIER_TYPE_LABELS).map(([value,label])=>({value,label}))]}/></FilterSheet>}
    {!supplierId && groups.some(group => group.others.length) && <div className="mb-2"><LigeiroNote domain="estoque" text={`${groups.filter(group => group.others.length).length === 1 ? '1 fornecedor tem' : groups.filter(group => group.others.length).length + ' fornecedores têm'} cadastro repetido. Nada foi fundido: confira em cada um antes de arquivar.`} /></div>}
    <div className="space-y-2">
      {groups.length === 0 && <p className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 text-sm text-zinc-400">Nenhum fornecedor encontrado.</p>}
      {!supplierId&&groups.map(({ primary: supplier, others }) => { const ids=new Set([supplier.id,...others.map(item=>item.id)]),own=supplies.filter(supply=>supply.supplier_id&&ids.has(supply.supplier_id)),itemCount=new Set(own.flatMap(supply=>supply.items.map(item=>item.name))).size; return <button key={supplier.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/fornecedores?id='+encodeURIComponent(supplier.id),true))} className={`flex min-h-[72px] w-full items-center gap-3 rounded-2xl bg-zinc-900/70 p-3 text-left active:scale-[.99] ${supplier.active?'':'opacity-60'}`}><StockSupplierIcon supplier={supplier}/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-black text-zinc-100">{supplier.name}</span><span className="mt-0.5 block text-[11px] text-zinc-400">{STOCK_SUPPLIER_TYPE_LABELS[supplier.type] || STOCK_SUPPLIER_TYPE_LABELS.outro}{supplier.active?'':' · arquivado'}{others.length?` · ${others.length===1?'1 cadastro repetido':others.length+' cadastros repetidos'}`:''}</span><span className="block truncate text-[11px] text-zinc-500">{own.length?`${own.length} ${own.length===1?'compra':'compras'} · ${itemCount} ${itemCount===1?'produto':'produtos'}`:'Sem compras vinculadas'}</span></span><ChevronRight size={17} className="shrink-0 text-zinc-500" aria-hidden="true"/></button>;})}
      {supplierId&&selected&&(()=>{const supplier=selected,archiving=archivingId===supplier.id,others=groupSuppliers(suppliers,supplies).find(group=>[group.primary,...group.others].some(item=>item.id===supplier.id));const repeated=others?[others.primary,...others.others].filter(item=>item.id!==supplier.id):[];const pickups=supplies.filter(supply=>supply.supplier_id===supplier.id&&supply.freight_kind==='motoboy').sort((a,b)=>String(b.occurred_at||b.created_at).localeCompare(String(a.occurred_at||a.created_at)));const products=[...new Set(supplies.filter(supply=>supply.supplier_id===supplier.id).flatMap(supply=>supply.items.map(item=>item.name)))].sort((a,b)=>a.localeCompare(b,'pt-BR'));const tile='flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-zinc-900/70 text-xs font-bold text-zinc-100 active:scale-[.98] disabled:opacity-40';return <article className="space-y-3">
        <div className="flex items-center gap-3"><StockSupplierIcon supplier={supplier}/><div className="min-w-0"><h2 className="break-words font-heading text-xl font-black text-zinc-100">{supplier.name}</h2><p className="text-xs text-zinc-400">{STOCK_SUPPLIER_TYPE_LABELS[supplier.type] || STOCK_SUPPLIER_TYPE_LABELS.outro}{supplier.active?'':' · arquivado'}</p></div></div>
        <div className="grid grid-cols-3 gap-2">{supplier.phone?<a href={'tel:'+supplier.phone.replace(/\D/g,'')} className={tile}><Phone size={19} className="text-emerald-300" aria-hidden="true"/>Contato</a>:<button type="button" onClick={()=>openEdit(supplier)} className={tile}><Phone size={19} className="text-zinc-500" aria-hidden="true"/>Adicionar contato</button>}<button type="button" onClick={()=>supplier.address||supplier.maps_link?setAddressOpen(value=>!value):openEdit(supplier)} aria-expanded={addressOpen} className={tile}><MapPin size={19} className={supplier.address||supplier.maps_link?'text-emerald-300':'text-zinc-500'} aria-hidden="true"/>{supplier.address||supplier.maps_link?'Endereço':'Adicionar endereço'}</button><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/compras',true))} className={tile}><ShoppingCart size={19} className="text-amber-300" aria-hidden="true"/>Comprar</button></div>
        {addressOpen&&(supplier.address||supplier.maps_link)&&<div className="rounded-2xl bg-zinc-900/70 p-3">{supplier.address&&<p className="mb-2 break-words text-xs text-zinc-300">{supplier.address}</p>}<NavigationLinkAssistance address={supplier.address||''} mapsLink={supplier.maps_link}/></div>}
        {(supplier.phone||supplier.observation)&&<p className="break-words px-1 text-xs text-zinc-400">{[supplier.phone,supplier.observation].filter(Boolean).join(' · ')}</p>}
        <RelatedPurchases kind="supplier" entityId={supplier.id}/>
        <div className="divide-y divide-white/[.07] border-y border-white/[.07]"><details className="px-1"><summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 text-sm font-bold text-zinc-100"><Package size={18} className="shrink-0 text-zinc-400" aria-hidden="true"/><span className="flex-1">Produtos fornecidos · {products.length}</span><ChevronDown size={16} className="shrink-0 text-zinc-500" aria-hidden="true"/></summary>{products.length?<ul className="space-y-1.5 pb-3 text-xs text-zinc-300">{products.map(name=><li key={name} className="break-words">{name}</li>)}</ul>:<p className="pb-3 text-xs text-zinc-400">Aparecem aqui os itens das compras registradas com este fornecedor.</p>}</details>
        <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/precos',true))} className="flex min-h-14 w-full items-center gap-3 px-1 text-left text-sm font-bold text-zinc-100"><TrendingUp size={18} className="shrink-0 text-zinc-400" aria-hidden="true"/><span className="flex-1">Histórico de preços</span><ChevronRight size={16} className="text-zinc-500" aria-hidden="true"/></button>
        <details className="px-1"><summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 text-sm font-bold text-zinc-100"><Truck size={18} className="shrink-0 text-zinc-400" aria-hidden="true"/><span className="flex-1">Coletas vinculadas · {pickups.length}</span><ChevronDown size={16} className="shrink-0 text-zinc-500" aria-hidden="true"/></summary>{pickups.length?<ul className="space-y-1 pb-3">{pickups.slice(0,8).map(pickup=><li key={pickup.id}><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/detalhes?collection=1&id='+encodeURIComponent(pickup.id),true))} className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs text-zinc-300"><span>{new Date(pickup.occurred_at||pickup.created_at).toLocaleDateString('pt-BR')} · {SUPPLY_STATUS_LABELS[pickup.status]}</span><ChevronRight size={14} className="shrink-0 text-zinc-500" aria-hidden="true"/></button></li>)}</ul>:<p className="pb-3 text-xs text-zinc-500">Nenhuma coleta por motoboy com este fornecedor.</p>}</details></div>
        {repeated.length>0&&<details className="rounded-2xl bg-amber-500/[.07] p-3"><summary className="cursor-pointer text-xs font-bold text-amber-200">{repeated.length===1?'1 cadastro repetido':`${repeated.length} cadastros repetidos`} · cada um com seu histórico</summary>
          <ul className="mt-2 space-y-3">{repeated.map(other=><li key={other.id} className="rounded-xl border border-zinc-800 p-2"><div className="flex items-center gap-2"><p className="min-w-0 flex-1 break-words text-xs text-zinc-300">{other.name}{other.address?` · ${other.address}`:''}{other.active?'':' · arquivado'}</p><button type="button" onClick={()=>openEdit(other)} disabled={busy || archiving} aria-label={`Editar cadastro repetido de ${other.name}`} className="grid h-10 w-10 place-items-center rounded-xl bg-zinc-800 text-zinc-300"><Edit3 size={15}/></button><button type="button" onClick={()=>void toggleArchived(other)} disabled={archivingId===other.id} className="min-h-10 rounded-xl bg-zinc-800 px-3 text-xs font-bold text-zinc-300">{other.active?'Arquivar':'Reativar'}</button></div><div className="mt-2"><RelatedPurchases kind="supplier" entityId={other.id}/></div></li>)}</ul>
        </details>}
        <button type="button" onClick={() => void toggleArchived(supplier)} disabled={archiving} className={`mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border text-sm font-bold disabled:opacity-50 ${supplier.active ? 'border-amber-500/20 text-amber-400' : 'border-emerald-500/25 text-emerald-400'}`}>{supplier.active?<Archive size={15}/>:<ArchiveRestore size={15}/>} {archiving ? 'Salvando...' : supplier.active ? 'Arquivar' : 'Reativar'}</button>
      </article>;})()}
    </div>
    {editing !== undefined && <div onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }} className="fixed inset-0 z-[90] flex items-end bg-black/80 p-3 backdrop-blur-sm">
      <div ref={editorRef} role="dialog" aria-modal="true" aria-label={editing ? 'Editar fornecedor' : 'Novo fornecedor'} className="mx-auto max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[24px] border border-zinc-800 bg-zinc-950 p-5">
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="font-heading text-lg font-black text-zinc-100">{editing ? 'Editar fornecedor' : 'Novo fornecedor'}</h2><p className="mt-1 text-xs text-zinc-500">Cadastro sincronizado na nuvem.</p></div>
          <button onClick={closeEditor} disabled={busy} aria-label="Fechar formulário" className="grid h-10 w-10 place-items-center rounded-full bg-zinc-900 text-zinc-400 disabled:opacity-50"><X size={18} /></button>
        </div>
        <input autoFocus value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} placeholder="Nome do fornecedor" aria-label="Nome do fornecedor" className="mt-5 min-h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 text-zinc-100 outline-none focus:border-amber-500" />
        <button type="button" onClick={()=>setCategoryOpen(v=>!v)} aria-expanded={categoryOpen} className="mt-3 flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm font-bold text-zinc-200"><StockSupplierIcon fallbackType={form.type} size={16}/><span className="flex-1 text-left">{STOCK_SUPPLIER_TYPE_LABELS[form.type]}</span><ChevronDown size={16}/></button>{categoryOpen&&<div className="mt-2 grid grid-cols-2 gap-2">{Object.entries(STOCK_SUPPLIER_TYPE_LABELS).map(([type, label]) => <button key={type} onClick={() => {setForm((value) => ({ ...value, type: type as StockSupplierType }));setCategoryOpen(false);}} aria-pressed={form.type === type} className={`min-h-11 rounded-xl border px-2 text-xs font-bold ${form.type === type ? 'border-amber-500/50 bg-amber-500/10 text-amber-400' : 'border-zinc-800 text-zinc-500'}`}>{label}</button>)}</div>}
        {(['phone', 'observation'] as const).map((key) => <input key={key} value={form[key]} inputMode={key==='phone'?'tel':'text'} onChange={(event) => setForm((value) => ({ ...value, [key]: key==='phone'?formatSupplierPhone(event.target.value):event.target.value }))} placeholder={key === 'phone' ? 'Telefone (opcional)' : 'Observação (opcional)'} aria-label={key === 'phone' ? 'Telefone' : 'Observação'} className="mt-3 min-h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 text-zinc-100 outline-none focus:border-amber-500" />)}
        <div className="mt-3"><ProfileAvatarPicker value={form.avatar} fallbackIcon={supplierAvatarDefaults(form.type,form.name).icon} fallbackTone={supplierAvatarDefaults(form.type,form.name).tone} onChange={avatar=>setForm(v=>({...v,avatar}))}/>{form.avatar&&<button type="button" onClick={()=>setForm(v=>({...v,avatar:''}))} className="mt-2 min-h-10 text-xs text-zinc-400">Restaurar ícone sugerido</button>}</div>
        <div className="mt-3 space-y-2"><AddressAutocomplete label="Endereço do fornecedor (opcional)" value={form.address} onChange={address=>setForm(v=>({...v,address,mapsLink:sameAddressPinAnchor(v.address,address)?v.mapsLink:''}))} onMapsLinkDetected={mapsLink=>setForm(v=>({...v,mapsLink}))}/><input aria-label="Link do Maps do fornecedor" placeholder="Link Maps / Waze (opcional)" value={form.mapsLink} onChange={e=>setForm(v=>({...v,mapsLink:e.target.value}))} className="min-h-12 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100"/><NavigationLinkAssistance address={form.address} mapsLink={form.mapsLink}/></div>
        <button onClick={() => void save()} disabled={busy} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.98] hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"><Save size={18} />{busy ? 'Salvando...' : 'Salvar fornecedor'}</button>
      </div>
    </div>}
  </div>;
}

export default function SuppliersPage(){return <Suspense fallback={<p className="py-10 text-center text-zinc-400">Carregando fornecedores…</p>}><SuppliersContent/></Suspense>;}
