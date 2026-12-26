import type { ReactNode } from 'react';
import { Bike, ClipboardPaste, CupSoda, ReceiptText, Timer, MapPin, MessageCircle, SlidersHorizontal, Store, UserRound, Wallet, type LucideIcon } from 'lucide-react';

/** Uma cor e um ícone por seção do cadastro, iguais no título e no menu "Ir para seção". */
export const deliverySections = {
  origin: { label: 'Origem e modalidade', Icon: Store, text: 'text-emerald-300', surface: 'bg-emerald-500/10' },
  import: { label: 'Importação e identificação', Icon: ClipboardPaste, text: 'text-amber-300', surface: 'bg-amber-500/10' },
  route: { label: 'Rota de entrega', Icon: Bike, text: 'text-sky-300', surface: 'bg-sky-500/10' },
  customer: { label: 'Cliente', Icon: UserRound, text: 'text-violet-300', surface: 'bg-violet-500/10' },
  address: { label: 'Endereço', Icon: MapPin, text: 'text-orange-300', surface: 'bg-orange-500/10' },
  value: { label: 'Valores', Icon: ReceiptText, text: 'text-emerald-300', surface: 'bg-emerald-500/10' },
  drinks: { label: 'Bebidas', Icon: CupSoda, text: 'text-sky-300', surface: 'bg-sky-500/10' },
  payment: { label: 'Pagamento', Icon: Wallet, text: 'text-emerald-300', surface: 'bg-emerald-500/10' },
  notes: { label: 'Observações', Icon: MessageCircle, text: 'text-violet-300', surface: 'bg-violet-500/10' },
  priority: { label: 'Prioridade', Icon: Timer, text: 'text-orange-300', surface: 'bg-orange-500/10' },
  advanced: { label: 'Opções avançadas', Icon: SlidersHorizontal, text: 'text-zinc-300', surface: 'bg-zinc-800' },
} satisfies Record<string, { label: string; Icon: LucideIcon; text: string; surface: string }>;
export type DeliverySectionKey = keyof typeof deliverySections;

export function DeliverySectionHeader({ section, title, children }: { section: DeliverySectionKey; title: string; children?: ReactNode }) {
  const { Icon, text } = deliverySections[section];
  return <div className="flex min-h-8 items-center gap-2.5">
    <Icon size={20} className={`shrink-0 ${text}`} aria-hidden="true" />
    <h2 className="min-w-0 flex-1 text-[15px] font-bold text-zinc-50">{title}</h2>
    {children}
  </div>;
}
