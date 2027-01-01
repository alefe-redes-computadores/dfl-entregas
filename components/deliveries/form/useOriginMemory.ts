'use client';
import { useRef } from 'react';
import type { OrderOrigin } from '@/types';

/** Trocar a origem esconde o que não se aplica, sem apagar: ao voltar, os dados reaparecem. */
export function useOriginMemory<T>() {
  const memory = useRef<Partial<Record<OrderOrigin, T>>>({});
  return (from: OrderOrigin, to: OrderOrigin, current: T): T | undefined => {
    if (from === to) return undefined;
    memory.current[from] = current;
    return memory.current[to];
  };
}

/** O que não depende da plataforma acompanha a primeira visita a uma origem. */
export const carryOver = (current: string, kept: string | undefined) => kept || current;
