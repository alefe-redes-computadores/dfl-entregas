'use client';
import { writeClipboardText } from '@/lib/native/clipboard';
import { useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { toast } from '@/lib/operational-toast';

/** Contato do retorno: a mensagem aparece antes; quem envia é a pessoa, dentro do WhatsApp. */
export function RedeliveryContact({ digits, message }: { digits: string; message: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? message;
  const phone = digits.replace(/^55(?=\d{10,11}$)/, '');
  const copy = async () => {
    try { await writeClipboardText(text); toast.success('Mensagem copiada.'); }
    catch { toast.error('Não foi possível copiar.'); }
  };
  return <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-800/70 text-xs font-bold text-emerald-300"><MessageCircle size={15} aria-hidden="true"/>WhatsApp</button>
      <a href={`tel:${digits}`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-800/70 text-xs font-bold text-sky-300"><Phone size={15} aria-hidden="true"/>Ligar</a>
    </div>
    {open && <div data-redelivery-message className="space-y-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[.05] p-3">
      <textarea aria-label="Mensagem para o cliente" rows={6} value={text} onChange={event => setDraft(event.target.value)} className="w-full resize-none bg-transparent text-xs leading-relaxed text-zinc-200 outline-none"/>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void copy()} className="min-h-11 rounded-xl bg-zinc-800 text-xs font-bold text-zinc-200">Copiar</button>
        <a href={`https://wa.me/55${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center rounded-xl bg-emerald-400 text-xs font-bold text-zinc-950">Abrir conversa</a>
      </div>
    </div>}
  </div>;
}
