import type { OrderOrigin } from '@/types';

export const platformName = (origin: OrderOrigin) => origin === 'food99' ? '99Food' : origin === 'keeta' ? 'Keeta' : origin === 'ifood' ? 'iFood' : 'Loja';
/** Canais de plataforma: os únicos com cupom/subsídio próprio. */
export const isPlatformOrigin = (origin: OrderOrigin) => origin === 'ifood' || origin === 'food99' || origin === 'keeta';
