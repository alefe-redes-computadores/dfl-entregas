/** Trilho canônico dos interruptores: ligado é verde; vermelho só para urgência; desligado é neutro. */
export function SwitchTrack({ on, tone = 'success' }: { on: boolean; tone?: 'success' | 'urgent' }) {
  return (
    <span aria-hidden="true" className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 motion-reduce:transition-none ${on ? (tone === 'urgent' ? 'bg-red-500' : 'bg-emerald-500') : 'bg-zinc-700'}`}>
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200 motion-reduce:transition-none ${on ? 'translate-x-6' : 'translate-x-1'}`} />
    </span>
  );
}
