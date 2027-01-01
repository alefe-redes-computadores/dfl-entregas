import { BrandOpening } from '@/components/brand/BrandOpening';

/** Next route transition fallback: no claim of remote confirmation. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto flex min-h-[55dvh] max-w-sm flex-col items-center justify-center gap-4 px-6 text-center text-zinc-200">
      <BrandOpening size={104} />
      <div>
        <p className="text-sm font-black">Organizando tudo na sua tela</p>
        <p className="mt-1 text-xs text-zinc-500">Os dados já confirmados permanecem preservados.</p>
      </div>
    </div>
  );
}
