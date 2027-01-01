// app/abastecimentos/editar/page.tsx
'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Undo2 } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { operationalBackTarget } from '@/lib/native/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  StockSupplyForm,
  type StockSupplyFormValue,
} from '@/components/stock-supplies/StockSupplyForm';
import { feedbackError, feedbackSuccess } from '@/lib/ui-feedback';
import { useAppStore } from '@/store/useAppStore';
import { awaitsStockPosting, stockPostingHref } from '@/lib/operation/stock-pending-entries';

function Content() {
  const router = useRouter();
  const id = useSearchParams().get('id');

  const supplies = useAppStore((state) => state.stockSupplies);

  const updateStockSupply = useAppStore(
    (state) => state.updateStockSupply,
  );

  const supply = supplies.find((item) => item.id === id);
  const [busy, setBusy] = useState(false);

  if (!supply) {
    return (
      <PageHeader
        title="Compra não encontrada"
        to="/abastecimentos"
      />
    );
  }

  if (supply.stock_integrated_at) {
    return (
      <div className="pb-28">
        <PageHeader
          title="Editar compra"
          subtitle="Compra já integrada"
          to={`/abastecimentos/detalhes?id=${supply.id}`}
        />

        <section className="rounded-[24px] border border-amber-500/25 bg-amber-500/[.06] p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-500/10 text-amber-400">
              <AlertTriangle size={20} />
            </span>

            <div>
              <p className="font-heading text-base font-black text-zinc-100">
                Esta compra já alterou o estoque
              </p>

              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                Itens, quantidades e valores não podem ser alterados
                enquanto a integração estiver ativa. Isso protege o saldo,
                o custo médio e o histórico das movimentações.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              router.replace(
                `/abastecimentos/detalhes?id=${supply.id}`,
              )
            }
            className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/25 text-sm font-black text-amber-400"
          >
            <Undo2 size={17} />
            Voltar e estornar integração
          </button>
        </section>
      </div>
    );
  }

  const save = async (value: StockSupplyFormValue,expectedRevision?:string|null) => {
    if (busy) throw new Error('Compra já está sendo salva.');
    if(expectedRevision===undefined)throw Error('Reabra a ficha antes de salvar.');
    const uid=useAppStore.getState().user?.uid;

    setBusy(true);

    try {
      const operation = updateStockSupply(
        supply.id,
        value,
        expectedRevision,
      );

      toast.loading(
        'Salvando alterações. Aguardando confirmação...',
        { id: 'purchase-save' },
      );

      await operation;
      if(useAppStore.getState().user?.uid!==uid)return;
      void feedbackSuccess();

      // Marcada como recebida na edição: falta entrar no saldo, então a conferência abre em seguida.
      const posting=value.items.length>0&&awaitsStockPosting({...supply,...value});
      router.replace(posting?stockPostingHref(supply.id):operationalBackTarget(window.location.pathname,window.location.search)||`/abastecimentos/detalhes?id=${encodeURIComponent(supply.id)}`);

      toast.success(posting?'Compra salva. Falta lançar no estoque.':'Compra sincronizada.', {
        id: 'purchase-save',
      });
    } catch (error) {
      console.error(
        'Erro ao atualizar compra:',
        error,
      );

      void feedbackError();

      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a compra.',
        { id: 'purchase-save' },
      );
      throw error;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Editar compra"
        subtitle={`${supply.items.length} item${
          supply.items.length === 1 ? '' : 's'
        }`}
        to={`/abastecimentos/detalhes?id=${supply.id}`}
      />

      <StockSupplyForm
        initial={supply}
        busy={busy}
        submitLabel="Salvar alterações"
        onSubmit={save}
      />
    </div>
  );
}

export default function EditStockSupplyPage() {
  return (
    <Suspense
      fallback={
        <p className="py-20 text-center text-zinc-500">
          Carregando...
        </p>
      }
    >
      <Content />
    </Suspense>
  );
}
