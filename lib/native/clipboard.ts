import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';

/** Autoridade única da área de transferência. No APK o WebView não libera a leitura pela API do navegador,
 * por isso o aparelho usa o plugin nativo; na Web e na PWA continua a API do navegador. */
export type ClipboardRead = { state: 'text'; text: string } | { state: 'empty' } | { state: 'unavailable' };

const native = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Clipboard');
const asRead = (value: unknown): ClipboardRead => typeof value === 'string' && value.trim() && !value.startsWith('data:') ? { state: 'text', text: value } : { state: 'empty' };

export async function readClipboard(): Promise<ClipboardRead> {
  try {
    if (native()) return asRead((await Clipboard.read()).value);
    if (!navigator.clipboard?.readText) return { state: 'unavailable' };
    return asRead(await navigator.clipboard.readText());
  } catch (error) {
    // O Android responde com erro quando não há nada copiado.
    return /no data on the clipboard/i.test(String((error as Error)?.message || error)) ? { state: 'empty' } : { state: 'unavailable' };
  }
}

export async function writeClipboardText(text: string): Promise<void> {
  if (native()) { await Clipboard.write({ string: text }); return; }
  if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return; }
  // Navegador sem a API (contexto não seguro): cópia pelo próprio documento.
  const field = document.createElement('textarea');
  field.value = text; field.setAttribute('readonly', ''); field.style.position = 'fixed'; field.style.opacity = '0';
  document.body.appendChild(field);
  try { field.select(); if (!document.execCommand('copy')) throw new Error('Área de transferência indisponível'); }
  finally { field.remove(); }
}

export const CLIPBOARD_MANUAL_HINT = 'Toque e segure no campo e escolha Colar.';

/** Colar nunca apaga o que já foi escrito: acrescenta abaixo e ignora o mesmo texto repetido. */
export function appendPasted(current: string, pasted: string): { value: string; repeated: boolean } {
  const before = current.trim(), next = pasted.trim();
  if (!before) return { value: pasted, repeated: false };
  if (`\n${before}\n`.includes(`\n${next}\n`)) return { value: current, repeated: true };
  return { value: `${before}\n\n${next}`, repeated: false };
}
