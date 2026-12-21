import { isHmlVariant } from '@/lib/app-variant';

/** Selo permanente da variante de homologação: impede confundir o app HML com o produtivo. Em produção não renderiza nada. */
export function HmlVariantBadge() {
  if (!isHmlVariant) return null;
  return (
    <div aria-label="Ambiente de homologação" role="status" className="pointer-events-none fixed left-1/2 z-[70] -translate-x-1/2 rounded-full bg-amber-400 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[.18em] text-zinc-950 shadow" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 2px)' }}>
      Homologação
    </div>
  );
}
