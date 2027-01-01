/** Centro de Homologação do Acompanhamento (HML). Funções puras: sem rede, sem Firestore.
 * Tudo aqui só vale no ambiente de homologação isolado; em produção o gate fecha (404/403). */
export const HML_FIREBASE_PROJECT_ID = 'dfl-finance' as const;
export const HML_TENANT = 'DFL_HML_A' as const;
export const PRODUCTION_FIREBASE_PROJECT_IDS: readonly string[] = ['dfl-painel', 'da-familia-lanches'];
export const HML_SYNTHETIC_PREFIX = 'dfl-hml-' as const;
export const HML_MARK = 'hmlSynthetic' as const;
export const HML_ROUTE_ID = 'dfl-hml-rota-1' as const;
export type Env = Record<string, string | undefined>;
const OFF = new Set(['', '0', 'false', 'off']);
const DANGEROUS = /^(DFL_BOT_|DFL_MESSAGING_|DFL_MANUAL_MESSAGING_|DFL_TRACKING_AUTO_)|SUPABASE|WHATSAPP|STRIPE|MERCADO|ASAAS|PAGARME/i;

/** Única exceção: o espelho da confirmação Pix entre as homologações. Não envia mensagem (isso depende de
 * DFL_BOT_PIX_CONFIRMATION_V2_ENABLED, que continua bloqueada) e só vale com o destino exato do Site de homologação. */
const HML_PIX_SYNC_KEY = 'DFL_BOT_PIX_SYNC_ENABLED';
const HML_PIX_SYNC_TARGET = 'https://dfl-site-tracking-hml.vercel.app/api/integration/events';
const isolatedPixSync = (env: Env, key: string, value: string | undefined) =>
  key === HML_PIX_SYNC_KEY && value === 'true' && env.DFL_SITE_INTEGRATION_URL === HML_PIX_SYNC_TARGET;

export function hmlBuildEnabled(env: Env): boolean {
  return env.DFL_HML_TRACKING_ENABLED === '1' && env.DFL_TRACKING_TENANT_ID === HML_TENANT;
}
export type Gate = { ok: true } | { ok: false; reason: string };
/** Gate fail-closed: ambiente, tenant, Firebase do cliente E credencial do servidor precisam ser o de homologação. */
export function hmlTrackingGate(env: Env, adminProjectId: string | null): Gate {
  if (!hmlBuildEnabled(env)) return { ok: false, reason: 'Centro desligado neste ambiente.' };
  const client = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';
  if (client !== HML_FIREBASE_PROJECT_ID) return { ok: false, reason: 'Firebase do navegador não é o de homologação.' };
  if (adminProjectId !== HML_FIREBASE_PROJECT_ID) return { ok: false, reason: 'Credencial do servidor não é a de homologação.' };
  if (PRODUCTION_FIREBASE_PROJECT_IDS.includes(client) || PRODUCTION_FIREBASE_PROJECT_IDS.includes(adminProjectId))
    return { ok: false, reason: 'Projeto produtivo detectado.' };
  for (const [key, value] of Object.entries(env)) {
    if (DANGEROUS.test(key) && !OFF.has(String(value ?? '').trim().toLowerCase()) && !isolatedPixSync(env, key, value))
      return { ok: false, reason: `Variável de envio real ou banco produtivo ativa: ${key}.` };
  }
  return { ok: true };
}
const UID_RE = /^[A-Za-z0-9_-]{6,128}$/;
/** Lista de UIDs (separados por vírgula/espaço). Entradas inválidas são descartadas, nunca interpretadas. */
export function parseUidList(raw: string | undefined): string[] {
  return Array.from(new Set((raw || '').split(/[\s,;]+/).filter((v) => UID_RE.test(v)))).slice(0, 8);
}
/** Allowlist efetiva de identidades de teste HML: DFL_TRACKING_HML_OWNER_UID (legado, 1 UID) + DFL_TRACKING_HML_TESTER_UIDS,
 * menos DFL_TRACKING_HML_REVOKED_UIDS (revogação individual sem apagar a lista; a revogação sempre vence). */
export function hmlTesterUids(env: Env): string[] {
  const revoked = new Set(parseUidList(env.DFL_TRACKING_HML_REVOKED_UIDS));
  return Array.from(new Set([...parseUidList(env.DFL_TRACKING_HML_OWNER_UID), ...parseUidList(env.DFL_TRACKING_HML_TESTER_UIDS)]))
    .filter((uid) => !revoked.has(uid));
}
export type HmlAccess = { allowed: true; role: 'hml_tester' } | { allowed: false; reason: 'HML_OFF' | 'OPT_IN_OFF' | 'UID_INVALID' | 'NOT_ALLOWLISTED' | 'REVOKED' | 'GATE'; detail?: string };
/** Única fonte de verdade da autorização HML: AuthGuard (via /api/internal/hml-access) e API usam esta função.
 * Identidade de teste NUNCA é superadministrador: vale só no ambiente HML (flag + tenant + dfl-finance + sem envio real). */
