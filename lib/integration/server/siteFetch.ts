/**
 * Chamada de servidor para o Site. Na homologação, o Site tem proteção de acesso: o segredo de automação
 * da Vercel só sai do servidor, só na homologação, só por HTTPS para um endereço da Vercel, e sem seguir
 * redirecionamento. Fora dessas condições a chamada é exatamente a original.
 */
export function siteFetch(url: string | URL, init: RequestInit = {}): Promise<Response> {
  const bypass = process.env.DFL_SITE_HML_BYPASS_SECRET?.trim();
  if (!bypass || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== 'dfl-finance') return fetch(url, init);
  const target = new URL(url);
  if (target.protocol !== 'https:' || !target.hostname.endsWith('.vercel.app')) return fetch(url, init);
  return fetch(url, { ...init, redirect: 'error', headers: { ...(init.headers as Record<string, string> | undefined), 'x-vercel-protection-bypass': bypass } });
}
