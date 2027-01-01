/** Fatos de uma entidade lado a lado, separados por linha: sem caixa dentro de caixa. */
export function PremiumFacts({ items }: { items: ReadonlyArray<readonly [label: string, value: string]> }) {
  return (
    <dl className={`grid gap-x-3 gap-y-3 border-t border-white/[.07] pt-3 ${items.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[11px] leading-snug text-zinc-400">{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-zinc-100">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
