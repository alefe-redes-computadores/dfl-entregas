'use client';

import { useEffect, Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { isFreshOperationalForm } from '@/lib/operation/form-viewport-policy';

/** R78: restaura o ponto anterior ao voltar de outra pagina, sem historico remoto. */
function OperationalScrollMemoryContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // R84: data/aba fazem parte da identidade de rolagem, nao apenas pathname.
  const searchKey = searchParams.toString();
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = 'dfl:r78:scroll:' + pathname + (searchKey ? `?${searchKey}` : '');
    const departureKey='dfl:r85:departure-scroll:'+pathname+(searchKey?`?${searchKey}`:'');
    if(isFreshOperationalForm(pathname)){
      try{window.sessionStorage.removeItem(key);window.sessionStorage.removeItem(departureKey);}catch{/* storage opcional */}
      window.scrollTo({top:0,behavior:'instant'});
      const frame=window.requestAnimationFrame(()=>{if(window.location.pathname.replace(/\/+$/,'')===pathname.replace(/\/+$/,''))window.scrollTo({top:0,behavior:'instant'});});
      return ()=>window.cancelAnimationFrame(frame);
    }
    let value = 0;
    try {
      const departed=window.sessionStorage.getItem(departureKey);
      value=Number(departed??window.sessionStorage.getItem(key)??0);
      // Consumir somente depois da restauração: StrictMode pode remontar o efeito.
    } catch { /* storage opcional */ }
    const target = Number.isFinite(value) && value > 0 ? Math.min(value, 100000) : 0;
    let restoring = target > 0;
    let cancelled = false;
    let retry: number | undefined;
    let attempts = 0;
    let saveFrame=0;let lastSaved=-1;
    // Next pode executar a limpeza depois de trocar a URL/rolar a nova tela.
    // Não gravar a posição da página seguinte sobre o contexto que saiu.
    const sameLocation = () =>
      window.location.pathname.replace(/\/+$/, '') === pathname.replace(/\/+$/, '') &&
      new URLSearchParams(window.location.search).toString() === searchKey;
    const save = () => {
      if (restoring || !sameLocation()) return;
      const y=Math.round(window.scrollY);if(y===lastSaved)return;
      try { window.sessionStorage.setItem(key, String(y));lastSaved=y; } catch { /* opcional */ }
    };
    const clearDeparture=()=>{try{window.sessionStorage.removeItem(departureKey);}catch{/* opcional */}};
    const restore = () => {
      if (cancelled || !restoring || !sameLocation()) return;
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: Math.min(target, max), behavior: 'auto' });
      attempts++;
      if (max >= target - 3 || attempts >= 24) { restoring = false; clearDeparture(); save(); return; }
      retry = window.setTimeout(restore, 160);
    };
    if (restoring) retry = window.setTimeout(restore, 80);
    const interrupted = () => { if(restoring&&sameLocation())clearDeparture();restoring = false; if (retry !== undefined) window.clearTimeout(retry); };
    const scheduleSave=()=>{if(!saveFrame)saveFrame=requestAnimationFrame(()=>{saveFrame=0;save();});};
    window.addEventListener('scroll', scheduleSave, { passive: true });
    window.addEventListener('pagehide', save);
    window.addEventListener('touchstart', interrupted, { passive: true });
    window.addEventListener('wheel', interrupted, { passive: true });
    return () => {
      cancelled = true;
      if (retry !== undefined) window.clearTimeout(retry);
      // Não substituir uma posição ainda não restaurada na desmontagem.
      save();
      if(saveFrame)cancelAnimationFrame(saveFrame);
      window.removeEventListener('scroll', scheduleSave);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('touchstart', interrupted);
      window.removeEventListener('wheel', interrupted);
    };
  }, [pathname, searchKey]);
  return null;
}
// Suspense local evita bloquear build Next.js ao consultar a query no App Router.
export function OperationalScrollMemory() { return <Suspense fallback={null}><OperationalScrollMemoryContent /></Suspense>; }
