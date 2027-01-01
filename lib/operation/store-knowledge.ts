/**
 * Conhecimento institucional do Site (GET /api/public/store) confrontado com a operação do Entregas.
 * Só leitura: nada aqui altera configuração. Ausente, nulo ou ilegível significa "não informado".
 */
export type SiteChannel = { id: string; label: string; kind: string; enabled: boolean };
export type SiteDay = { enabled: boolean; open: string; close: string };
export type SiteStoreFacts = {
  schedule: SiteDay[] | null; // 0 = domingo
  street: string;
  channels: SiteChannel[];
  /** Só presente quando o Site informa o estado de cada canal; sem isso, ausência não é desativação. */
  disabledChannelIds: string[] | null;
};
export type LocalStore = {
  schedule?: Record<number, { active: boolean; shifts: { start: string; end: string }[] }>;
  storeAddress?: string;
  recentOrigins: string[];
};
export type StoreDivergence = {
  key: string;
  signature: string;
  domain: 'platform' | 'hours' | 'address';
  title: string;
  detail: string;
  site: string;
  local: string;
  action: string;
};

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const PLATFORMS = [
  { origin: 'ifood', label: 'iFood', prefix: 'ifood' },
  { origin: 'food99', label: '99Food', prefix: 'food99' },
  { origin: 'keeta', label: 'Keeta', prefix: 'keeta' },
];
const text = (value: unknown, max = 160) => typeof value === 'string' ? value.replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, max) : '';
const record = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

export function parseSiteStoreFacts(raw: unknown): SiteStoreFacts | null {
  const body = record(raw);
  if (!body || body.ok !== true || body.schemaVersion !== 1) return null;
  const days = record(record(body.hours)?.schedule);
  const schedule = days && DAY_KEYS.every(key => {
    const day = record(days[key]);
    return day && typeof day.enabled === 'boolean' && /^\d\d:\d\d$/.test(String(day.open)) && /^\d\d:\d\d$/.test(String(day.close));
  }) ? DAY_KEYS.map(key => days[key] as SiteDay) : null;
  const channels = (Array.isArray(body.channels) ? body.channels : []).flatMap(item => {
    const channel = record(item);
    const id = text(channel?.id, 40);
    return channel && id ? [{ id, label: text(channel.label, 40) || id, kind: text(channel.kind, 20), enabled: channel.enabled !== false }] : [];
  });
  const states = Array.isArray(body.channelStates) ? body.channelStates : null;
  const disabledChannelIds = states && states.flatMap(item => record(item)?.state === 'disabled' ? [text(record(item)?.id, 40)] : []);
  return { schedule, street: text(record(body.profile)?.street, 120), channels, disabledChannelIds };
}

const clock = (value: string) => value.replace(':', 'h');
function weekSummary(days: string[]) {
  const groups: { from: number; to: number; hours: string }[] = [];
  days.forEach((hours, index) => {
    const last = groups[groups.length - 1];
    if (last && last.hours === hours) last.to = index; else groups.push({ from: index, to: index, hours });
  });
  return groups.filter(group => group.hours).map(group => `${DAY_NAMES[group.from]}${group.to > group.from ? '–' + DAY_NAMES[group.to] : ''} ${group.hours}`).join(' · ') || 'Fechada a semana toda';
}
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function compareStoreKnowledge(facts: SiteStoreFacts, local: LocalStore): StoreDivergence[] {
  const list: StoreDivergence[] = [];
  const recent = new Set(local.recentOrigins);

  for (const platform of PLATFORMS) {
    if (!recent.has(platform.origin)) continue;
    const mine = (id: string) => id === platform.prefix || id.startsWith(platform.prefix + '-');
    const published = facts.channels.some(channel => mine(channel.id) && channel.enabled);
    if (published || !facts.channels.length) continue;
    const disabled = Boolean(facts.disabledChannelIds?.some(mine));
    list.push({
      key: `platform-${platform.origin}`, signature: disabled ? 'disabled' : 'unpublished', domain: 'platform',
      title: disabled ? `${platform.label} foi desativada no Site` : `${platform.label} não aparece nos canais do Site`,
      detail: 'O Entregas registrou pedidos dessa plataforma nos últimos 30 dias.',
      site: disabled ? 'Desativada' : 'Não publicada', local: 'Em uso', action: 'Revisar configuração operacional',
    });
  }

  for (const channel of facts.channels) {
    if (channel.kind !== 'platform' || !channel.enabled || PLATFORMS.some(p => channel.id === p.prefix || channel.id.startsWith(p.prefix + '-'))) continue;
    list.push({
      key: `platform-new-${channel.id}`, signature: 'new', domain: 'platform',
      title: `${channel.label} é uma plataforma nova no Site`,
      detail: 'O Entregas ainda não tem importação nem regra própria para ela.',
      site: 'Ativa', local: 'Sem configuração', action: 'Revisar configuração operacional',
    });
  }

  if (facts.schedule && local.schedule) {
    const site = facts.schedule.map(day => day.enabled ? `${clock(day.open)}–${clock(day.close)}` : '');
    const mine = DAY_KEYS.map((_, index) => {
      const day = local.schedule![index];
      return day?.active && day.shifts.length ? day.shifts.map(shift => `${clock(shift.start)}–${clock(shift.end)}`).join(' e ') : '';
    });
    if (site.join('|') !== mine.join('|')) list.push({
      key: 'hours', signature: `${site.join('|')}#${mine.join('|')}`, domain: 'hours',
      title: 'O horário do Site é diferente do expediente',
      detail: 'O cliente vê um horário e a programação da operação segue outro.',
      site: weekSummary(site), local: weekSummary(mine), action: 'Revisar programação',
    });
  }

  const address = local.storeAddress?.trim();
  if (facts.street && address) {
    // Compara o nome da rua e o número, sem exigir a mesma pontuação ou complemento.
    const number = facts.street.match(/\b\d{1,5}\b(?!.*\b\d{1,5}\b)/)?.[0];
    const name = plain(facts.street.replace(/\(.*?\)/g, '').split(',')[0]).replace(/^(rua|r|avenida|av) /, '');
    if (!plain(address).includes(name) || (number && !plain(address).split(' ').includes(number))) list.push({
      key: 'address', signature: `${plain(facts.street)}#${plain(address)}`, domain: 'address',
      title: 'O endereço da loja no Site mudou ou é diferente',
      detail: 'O endereço do Entregas é o ponto de partida das rotas.',
      site: facts.street, local: address, action: 'Revisar endereço de origem',
    });
  }
  return list;
}

/** Uma sugestão por vez; o que o gestor já decidiu manter não volta, até o fato mudar. */
export const pendingDivergence = (list: StoreDivergence[], kept: Record<string, string> = {}) =>
  list.find(item => kept[item.key] !== item.signature) || null;
