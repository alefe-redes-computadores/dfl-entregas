import { Capacitor } from '@capacitor/core';
import { auth } from '@/lib/firebase';
import { clientCredentials } from '@/lib/native/client-credentials';
import { hmlRelayKick } from '@/lib/integration/client/hmlRelayKick';

export type RouteKickReason =
  | 'route_started'
  | 'delivery_completed'
  | 'manual_recovery';

type RouteKickRelayResult = {
  ok?: boolean;
  retryable?: number;
  inFlight?: number;
  failed?: number;
  unsettled?: number;
  results?: Array<{
    eventId?: string;
    ok?: boolean;
    state?: string;
    retryable?: boolean;
    error?: string;
  }>;
};

export type RouteKickResult = {
  ok?: boolean;
  routeId?: string;
  reason?: string;
  error?: string;
  relay?: RouteKickRelayResult;
};

type RouteKickOptions = {
  reason: RouteKickReason;
  maxAttempts?: number;
  retryDelayMs?: number;
};

const DEFAULT_SERVER_ORIGIN = 'https://dfl-entregas.vercel.app';

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });

function serverOrigin() {
  return (
    process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim() ||
    DEFAULT_SERVER_ORIGIN
  ).replace(/\/+$/, '');
}

export function routeKickUrl() {
  return Capacitor.isNativePlatform()
    ? `${serverOrigin()}/api/integration/route-kick`
    : '/api/integration/route-kick';
}

class RouteKickFailure extends Error {}
function safeFailure(status:number){
  if(status===401||status===403)return 'Autorização da integração não confirmada. Confira a sessão.';
  if(status===429)return 'Serviço temporariamente limitado. A integração continua pendente.';
  return 'Não foi possível confirmar a integração com o Site.';
}

function shouldRetry(status: number, result: RouteKickResult | null) {
  if (status === 401 || status === 408 || status === 425 || status === 429) {
    return true;
  }
  if (status >= 500) return true;
  return Number(result?.relay?.retryable || 0) > 0 || Number(result?.relay?.inFlight || 0) > 0;
}

async function parseRouteKickResponse(response: Response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new RouteKickFailure('Resposta da integração não reconhecida. A confirmação permanece pendente.');
  }

  const result = await response.json().catch(() => null) as RouteKickResult | null;
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new RouteKickFailure('Resposta da integração não reconhecida. A confirmação permanece pendente.');
  }
  return result;
}

export async function kickSiteRoute(
  routeId: string,
  options: RouteKickOptions,
): Promise<RouteKickResult> {
  const safeRouteId = routeId.trim();
  if (!safeRouteId) throw new Error('Rota inválida para sincronização do Site.');

  const maxAttempts = Math.max(1, Math.min(3, Math.trunc(options.maxAttempts ?? 3)));
  const retryDelayMs = Math.max(500, Math.min(2500, Math.trunc(options.retryDelayMs ?? 900)));
  let lastError = 'Não foi possível confirmar a integração com o Site.';
  const user=auth.currentUser;
  if(!user)throw new RouteKickFailure('Sessão indisponível para sincronizar a rota.');
  const assertCurrent=()=>{if(auth.currentUser!==user)throw new RouteKickFailure('A sessão mudou. Consulte a integração na conta original.');};

  // Homologação: outro envio em andamento deixa o evento pendente por um instante; só avisar se continuar.
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    assertCurrent();
    const hml = await hmlRelayKick();
    if (hml === null) break;
    if (hml) return { ok: true, routeId: safeRouteId, reason: options.reason };
    if (attempt + 1 >= maxAttempts) throw new Error(lastError);
    await new Promise(resolve => setTimeout(resolve, retryDelayMs * (attempt + 1)));
  }

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    assertCurrent();
    let token:string;
    try{token=await user.getIdToken(attempt > 0);}catch{
      assertCurrent();
      throw new RouteKickFailure('Autorização da integração não confirmada. Confira a sessão.');
    }
    assertCurrent();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30_000);
    let result: RouteKickResult | null = null;
    let retryAllowed = true;

    try {
      const response = await fetch(routeKickUrl(), {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          routeId: safeRouteId,
          reason: options.reason,
        }),
        cache: 'no-store',
        credentials: clientCredentials(),
        signal: controller.signal,
      });

      assertCurrent();
      result = await parseRouteKickResponse(response);
      assertCurrent();

      // HTTP 200 sozinho não basta: exigir ACK e identidade da solicitação.
      if (response.ok && result.ok === true) {
        if(result.routeId!==safeRouteId||result.reason!==options.reason){
          retryAllowed=false;
          throw new RouteKickFailure('A resposta não corresponde à rota solicitada. Confira o estado antes de repetir.');
        }
        return result;
      }

      lastError = safeFailure(response.status);

      retryAllowed = shouldRetry(response.status, result);

      if (attempt + 1 >= maxAttempts || !retryAllowed) {
        throw new RouteKickFailure(lastError);
      }
    } catch (error) {
      assertCurrent();
      lastError=error instanceof RouteKickFailure?error.message:'Não foi possível confirmar a integração com o Site.';

      if (attempt + 1 >= maxAttempts || !retryAllowed) {
        throw new Error(lastError);
      }
    } finally {
      window.clearTimeout(timer);
    }

    await sleep(retryDelayMs * (attempt + 1));
  }

  throw new Error(lastError);
}
