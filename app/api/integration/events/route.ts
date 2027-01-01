import { NextRequest, NextResponse } from 'next/server';
import { isIntegrationEventEnvelope } from '@/lib/integration/contracts';
import { consumeDflSiteOrderCreatedPersisted, consumeDflSiteOrderUpdatedPersisted } from '@/lib/integration/server/siteOrderPersistence';
import { consumeSitePixSignal, isSitePixSignal } from '@/lib/integration/server/sitePixCopy';
import { consumeSitePixConfirmation } from '@/lib/integration/server/sitePixConfirmation';
import { consumeSiteContactCorrection } from '@/lib/integration/server/contactCorrection';
import { consumeSiteRedelivery } from '@/lib/integration/server/siteRedelivery';
import { assertSignedIntegrationRequest } from '@/lib/integration/server/signature';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { ok: true, service: 'dfl-entregas-integration-events', accepts: ['order.created', 'order.updated', 'order.contact_corrected', 'order.payment_confirmed', 'order.pix_key_copied', 'order.pix_payment_informed'] },
    { status: 200, headers: { 'cache-control': 'no-store' } },
  );
}

function errorResponse(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : 'Falha de integração.';
  console.error('[integration/inbound]', message);
  return NextResponse.json({ ok: false, outcome: 'refused', error: message.slice(0, 300) }, { status });
}

export async function POST(request: NextRequest) {
  let body = '';
  try {
    body = await request.text();
    if (!body || body.length > 512_000) return errorResponse(new Error('Payload vazio ou grande demais.'), 413);

    const event = JSON.parse(body) as unknown;
    if (!isIntegrationEventEnvelope(event)) return errorResponse(new Error('Envelope de integração inválido.'), 400);

    assertSignedIntegrationRequest({
      body,
      timestamp: request.headers.get('x-dfl-timestamp'),
      signature: request.headers.get('x-dfl-signature'),
      eventId: request.headers.get('x-dfl-event-id'),
      expectedEventId: event.event_id,
    });

    if (event.source_system !== 'dfl_site') return errorResponse(new Error('source_system não permitido neste endpoint.'), 400);

    if(isSitePixSignal(event.event_type)){
      const result=await consumeSitePixSignal(event);
      return NextResponse.json({ok:true,accepted:true,...result},{status:result.already_processed?200:201,headers:{'cache-control':'private, no-store','x-dfl-event-id':event.event_id}});
    }
    if(event.event_type==='order.payment_confirmed'){
      const result=await consumeSitePixConfirmation(event);
      return NextResponse.json({ok:true,accepted:true,...result},{status:result.already_processed?200:201,headers:{'cache-control':'private, no-store','x-dfl-event-id':event.event_id}});
    }
    if(event.event_type==='order.contact_corrected'){
      const result=await consumeSiteContactCorrection(event);
      return NextResponse.json({ok:true,accepted:true,...result,contact_revision:event.causation_id},{status:result.already_processed?200:201,headers:{'cache-control':'private, no-store','x-dfl-event-id':event.event_id}});
    }
    if (event.event_type === 'order.redelivery_requested' || event.event_type === 'order.redelivery_fee_accepted') {
      const result = await consumeSiteRedelivery(event);
      return NextResponse.json({ ok: true, accepted: true, ...result },
        { status: result.already_processed ? 200 : 201, headers: { 'cache-control': 'private, no-store', 'x-dfl-event-id': event.event_id } });
    }
    if (event.event_type === 'order.created') {
      const result = await consumeDflSiteOrderCreatedPersisted(event);
      return NextResponse.json(
        { ok: true, accepted: true, ...result },
        { status: result.already_processed ? 200 : 201, headers: { 'x-dfl-event-id': event.event_id } },
      );
    }

    if (event.event_type === 'order.updated') {
      const result = await consumeDflSiteOrderUpdatedPersisted(event);
      return NextResponse.json(
        { ok: true, accepted: true, ...result },
        { status: result.already_processed ? 200 : 201, headers: { 'x-dfl-event-id': event.event_id } },
      );
    }

    return errorResponse(new Error(`event_type não suportado no inbound: ${event.event_type}`), 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const authFailure = /assinatura|timestamp|SIGNING_SECRET/i.test(message);
    return errorResponse(error, message==='INTEGRATION_EVENT_CONFLICT'||/^REDELIVERY_(ATTEMPT|FEE)_CONFLICT$|^REDELIVERY_ALREADY_PRICED$/.test(message)?409:authFailure ? 401 : 400);
  }
}
