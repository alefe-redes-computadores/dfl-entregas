import type { Motoboy, TeamMember } from '@/types';

/**
 * Ordem v2 (GR07): uma pessoa pode ter função na loja e ser motoboy. O vínculo é explícito
 * (teamMember.motoboy_id), confirmado por uma pessoa e reversível. Nada é fundido nem apagado.
 */
export function buildPeople(members: readonly TeamMember[], motoboys: readonly Motoboy[]) {
  const couriers = new Map(motoboys.map(item => [item.id, item]));
  const motoboyByMember = new Map<string, Motoboy>(), memberByMotoboy = new Map<string, TeamMember>();
  // Se dois cadastros apontarem para o mesmo motoboy, vale o mais antigo; o outro segue separado.
  for (const member of [...members].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))) {
    const courier = member.motoboy_id ? couriers.get(member.motoboy_id) : undefined;
    if (!courier || memberByMotoboy.has(courier.id)) continue;
    motoboyByMember.set(member.id, courier); memberByMotoboy.set(courier.id, member);
  }
  const key = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const freeMembers = members.filter(item => !motoboyByMember.has(item.id) && !item.motoboy_id);
  const freeCouriers = motoboys.filter(item => !memberByMotoboy.has(item.id));
  // Sugestão só com nome completo igual e sem ambiguidade; nunca vincula sozinho.
  const suggestions = freeMembers.flatMap(member => {
    const name = key(member.name);
    const sameCouriers = freeCouriers.filter(item => key(item.name) === name);
    return sameCouriers.length === 1 && freeMembers.filter(item => key(item.name) === name).length === 1
      ? [{ member, motoboy: sameCouriers[0] }] : [];
  });
  const activeMembers = members.filter(item => item.active);
  const activeCouriers = motoboys.filter(item => item.active);
  const counted = activeCouriers.filter(item => memberByMotoboy.get(item.id)?.active).length;
  return {
    motoboyByMember, memberByMotoboy, suggestions,
    counts: { internal: activeMembers.length, couriers: activeCouriers.length, people: activeMembers.length + activeCouriers.length - counted },
  };
}