export function hmlAccess(env: Env, uid: string, adminProjectId: string | null): HmlAccess {
  if (!hmlBuildEnabled(env)) return { allowed: false, reason: 'HML_OFF' };
  if (env.DFL_TRACKING_HML_OWNER_OPT_IN !== '1') return { allowed: false, reason: 'OPT_IN_OFF' };
  if (!UID_RE.test(uid || '')) return { allowed: false, reason: 'UID_INVALID' };
  if (parseUidList(env.DFL_TRACKING_HML_REVOKED_UIDS).includes(uid)) return { allowed: false, reason: 'REVOKED' };
  if (!hmlTesterUids(env).includes(uid)) return { allowed: false, reason: 'NOT_ALLOWLISTED' };
  const gate = hmlTrackingGate(env, adminProjectId);
  return gate.ok ? { allowed: true, role: 'hml_tester' } : { allowed: false, reason: 'GATE', detail: gate.reason };
}
/** Única permissão de servidor da conta de teste: encaminhar as atualizações já gravadas
 * ao Site de HOMOLOGAÇÃO. Sem mensagens, sem alterar o conteúdo do pedido (só a contabilidade de envio), e nunca com destino produtivo. */
export function hmlRelayAccess(env: Env, uid: string, adminProjectId: string | null): HmlAccess {
  const access = hmlAccess(env, uid, adminProjectId);
  if (!access.allowed) return access;
  let host = '';
  try { const url = new URL(env.DFL_SITE_INTEGRATION_URL || ''); if (url.protocol === 'https:') host = url.hostname.toLowerCase().replace(/\.$/, ''); } catch { host = ''; }
  return host.startsWith('dfl-site-') && host.endsWith('.vercel.app') ? access : { allowed: false, reason: 'GATE', detail: 'Destino não é o Site de homologação.' };
}
/** Compatível com o contrato anterior (dono de teste): agora delega à allowlist. */
export function hmlOwnerAllowed(env: Env, uid: string, adminProjectId: string | null): boolean {
  return hmlAccess(env, uid, adminProjectId).allowed;
}
export function adminProjectIdFrom(raw: string | undefined): string | null {
  try { const id = (JSON.parse(raw || '{}') as { project_id?: unknown }).project_id; return typeof id === 'string' ? id : null; }
  catch { return null; }
}
export type IssueFacts = { code: boolean; customer: boolean; capabilities: { mode: string; kill_switch: boolean; public_tracking: boolean; issue_tracking_link: boolean } | null };
/** Por que a emissão está travada, na primeira causa que o operador precisa resolver. `null` = liberada. */
export function hmlIssueBlocker(f: IssueFacts): string | null {
  if (!f.code) return 'O núcleo do acompanhamento está desligado na configuração deste ambiente. Ligue e publique a homologação de novo.';
  if (!f.customer) return 'O acesso do cliente está desligado na configuração deste ambiente. Ligue e publique a homologação de novo.';
  const c = f.capabilities;
  if (!c || c.mode === 'OFF') return 'Os cenários ainda não foram preparados. Toque em Preparar / restaurar cenários.';
  if (c.kill_switch) return 'O acompanhamento está travado por segurança neste ambiente. Restaure os cenários.';
  if (!c.public_tracking || !c.issue_tracking_link) return 'A emissão de links está desligada neste ambiente. Restaure os cenários.';
  return ['MANUAL', 'AUTOMATIC_CERTIFIED'].includes(c.mode) ? null : 'O modo atual não permite emitir links. Restaure os cenários.';
}
export const hmlSiteHost = (env: Env) =>
  /^[a-z0-9.-]{4,120}$/.test(env.DFL_HML_SITE_PUBLIC_HOST || '') ? env.DFL_HML_SITE_PUBLIC_HOST! : 'dfl-site-tracking-hml.vercel.app';
export const hmlLink = (host: string, token: string) => `https://${host}/acompanhar#t=${token}`;

