// app/abastecimentos/novo/page.tsx
'use client';

import { Suspense, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { withOperationalReturnTo, operationalBackTarget } from '@/lib/native/navigation';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  StockSupplyForm,
  type StockSupplyFormValue,
} from '@/components/stock-supplies/StockSupplyForm';
import { feedbackError, feedbackSuccess } from '@/lib/ui-feedback';
import { useAppStore } from '@/store/useAppStore';
import type { StockSupply } from '@/types';
import {stockSupplyDraftKey} from '@/lib/stock-supply-draft';
import {PurchaseAttemptRecovery} from '@/components/stock-supplies/PurchaseAttemptRecovery';
import { purchaseDraftAccountKey,reservePurchaseAttempt,finishPurchaseAttempt,PurchaseAttemptConflict } from '@/lib/operation/purchase-draft-authority';
import { awaitsStockPosting } from '@/lib/operation/stock-pending-entries';

export default function NewStockSupplyPage(){return <Suspense fallback={null}><NewStockSupplyContext/></Suspense>;}
function NewStockSupplyContext(){
  const uid=useAppStore(s=>s.user?.uid);
  if(!uid)return null;
  return <AccountNewStockSupplyPage key={uid} uid={uid}/>;
}
function AccountNewStockSupplyPage({uid}:{uid:string}) {
  const params=useSearchParams();
  const collection=params.get('collection')==='1';
  const returnTo=operationalBackTarget('/abastecimentos/novo',params.toString())||(collection?'/abastecimentos/coletas':'/abastecimentos');
  const attemptKey=purchaseDraftAccountKey('dfl-purchase-attempt:form',uid);
  const [conflictId,setConflictId]=useState('');
  const [recovered,setRecovered]=useState(false);
  const router = useRouter();
  const addStockSupply = useAppStore(
    (state) => state.addStockSupply,
  );
  const [busy, setBusy] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const saveInFlight = useRef(false);

  const save = async (value: StockSupplyFormValue) => {
    if (saveInFlight.current) throw new Error('Compra já está sendo salva.');
    if(useAppStore.getState().user?.uid!==uid)throw Error('A conta mudou. Reabra o formulário.');

    saveInFlight.current = true;
    setBusy(true);

    let committed = false;
    try {
      const attempt=reservePurchaseAttempt(localStorage,attemptKey,()=>({id:'supply-'+crypto.randomUUID(),createdAt:new Date().toISOString()}));
      const supply:StockSupply={...value,id:attempt.id,created_at:attempt.createdAt,updated_at:attempt.createdAt};
      // Navegação e limpeza somente após confirmação do documento remoto.
      const operation = addStockSupply(supply);

      toast.loading(collection?'Salvando coleta…':'Salvando compra. Sincronizando...', {
        id: 'purchase-save',
      });

      await operation;
      committed = true;
      try{finishPurchaseAttempt(localStorage,attemptKey,attempt.id,[purchaseDraftAccountKey(stockSupplyDraftKey(),uid)]);}catch{/* remote confirmed; retain attempt identity */}
      if(useAppStore.getState().user?.uid!==uid)return;
      void feedbackSuccess();

      // Recebida ainda não está no saldo: a conferência de entrada abre em seguida.
      const posting=awaitsStockPosting(supply)&&supply.items.length?'&lancar=1':'';
      router.replace(
        collection?withOperationalReturnTo(`/abastecimentos/detalhes?id=${supply.id}&collection=1${posting}`,returnTo):withOperationalReturnTo(`/abastecimentos/detalhes?id=${supply.id}${posting}`,returnTo),
      );

      toast.success(posting?'Compra salva. Falta lançar no estoque.':collection?'Coleta sincronizada.':'Compra sincronizada.', {
        id: 'purchase-save',
      });
    } catch (error) {
      console.error(
        'Erro ao registrar compra de estoque:',
        error,
      );

      if(error instanceof PurchaseAttemptConflict)setConflictId(error.supplyId);
      void feedbackError();

      toast.error(
        error instanceof Error?error.message:'Compra não salva. Os dados do formulário foram mantidos.',
        { id: 'purchase-save' },
      );
      throw error;
    } finally {
      if (!committed) {
        saveInFlight.current = false;
        setBusy(false);
      }
    }
  };

  return (
    <div>
      <PageHeader
        title={collection?'Nova coleta':'Nova compra'}
        subtitle={draftSaved?'Rascunho salvo':collection?'Abastecimento · Rota 0':'Reposição de produtos da loja'}
        to={returnTo}
      />

      {!recovered&&<><PurchaseAttemptRecovery uid={uid} attemptKey={attemptKey} draftKeys={[purchaseDraftAccountKey(stockSupplyDraftKey(),uid)]} conflictId={conflictId} busy={busy} onRecovered={()=>setRecovered(true)}/>
      <StockSupplyForm
        busy={busy}
        submitLabel={collection?'Registrar coleta':'Registrar compra'}
        defaultFreightKind={collection?'motoboy':undefined}
        defaultFreightMotoboyId={collection?params.get('motoboy')||undefined:undefined}
        onSubmit={save}
        onDraftSaved={setDraftSaved}
      /></>}
    </div>
  );
}
