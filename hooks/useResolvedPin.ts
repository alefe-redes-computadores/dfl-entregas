'use client';

import { useCallback, useEffect, useState } from 'react';
import { linkForAddress, locationOrigin, mergeResolvedPins, type ResolvedPin } from '@/lib/operation/resolved-location';

/**
 * Lembra para qual endereço o ponto atual foi obtido. Assim, digitar o bairro (ou apagar e
 * redigitar o número) não perde a localização, e trocar de rua ou número não a mantém.
 */
export function useResolvedPin(address: string, link: string, key = 'primary') {
  // Estado, não ref: o vínculo acompanha o rascunho e sobrevive a fechar e recuperar o formulário.
  const [pins, setPins] = useState<Record<string, ResolvedPin>>({});
  useEffect(() => {
    if (!link) return;
    setPins(all => {
      const pin = all[key];
      return pin && pin.link === link && linkForAddress(pin, address) ? all : { ...all, [key]: { address, link } };
    });
  }, [address, link, key]);
  const anchor = pins[key];
  const current = () => anchor || (link ? { address, link } : null);
  const restore = useCallback((saved: unknown) => setPins(all => mergeResolvedPins(all, saved)), []);
  return {
    pins,
    restore,
    linkFor: (next: string) => linkForAddress(current(), next),
    /** O operador apagou o link: não restaurar depois. */
    forget: () => setPins(all => { const next = { ...all }; delete next[key]; return next; }),
    origin: locationOrigin(link),
    completed: Boolean(link && anchor && anchor.link === link && anchor.address !== address),
  };
}
