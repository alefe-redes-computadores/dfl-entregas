'use client';
// app/estoque/editar/page.tsx
import { Suspense } from 'react';
import { useRouter,useSearchParams } from 'next/navigation';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { StockProductForm, type StockFormValues } from '@/components/stock/StockProductForm';
import { useAppStore } from '@/store/useAppStore';
import { feedbackSuccess } from '@/lib/ui-feedback';
import type { StockProduct } from '@/types';
function Content(){const search=useSearchParams();const id=search.get('id');const from=search.get('from');const product=useAppStore(s=>s.stockProducts.find(p=>p.id===id));return product?<StockEditForm key={product.id} product={product} from={from}/>:<PageHeader title="Produto não encontrado" to="/estoque"/>;}
function StockEditForm({product,from}:{product:StockProduct;from:string|null}){const router=useRouter();const update=useAppStore(s=>s.updateStockProduct);const back=`/estoque/detalhes?id=${encodeURIComponent(product.id)}${from==='estoque'?'&from=estoque':''}`;
  // O saldo só muda por movimentação; a edição nunca o grava.
  const save=async({current_quantity:_balance,...values}:StockFormValues)=>{await update(product.id,values,product.updated_at??null);await feedbackSuccess();toast.success('Produto atualizado.');router.replace(back)};
  return <StockProductForm product={product} back={back} onSave={save}/>}
export default function EditStock(){return <Suspense fallback={<p className="py-20 text-center text-zinc-500">Carregando...</p>}><Content/></Suspense>}
