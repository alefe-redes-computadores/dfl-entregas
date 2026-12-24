import 'server-only';
import { randomUUID, createHmac } from 'node:crypto';
import { assertReverseRelayConfigured } from './reverseConfig';
import { siteFetch } from '@/lib/integration/server/siteFetch';
import {
  claimReverseOutboxBatch,
  claimReverseOutboxByEventId,
  markReverseOutboxFailed,
  markReverseOutboxSent,
} from './reverseOutboxRepository';

function signature(body: string, timestamp: string, secret: string) {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`, 'utf8').digest('hex');
}

async function sendOne(
  event: Awaited<ReturnType<typeof claimReverseOutboxBatch>>[number]['event'],
  config: ReturnType<typeof assertReverseRelayConfigured>,
) {
  const p=event.payload as Record<string,unknown>|undefined;
  const manualPix=event.event_type==='delivery.payment_confirmed'&&p?.manualPixV1===true;
  const eventId=manualPix?'manual-msg-v1__order.payment_confirmed__'+event.entity_id:event.event_id;
  const wire=manualPix?{event_id:eventId,source:'manual',event_type:'order.payment_confirmed',order_id:'entregas:'+event.entity_id,customer_phone:p?.phone,customer_name:p?.customerName,payload:{pix_confirmation_v1:true,pix_confirmed_at:p?.confirmedAt,stage_occurred_at:p?.confirmedAt,source_event_occurred_at:p?.confirmedAt,delivery_id:event.entity_id,fulfillment_mode:p?.fulfillmentMode,manual_contact_revision:p?.contactRevision,manual_messaging_opt_in_v1:true,notify_whatsapp:true,payment_method:'pix',payment_status:'paid',is_paid:true,total:Number(p?.amountCents)/100,order_number:p?.orderNumber}}:event;
  const target=manualPix?new URL('/api/integration/manual-messaging',config.targetUrl).href:config.targetUrl;
  const body = JSON.stringify(wire);
  const timestamp = String(Date.now());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await siteFetch(target, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-dfl-event-id': eventId,
        'x-dfl-timestamp': timestamp,
        'x-dfl-signature': signature(body, timestamp, config.signingSecret),
      },
      body,
      cache: 'no-store',
      signal: controller.signal,
    });
    const text = await response.text();
    if(manualPix&&response.ok){const ack=JSON.parse(text);if(ack?.ok!==true||(ack.queued!==true&&ack.duplicate!==true))throw Error('PIX_MANUAL_QUEUE_UNCONFIRMED');}
    if (!response.ok) throw new Error(`Site respondeu HTTP ${response.status}: ${text.slice(0, 500)}`);
    // Uma tela de erro com HTTP 200 (proxy/hosting) não é confirmação de ingestão.
    if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(text)) {
      throw new Error('Site respondeu HTML em vez de confirmar o evento.');
    }
    // O endpoint Site v1 sempre fornece aceite JSON para pedidos vinculados.
    // Outros fluxos antigos preservam a compatibilidade de resposta.
    const payload=event.payload as Record<string,unknown>|undefined;
    const requiresCashPixAck=event.event_type==='delivery.payment_confirmed'&&payload?.cashToPixV1===true;
    const requiresAnalyticsAck=payload?.analyticsNativeDelivery===true;
    const requiresTerminalAck=event.event_type==='delivery.completed' &&
      payload?.externalOrderSource==='dfl_site' && payload?.analyticsNativeDelivery!==true;
    const requiresOrderAck=!manualPix && !requiresCashPixAck && !requiresAnalyticsAck && !requiresTerminalAck &&
      payload?.externalOrderSource==='dfl_site';
    const declaredJson = /\bjson\b/i.test(response.headers.get('content-type') || '');
    if (declaredJson || /^\s*[\[{]/.test(text)) {
      let acknowledgment: unknown;
      try { acknowledgment = JSON.parse(text); }
      catch { throw new Error('Site respondeu JSON inválido no aceite do evento.'); }
      if(requiresAnalyticsAck&&(!acknowledgment||typeof acknowledgment!=='object'||Array.isArray(acknowledgment)||
        (acknowledgment as Record<string,unknown>).ok!==true||(acknowledgment as Record<string,unknown>).accepted!==true||
        (acknowledgment as Record<string,unknown>).analytics_ack!==true||
        typeof payload?.analyticsSourceRevision!=='string'||
        (acknowledgment as Record<string,unknown>).analytics_source_revision!==payload.analyticsSourceRevision||
        response.headers.get('x-dfl-event-id')!==event.event_id))throw Error('ANALYTICS_ACK_UNCONFIRMED');
      if(requiresCashPixAck&&(!acknowledgment||typeof acknowledgment!=='object'||Array.isArray(acknowledgment)||(acknowledgment as Record<string,unknown>).ok!==true||(acknowledgment as Record<string,unknown>).accepted!==true||(acknowledgment as Record<string,unknown>).cash_to_pix_confirmed!==true||typeof (acknowledgment as Record<string,unknown>).already_processed!=='boolean'||response.headers.get('x-dfl-event-id')!==event.event_id))throw Error('FIN01_CASH_PIX_ACK_UNCONFIRMED');
      if(requiresTerminalAck && (!acknowledgment || typeof acknowledgment!=='object' || Array.isArray(acknowledgment) ||
         (acknowledgment as Record<string,unknown>).terminal_confirmed!==true ||
         (acknowledgment as Record<string,unknown>).ok!==true ||
         (acknowledgment as Record<string,unknown>).accepted!==true))
        throw new Error('R18_TERMINAL_ACK_UNCONFIRMED');
      if(requiresOrderAck){
        const ack=acknowledgment as Record<string,unknown>|null;
        const echoedId=response.headers.get('x-dfl-event-id');
        // Site anterior ao novo contrato não ecoava o ID em todos os caminhos.
        // Seu aceite explícito permanece válido, mas ID divergente nunca é aceite.
        if(!ack || typeof ack!=='object' || Array.isArray(ack) || ack.ok!==true ||
          ack.accepted!==true || typeof ack.already_processed!=='boolean' ||
          (echoedId!==null && echoedId!==event.event_id))throw Error('ONE_REVERSE_ACK_UNCONFIRMED');
      }
      if (acknowledgment && typeof acknowledgment === 'object' && !Array.isArray(acknowledgment)) {
        const ack = acknowledgment as Record<string, unknown>;
        if (ack.ok === false || ack.success === false || (typeof ack.error === 'string' && ack.error.trim())) {
          throw new Error(`Site recusou o evento: ${JSON.stringify(ack).slice(0, 500)}`);
        }
      }
    } else if(requiresAnalyticsAck) {
      throw Error('ANALYTICS_ACK_UNCONFIRMED');
    } else if(requiresCashPixAck) {
      throw Error('FIN01_CASH_PIX_ACK_UNCONFIRMED');
    } else if(requiresTerminalAck) {
      throw new Error('R18_TERMINAL_ACK_UNCONFIRMED');
    } else if(requiresOrderAck) {
      throw new Error('ONE_REVERSE_ACK_UNCONFIRMED');
    }
    return { status: response.status, body: text.slice(0, 1000),
      analyticsAck:requiresAnalyticsAck&&typeof payload?.analyticsSourceRevision==='string'
        ?{eventId:event.event_id,revision:payload.analyticsSourceRevision}:undefined };
  } finally {
    clearTimeout(timer);
  }
}

export async function drainReverseIntegrationOutbox() {
  const config = assertReverseRelayConfigured();
  const workerId = `reverse-relay-${randomUUID()}`;
  const claimed = await claimReverseOutboxBatch({
    limit: config.batchSize,
    workerId,
    lockMs: config.lockMs,
  });

  const results: Array<{ eventId: string; ok: boolean; status?: number; error?: string }> = [];

  for (const item of claimed) {
    try {
      const response = await sendOne(item.event, config);
      const settled = await markReverseOutboxSent(item.refId, item, response.analyticsAck);
      if (settled === false) throw new Error('Lease expirada: outra execução assumiu o evento.');
      results.push({ eventId: item.event.event_id, ok: true, status: response.status });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha desconhecida no relay reverso.';
      await markReverseOutboxFailed({
        refId: item.refId,
        workerId: item.workerId,
        attempts: item.attempts,
        error: message,
        maxAttempts: config.maxAttempts,
      });
      results.push({ eventId: item.event.event_id, ok: false, error: message });
    }
  }

  return {
    ok: results.every((item) => item.ok),
    claimed: claimed.length,
    sent: results.filter((item) => item.ok).length,
    failed: results.filter((item) => !item.ok).length,
    results,
  };
}


/**
 * Fast lane reverso isolado.
 *
 * Diferente do recovery global, este caminho só pode reclamar os eventIds
 * que acabaram de ser produzidos pela operação atual. Assim uma ação na
 * Rota A jamais acorda pendências antigas da Rota B.
 */
export async function drainReverseIntegrationEventIds(
  eventIds: string[],
  options?: { allowDeadLetter?: boolean; respectBackoff?: boolean; recoverTerminalObligation?: boolean; expectedTerminal?: {deliveryId:string;completedAt:string} },
) {
  const config = assertReverseRelayConfigured();
  const workerId = `reverse-fastlane-${randomUUID()}`;

  const uniqueIds = [
    ...new Set(
      eventIds
        .map((value) => String(value || '').trim())
        .filter(Boolean),
    ),
  ].slice(0, 100);

  const results: Array<{
    eventId: string;
    claimed: boolean;
    ok: boolean;
    state: string;
    retryable: boolean;
    attempts?: number;
    status?: number;
    lockedAt?: string | null;
    nextAttemptAt?: string | null;
    processedAt?: string | null;
    error?: string;
  }> = [];

  for (const eventId of uniqueIds) {
    const claim = await claimReverseOutboxByEventId({
      eventId,
      workerId,
      lockMs: config.lockMs,
      // Uma ação humana/operacional explícita não precisa aguardar o
      // backoff do recovery global para tentar novamente um evento failed.
      allowFailedBeforeNextAttempt: options?.respectBackoff !== true,
      allowDeadLetter: options?.allowDeadLetter === true,
      recoverTerminalObligation: options?.recoverTerminalObligation === true,
      ...(options?.expectedTerminal?{expectedTerminal:options.expectedTerminal}:{}),
    });

    if (claim.kind === 'not_claimed') {
      const state = claim.state;
      const alreadySent = state.status === 'sent';
      const retryable =
        state.status === 'processing' ||
        state.status === 'failed' ||
        state.status === 'pending';

      results.push({
        eventId,
        claimed: false,
        ok: alreadySent,
        state: state.status,
        retryable,
        attempts: state.attempts,
        lockedAt: state.lockedAt,
        nextAttemptAt: state.nextAttemptAt,
        processedAt: state.processedAt,
        ...(
          alreadySent
            ? {}
            : {
                error:
                  state.lastError ||
                  `Evento não disponível para claim: ${state.status}.`,
              }
        ),
      });
      continue;
    }

    const item = claim.item;

    try {
      const response = await sendOne(item.event, config);
      const settled = await markReverseOutboxSent(item.refId, item, response.analyticsAck);
      if (settled === false) throw new Error('Lease expirada: outra execução assumiu o evento.');

      results.push({
        eventId,
        claimed: true,
        ok: true,
        state: 'sent',
        retryable: false,
        attempts: item.attempts,
        status: response.status,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Falha desconhecida no fast lane reverso.';
      const dead = item.attempts >= config.maxAttempts;

      await markReverseOutboxFailed({
        refId: item.refId,
        workerId: item.workerId,
        attempts: item.attempts,
        error: message,
        maxAttempts: config.maxAttempts,
      });

      results.push({
        eventId,
        claimed: true,
        ok: false,
        state: dead ? 'dead_letter' : 'failed',
        retryable: !dead,
        attempts: item.attempts,
        error: message,
      });
    }
  }

  return {
    ok: results.every((item) => item.ok),
    requested: uniqueIds.length,
    claimed: results.filter((item) => item.claimed).length,
    sent: results.filter(
      (item) => item.claimed && item.ok,
    ).length,
    alreadySent: results.filter(
      (item) => !item.claimed && item.state === 'sent',
    ).length,
    inFlight: results.filter(
      (item) => item.state === 'processing',
    ).length,
    retryable: results.filter(
      (item) => !item.ok && item.retryable,
    ).length,
    failed: results.filter(
      (item) =>
        !item.ok &&
        item.state !== 'processing',
    ).length,
    unsettled: results.filter((item) => !item.ok).length,
    results,
  };
}
