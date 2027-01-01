// app/clientes/editar/page.tsx
'use client';
import { operationalBackTarget } from '@/lib/native/navigation';


import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { PremiumEmptyState } from '@/components/ui/premium/PremiumEmptyState';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { CustomerForm, type CustomerFormValue } from '@/components/customers/CustomerForm';
import { useAppStore } from '@/store/useAppStore';

function EditContent(){const router=useRouter();const id=useSearchParams().get('id');const customer=useAppStore(state=>state.customers.find(item=>item.id===id));const updateCustomer=useAppStore(state=>state.updateCustomer);const [busy,setBusy]=useState(false);if(!customer)return <div><PageHeader title="Cliente não encontrado" to="/clientes"/><div className="mt-10"><PremiumEmptyState title="Cadastro indisponível" description="O cadastro pode ter sido removido ou ainda não sincronizou." action={<Link href="/clientes" className="inline-flex min-h-10 items-center rounded-xl bg-zinc-900 px-4 text-xs font-bold text-zinc-200">Voltar para Clientes</Link>}/></div></div>;const save=async(value:CustomerFormValue)=>{setBusy(true);try{await updateCustomer(customer.id,value,customer.updated_at??null);toast.success('Cliente atualizado com sucesso.');router.replace(operationalBackTarget(window.location.pathname,window.location.search)||`/clientes/details?id=${encodeURIComponent(customer.id)}`,{scroll:false});}catch(error){toast.error(error instanceof Error?error.message:'Não foi possível atualizar o cliente.');}finally{setBusy(false);}};return <div data-dfl-r79-client-edit="true"><PageHeader title="Editar cliente" subtitle={customer.name} to={`/clientes/details?id=${customer.id}`}/><p className="mb-3 rounded-xl border border-sky-500/20 bg-sky-500/[.06] p-3 text-[11px] leading-relaxed text-sky-100">Edite telefones e endereços individualmente. A preferência de endereço principal é apenas uma sugestão para novos pedidos; não muda entregas anteriores.</p><CustomerForm key={customer.id} initial={customer} submitLabel="Salvar alterações" busy={busy} onSubmit={save}/></div>;}
export default function EditCustomerPage(){return <Suspense fallback={<p className="py-16 text-center text-zinc-500">Carregando...</p>}><EditContent/></Suspense>;}
