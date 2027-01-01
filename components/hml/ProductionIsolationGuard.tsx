'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { environmentUrl, isIsolatedEnvironment, ISOLATION_MESSAGE } from '@/lib/environment-isolation';

/** Cobre toda saída do aparelho (link, janela e pedido de rede) na homologação. Em produção não faz nada. */
export function ProductionIsolationGuard() {
  useEffect(() => {
    if (!isIsolatedEnvironment) return;
    const originalFetch = window.fetch.bind(window), originalOpen = window.open.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      // Pedido de rede nunca é redirecionado: chamar outro servidor com credenciais seria pior que recusar.
      if (environmentUrl(target, true, window.location.href) !== target) return Promise.reject(new TypeError(ISOLATION_MESSAGE));
      return originalFetch(input, init);
    };
    window.open = (url?: string | URL, target?: string, features?: string) => {
      if (url === undefined) return originalOpen(url, target, features);
      const allowed = environmentUrl(String(url), true, window.location.href);
      if (!allowed) { toast.info(ISOLATION_MESSAGE); return null; }
      return originalOpen(allowed, target, features);
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const allowed = environmentUrl(anchor.href, true);
      if (allowed === anchor.href) return;
      event.preventDefault();
      event.stopPropagation();
      if (allowed) originalOpen(allowed, '_blank', 'noopener,noreferrer');
      else toast.info(ISOLATION_MESSAGE);
    };
    document.addEventListener('click', click, true);
    return () => { window.fetch = originalFetch; window.open = originalOpen; document.removeEventListener('click', click, true); };
  }, []);
  return null;
}