export const SCENARIOS = [
  { id: 'recebido', label: 'Pedido recebido', note: 'Retirada, recém-criado.' },
  { id: 'preparando', label: 'Em preparo', note: 'Retirada com cozinha iniciada.' },
  { id: 'pronto', label: 'Pronto para retirar', note: 'Retirada com pedido pronto.' },
  { id: 'saiu', label: 'Saiu para entrega', note: 'Entrega com rota iniciada (motoboy fictício).' },
] as const;
export type ScenarioId = typeof SCENARIOS[number]['id'];
export const scenarioDeliveryId = (s: ScenarioId) => `${HML_SYNTHETIC_PREFIX}acomp-${s}`;
export const validScenario = (v: unknown): v is ScenarioId => SCENARIOS.some(s => s.id === v);

export function buildCapabilities() {
  return { mode: 'MANUAL', kill_switch: false, public_tracking: true, issue_tracking_link: true,
    show_courier: true, show_position: false, eligible_origins: ['manual', 'dfl_site'],
    event_modes: {}, // nenhum aviso (WhatsApp) em nenhum evento
    [HML_MARK]: true };
}
const iso = (ms: number) => new Date(ms).toISOString();
export function buildRoute(nowMs: number) {
  return { id: HML_ROUTE_ID, tenant_id: HML_TENANT, revision: 1, started_at: iso(nowMs - 5 * 60_000),
    motoboy_name: 'Motoboy Fictício', [HML_MARK]: true };
}
export function buildDelivery(s: ScenarioId, nowMs: number) {
  const base: Record<string, unknown> = {
    tenant_id: HML_TENANT, origin: 'manual', [HML_MARK]: true,
    customer_name: 'Cliente Fictício HML', customer_phone: '+550000000000',
    address_string: 'Rua Fictícia 1, Bairro Teste', created_at: iso(nowMs - 30 * 60_000),
    order_updated_at: iso(nowMs), completed: false, fulfillment_mode: 'pickup',
  };
  if (s === 'preparando') base.preparation_started_at = iso(nowMs - 10 * 60_000);
  if (s === 'pronto') { base.preparation_started_at = iso(nowMs - 15 * 60_000); base.pickup_ready_at = iso(nowMs - 2 * 60_000); }
  if (s === 'saiu') { base.fulfillment_mode = 'delivery'; base.route_id = HML_ROUTE_ID;
    base.preparation_started_at = iso(nowMs - 20 * 60_000); base.preparation_ready_at = iso(nowMs - 8 * 60_000);
    base.assigned_at = iso(nowMs - 7 * 60_000); }
  return base;
}

/** Transições de estado dos cenários fictícios (pedido recebido → preparo → pronto → entregue; saiu → entregue).
 * Funções puras: o estado é derivado dos carimbos do próprio pedido, então avançar é determinístico e idempotente
 * (um pedido já entregue não muda). O ledger do acompanhamento recebe apenas os eventos novos (impressão digital). */
export type Stage = 'recebido' | 'preparando' | 'pronto' | 'saiu' | 'entregue';
const has = (v: unknown) => typeof v === 'string' && v.length > 0;
export function stageOf(d: Record<string, unknown>): Stage {
  if (d.completed === true && has(d.completed_at)) return 'entregue';
  if (d.fulfillment_mode === 'delivery' && has(d.route_id) && has(d.assigned_at)) return 'saiu';
  if (has(d.pickup_ready_at)) return 'pronto';
  if (has(d.preparation_started_at)) return 'preparando';
  return 'recebido';
}
/** Campos a gravar para ir ao próximo estado; `null` quando já é terminal. */
export function advancePatch(d: Record<string, unknown>, nowMs: number): Record<string, unknown> | null {
  const at = iso(nowMs);
  switch (stageOf(d)) {
    case 'recebido': return { preparation_started_at: at, order_updated_at: at };
    case 'preparando': return { pickup_ready_at: at, order_updated_at: at };
    case 'pronto': case 'saiu': return { completed: true, completed_at: at, order_updated_at: at };
    default: return null;
  }
}

export const STAGE_LABEL: Record<Stage, string> = { recebido: 'Recebido', preparando: 'Em preparo', pronto: 'Pronto para retirar', saiu: 'Saiu para entrega', entregue: 'Encerrado' };
/** Pedido encerrado não recebe link novo (D05): explica o que fazer em vez de devolver um código. */
export const CLOSED_ORDER_REASON = 'Este pedido fictício já foi encerrado, então não recebe link novo. Um link reutilizável gerado antes continua abrindo para consulta por 48 h. Para gerar outro, toque em Preparar / restaurar cenários.';
export const NOT_ISSUED_REASON = 'O link não foi emitido para o estado atual deste pedido fictício. Restaure os cenários e tente de novo.';
