'use client';

import { useEffect, useState } from 'react';
import { Link2 } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { isSuperadminUid } from '@/lib/access/roles';
import { trackingBaseUrl } from '@/lib/tracking/client-origin';
import { linkHealthLine } from '@/lib/tracking/link-health-line';
import type { TrackingInspection } from '@/lib/tracking/gate1/readiness';
import { clientCredentials } from '@/lib/native/client-credentials';

/** L27: estado do link no pedido em rota. Só leitura; sem link, sem rede ou sem permissão, não mostra nada. */
export function TrackingLinkLine({ deliveryId }: { deliveryId: string }) {
  const [line, setLine] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setLine('');
    void (async () => {
      const active = auth.currentUser;
      if (!active || !isSuperadminUid(active.uid)) return;
      const response = await fetch(`${trackingBaseUrl()}/api/integration/tracking/v1/admin/inspect?delivery_id=${encodeURIComponent(deliveryId)}`, {
        headers: { authorization: `Bearer ${await active.getIdToken()}` }, cache: 'no-store', credentials: clientCredentials(), signal: controller.signal,
      });
      if (!response.ok || auth.currentUser?.uid !== active.uid) return;
      const { inspection } = await response.json() as { inspection?: TrackingInspection };
      if (inspection?.link && !controller.signal.aborted) setLine(linkHealthLine(inspection.link, inspection.delivery.state));
    })().catch(() => {});
    return () => controller.abort();
  }, [deliveryId]);
  return line ? <p data-dfl-link-health className="flex items-center gap-2 px-1 text-xs text-zinc-400"><Link2 size={14} aria-hidden="true" />{line}</p> : null;
}
