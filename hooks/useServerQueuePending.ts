'use client';

import { useEffect, useState } from 'react';
import { waitForPendingWrites } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAppStore } from '@/store/useAppStore';
import { createServerQueueWatcher } from '@/lib/operation/server-queue';

export function useServerQueuePending(owner: string | undefined): boolean {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    setPending(false);
    if (!owner) return;
    const watcher = createServerQueueWatcher({ wait: async () => waitForPendingWrites(db), onChange: setPending });
    watcher.check();
    // Reavalia quando algo muda no app, na rede ou após um toque (origem de toda escrita,
    // inclusive as que só mudam a tela depois do servidor responder). Sem consulta periódica.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(watcher.check, 800); };
    const unsubscribe = useAppStore.subscribe(soon);
    window.addEventListener('online', watcher.check);
    document.addEventListener('click', soon, true);
    return () => {
      watcher.stop(); clearTimeout(timer); unsubscribe();
      window.removeEventListener('online', watcher.check);
      document.removeEventListener('click', soon, true);
    };
  }, [owner]);
  return pending;
}
