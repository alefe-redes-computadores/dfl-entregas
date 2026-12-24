'use client';

import { useEffect, useRef } from 'react';
import { linkForAddress, locationOrigin, type ResolvedPin } from '@/lib/operation/resolved-location';

/**
 * Lembra para qual endereço o ponto atual foi obtido. Assim, digitar o bairro (ou apagar e
 * redigitar o número) não perde a localização, e trocar de rua ou número não a mantém.
 */
export function useResolvedPin(address: string, link: string, key = 'primary') {
  const pins = useRef(new Map<string, ResolvedPin>());
  useEffect(() => {
    if (!link) return;
    const pin = pins.current.get(key);
    if (!pin || pin.link !== link || !linkForAddress(pin, address)) pins.current.set(key, { address, link });
  }, [address, link, key]);
  const current = () => pins.current.get(key) || (link ? { address, link } : null);
  const anchor = pins.current.get(key);
  return {
    linkFor: (next: string) => linkForAddress(current(), next),
    /** O operador apagou o link: não restaurar depois. */
    forget: () => { pins.current.delete(key); },
    origin: locationOrigin(link),
    completed: Boolean(link && anchor && anchor.link === link && anchor.address !== address),
  };
}
