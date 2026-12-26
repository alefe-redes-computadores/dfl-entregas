/**
 * Isolamento da homologação: uma só autoridade para decidir o que pode ser aberto ou chamado fora dela.
 * Na homologação, endereço do Site real vira o Site de homologação; o que não tem equivalente é bloqueado.
 * Em produção nada muda.
 */
import { isHmlVariant } from '@/lib/app-variant';

export const isIsolatedEnvironment = isHmlVariant || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'dfl-finance';
/** Site de homologação autorizado (protegido pela Vercel). */
export const HML_SITE_ORIGIN = 'https://dfl-site-tracking-hml.vercel.app';
/** Endereços do Site real que têm equivalente na homologação. */
const SITE_HOSTS = ['admin.dafamilialanches.com.br', 'dafamilialanches.com.br', 'www.dafamilialanches.com.br', 'dafamilialanches.vercel.app'];
/** Produção sem equivalente autorizado: nunca chamada a partir da homologação. */
const BLOCKED_HOSTS = ['dfl-entregas.vercel.app'];
export const ISOLATION_MESSAGE = 'Homologação: esse endereço é o de produção e não foi aberto.';

const parse = (value: string, base?: string): URL | null => { try { return new URL(value, base); } catch { return null; } };

export function isProductionTarget(value: string, base?: string): boolean {
  const url = parse(value, base);
  if (!url) return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  // Intent do Android aponta para o mesmo host do endereço web.
  return SITE_HOSTS.includes(host) || BLOCKED_HOSTS.includes(host);
}

/** Endereço que pode ser usado neste ambiente; null quando não há equivalente autorizado. */
export function environmentUrl(value: string, isolated = isIsolatedEnvironment, base?: string): string | null {
  if (!isolated || !isProductionTarget(value, base)) return value;
  const url = parse(value, base)!;
  if (url.protocol !== 'https:' || !SITE_HOSTS.includes(url.hostname)) return null;
  return HML_SITE_ORIGIN + url.pathname + url.search + url.hash;
}

/** Guarda de servidor: a homologação não faz pedido nenhum à produção, mesmo mal configurada. */
export const refusedByIsolation = (url: string | URL, isolated = isIsolatedEnvironment): boolean =>
  isolated && isProductionTarget(String(url));
