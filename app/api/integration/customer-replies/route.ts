import { NextRequest, NextResponse } from 'next/server';
import { parseCustomerSignal } from '@/lib/integration/customerSignalPolicy';
import { customerSignalsConfig, recordCustomerSignal } from '@/lib/integration/server/customerPreference';
import { assertSignedIntegrationRequest } from '@/lib/integration/server/signature';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reply = (body: unknown, status: number) => NextResponse.json(body, { status, headers: { 'cache-control': 'private, no-store' } });

export async function POST(request: NextRequest) {
  const config = customerSignalsConfig();
  if (!config) return reply({ ok: false, status: 'off' }, 503);
  const body = await request.text();
  if (!body || body.length > 2_048) return reply({ ok: false, error: 'invalid_size' }, 413);
  let parsed: unknown;
  try { parsed = JSON.parse(body); } catch { return reply({ ok: false, error: 'invalid_json' }, 400); }
  const signal = parseCustomerSignal(parsed, Date.now());
  if (!signal) return reply({ ok: false, error: 'invalid_signal' }, 422);
  try {
    assertSignedIntegrationRequest({
      body, secret: config.secret, expectedEventId: signal.event_id,
      timestamp: request.headers.get('x-dfl-timestamp'),
      signature: request.headers.get('x-dfl-signature'),
      eventId: request.headers.get('x-dfl-event-id'),
    });
  } catch { return reply({ ok: false, error: 'unauthorized' }, 401); }
  try {
    await recordCustomerSignal(signal, config.pepper);
    return reply({ ok: true }, 200);
  } catch { return reply({ ok: false, error: 'unavailable' }, 503); }
}
