// components/intelligence/EntityOperationalMemory.tsx
'use client';

import type { ReactNode } from 'react';
import {
  Bike,
  BrainCircuit,
  Clock3,
  Database,
  MapPin,
  Route as RouteIcon,
  UserRound,
} from 'lucide-react';
import { PremiumCard, PremiumFacts, PremiumSectionHeader } from '@/components/ui/premium';
import { useDeliveryIntelligence } from '@/hooks/useDeliveryIntelligence';
import { isOperationalCustomer } from '@/lib/customer-analytics';
import { useAppStore } from '@/store/useAppStore';

const WINDOW_DAYS = 365;
const MINIMUM_SAMPLE = 3;

function minutes(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${Math.round(value)} min`;
}

function MemoryShell({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <PremiumCard className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0 text-violet-300" aria-hidden="true">{icon}</span>
        <div className="min-w-0 flex-1">
          <PremiumSectionHeader title={title} description="Histórico de até 12 meses, sem ranking de pessoas." />
        </div>
      </div>
      {children}
    </PremiumCard>
  );
}

function Note({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 border-t border-white/[.07] pt-3">
      <span className="mt-0.5 shrink-0" aria-hidden="true">{icon}</span>
      <div className="min-w-0 text-xs leading-relaxed text-zinc-300">{children}</div>
    </div>
  );
}

export function CustomerOperationalMemory({
  customerId,
}: {
  customerId: string;
}) {
  const customer = useAppStore((state) =>
    state.customers.find((item) => item.id === customerId),
  );
  const intelligence = useDeliveryIntelligence({
    lookbackDays: WINDOW_DAYS,
    minimumSample: MINIMUM_SAMPLE,
    highlightLimit: 1,
  });

  if (!customer || isOperationalCustomer(customer)) return null;

  const memory = intelligence.memory.recurringCustomers.find(
    (item) => item.customerId === customerId,
  );
  if (!memory) return null;

  return (
    <MemoryShell title="Padrão recente deste cliente" icon={<UserRound size={18} />}>
      <PremiumFacts items={[
        ['Entregas', String(memory.deliveries)],
        ['Endereços', String(memory.distinctAddresses)],
        ['Consistência', `${Math.round(memory.addressConsistency)}%`],
      ]} />
      {memory.dominantAddress && (
        <Note icon={<MapPin size={16} className="text-emerald-400" />}>
          <p className="text-[11px] text-zinc-400">Endereço mais recorrente</p>
          <p className="mt-0.5 break-words text-sm text-zinc-100">{memory.dominantAddress}</p>
          <p className="mt-0.5 text-[11px] text-zinc-400">{memory.dominantAddressCount} ocorrência{memory.dominantAddressCount === 1 ? '' : 's'} na amostra</p>
        </Note>
      )}
      <PremiumFacts items={[
        ['Bairro informado', memory.hasStructuredNeighborhood ? 'Sim' : 'Não'],
        ['Maps salvo', memory.hasMapsLink ? 'Sim' : 'Não'],
      ]} />
    </MemoryShell>
  );
}

export function MotoboyOperationalMemory({
  motoboyId,
}: {
  motoboyId: string;
}) {
  const motoboy = useAppStore((state) =>
    state.motoboys.find((item) => item.id === motoboyId),
  );
  const intelligence = useDeliveryIntelligence({
    lookbackDays: WINDOW_DAYS,
    minimumSample: MINIMUM_SAMPLE,
    highlightLimit: 1,
  });

  if (!motoboy) return null;

  const memory = intelligence.memory.motoboyContexts.find(
    (item) => item.motoboyId === motoboyId,
  );
  if (!memory) return null;

  return (
    <MemoryShell title="Contexto recente do entregador" icon={<Bike size={18} />}>
      <PremiumFacts items={[
        ['Rotas válidas', String(memory.routeCount)],
        ['Entregas', String(memory.deliveryCount)],
        ['Tempo típico', minutes(memory.medianRouteDurationMinutes)],
      ]} />
      <Note icon={<BrainCircuit size={16} className="text-violet-300" />}>
        Este histórico serve como referência do próprio contexto do entregador. Não é comparação de velocidade entre pessoas.
      </Note>
    </MemoryShell>
  );
}

export function RouteOperationalMemory({
  routeId,
}: {
  routeId: string;
}) {
  const route = useAppStore((state) =>
    state.routes.find((item) => item.id === routeId),
  );
  const intelligence = useDeliveryIntelligence({
    lookbackDays: WINDOW_DAYS,
    minimumSample: MINIMUM_SAMPLE,
    highlightLimit: 1,
  });

  // Comparação é leitura de rota encerrada: durante montagem e entrega não há o que comparar.
  if (!route || route.status !== 'fechada') return null;

  const memory = intelligence.memory.routeContexts.find(
    (item) => item.routeId === routeId,
  );
  if (!memory) return null;

  return (
    <MemoryShell title="Comparação com rotas de tamanho parecido" icon={<RouteIcon size={18} />}>
      <PremiumFacts items={[
        ['Duração', minutes(memory.durationMinutes)],
        ['Paradas', memory.sizeBand],
        ['Rotas comparadas', String(memory.comparisonSample)],
      ]} />
      {memory.contextStatus === 'insufficient' ? (
        <Note icon={<Database size={16} className="text-zinc-500" />}>
          A duração desta rota é confiável, mas ainda faltam rotas de quantidade de paradas semelhante para formar uma linha de base.
        </Note>
      ) : (
        <PremiumFacts items={[
          ['Tempo típico', minutes(memory.baselineMinutes)],
          ['Leitura', memory.contextStatus === 'above' ? 'Acima do contexto' : 'Dentro do contexto'],
        ]} />
      )}
      {memory.departureHour != null && (
        <Note icon={<Clock3 size={16} className="text-zinc-500" />}>
          Saída registrada perto de {String(memory.departureHour).padStart(2, '0')}h
        </Note>
      )}
    </MemoryShell>
  );
}
