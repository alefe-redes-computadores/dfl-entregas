import { Capacitor } from '@capacitor/core';

// Origem fixa; nunca aceitar URL digitada nem cabeçalho de host.
const ORIGIN = 'https://dfl-entregas.vercel.app';
export const trackingBaseUrl = () => Capacitor.isNativePlatform()
  ? (process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim() || ORIGIN).replace(/\/+$/, '')
  : '';
