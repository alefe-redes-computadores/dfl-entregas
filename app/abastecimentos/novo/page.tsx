// app/abastecimentos/novo/page.tsx
'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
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

export default function NewStockSupplyPage(){
  const uid=useAppStore(s=>s.user?.uid);
  if(!uid)return null;
  return <AccountNewStockSupplyPage key={uid} uid={uid}/>;
}
function AccountNewStockSupplyPage({uid}:{uid:string}) {
  const attemptKey=purchaseDraftAccountKey('dfl-purchase-attempt:form',uid);
  const [conflictId,setConflictId]=useState('');
  const [recovered,setRecovered]=useState(false);
  const router = useRouter();
  const addStockSupply = useAppStore(
    (state) => state.addStockSupply,
  );
  const [busy, setBusy] = useState(false);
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

      toast.loading('Salvando compra. Sincronizando...', {
        id: 'purchase-save',
      });

      await operation;
      committed = true;
      try{finishPurchaseAttempt(localStorage,attemptKey,attempt.id,[purchaseDraftAccountKey(stockSupplyDraftKey(),uid)]);}catch{/* remote confirmed; retain attempt identity */}
      if(useAppStore.getState().user?.uid!==uid)return;
      void feedbackSuccess();

      router.replace(
        `/abastecimentos/detalhes?id=${supply.id}`,
      );

      toast.success('Compra sincronizada.', {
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
        title="Nova compra"
        subtitle="Reposição de produtos da loja"
        to="/abastecimentos"
      />

      {!recovered&&<><PurchaseAttemptRecovery uid={uid} attemptKey={attemptKey} draftKeys={[purchaseDraftAccountKey(stockSupplyDraftKey(),uid)]} conflictId={conflictId} busy={busy} onRecovered={()=>setRecovered(true)}/>
      <StockSupplyForm
        busy={busy}
        submitLabel="Registrar compra"
        onSubmit={save}
      /></>}
    </div>
  );
}
