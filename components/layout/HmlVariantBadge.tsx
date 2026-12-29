import { isHmlVariant } from '@/lib/app-variant';

/** Selo permanente da variante de homologação: impede confundir o app HML com o produtivo. Em produção não renderiza nada. */
export function HmlVariantBadge() {
  if (!isHmlVariant) return null;
  // Identidade visível em qualquer tela e captura: a mesma revisão do código publicado.
  const revision = (process.env.NEXT_PUBLIC_DFL_RELEASE_SHA || '').replace('unknown', '').slice(0, 8);
  return (
    <div aria-label="Ambiente de homologação" role="status" className="pointer-events-none fixed left-1/2 z-[70] -translate-x-1/2 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-zinc-950 shadow" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 2px)' }}>
      Homologação{revision ? ` · ${revision}` : ''}
    </div>
  );
}
