import type { Customer, Delivery } from '@/types';
import { distanceMeters, extractLatLngFromMapsUrl, type LatLngPoint } from '@/lib/maps';
import { deliveryStopKey } from '@/lib/route-stops';

export type RouteStop = { delivery: Delivery; customer?: Customer; point: LatLngPoint | null };

const createdTime = (delivery: Delivery) => {
  const time = new Date(delivery.created_at || delivery.createdAt || delivery.updated_at || 0).getTime();
  return Number.isFinite(time) ? time : Number.MAX_SAFE_INTEGER;
};

const normalizeKey = (value?: string) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const neighborhoodOf = (stop: RouteStop) => {
  if (stop.customer?.neighborhood?.trim()) return stop.customer.neighborhood.trim();
  const address = stop.delivery.address_string || stop.customer?.address || '';
  const parts = address.split(/\s+-\s+/).map(part => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : '';
};
const groupKey = (stop: RouteStop) => normalizeKey(neighborhoodOf(stop)) || `__${stop.delivery.id}`;

export const deliveryPoint = (delivery: Delivery, customer?: Customer) =>
  extractLatLngFromMapsUrl(delivery.maps_link) || ((!delivery.address_string?.trim() || normalizeKey(delivery.address_string)===normalizeKey(customer?.address)) ? extractLatLngFromMapsUrl(customer?.maps_link) : null);

const centroid = (items: RouteStop[]): LatLngPoint => {
  const points = items.map(item => item.point!).filter(Boolean);
  return { lat: points.reduce((sum,p)=>sum+p.lat,0)/points.length, lng: points.reduce((sum,p)=>sum+p.lng,0)/points.length };
};

function nearest(origin: LatLngPoint, stops: RouteStop[]) {
  const remaining=[...stops]; const result:RouteStop[]=[]; let cursor=origin;
  while(remaining.length){
    remaining.sort((a,b)=>distanceMeters(cursor,a.point!)-distanceMeters(cursor,b.point!) || createdTime(a.delivery)-createdTime(b.delivery) || a.delivery.id.localeCompare(b.delivery.id));
    const next=remaining.shift()!; result.push(next); cursor=next.point!;
  }
  return result;
}

/**
 * Organizador operacional V2.
 * Mesmo bairro forma um bloco contínuo; bairros são escolhidos pela proximidade
 * do centróide e, dentro do bloco, as casas seguem vizinho mais próximo.
 * Urgência vence a ordem normal; travas mantêm o slot; sem coordenadas preserva cadastro.
 * Distância aqui é geométrica, nunca quilometragem rodoviária.
 */
export function buildSmartRouteOrder(
  origin: LatLngPoint,
  stops: RouteStop[],
) {
  /*
   * V3:
   * - urgentes continuam primeiro;
   * - travas manuais permanecem na posição onde já estavam;
   * - entre paradas localizadas, a próxima escolha é sempre feita a
   *   partir do ponto anterior real da prévia;
   * - bairro é contexto visual/histórico, não uma barreira que força
   *   uma parada distante a permanecer no mesmo bloco;
   * - pontos sem coordenada ficam depois dos pontos confiáveis,
   *   preservando ordem de cadastro.
   */
  const urgent = stops
    .filter((item) => item.delivery.is_urgent)
    .sort(
      (a, b) =>
        createdTime(a.delivery) - createdTime(b.delivery) ||
        a.delivery.id.localeCompare(b.delivery.id),
    );

  const normal = stops.filter(
    (item) => !item.delivery.is_urgent,
  );

  const movable = normal.filter(
    (item) => !item.delivery.order_locked,
  );

  const precise = movable.filter(
    (item): item is RouteStop & { point: LatLngPoint } =>
      Boolean(item.point),
  );

  const approximate = movable
    .filter((item) => !item.point)
    .sort(
      (a, b) =>
        createdTime(a.delivery) - createdTime(b.delivery) ||
        a.delivery.id.localeCompare(b.delivery.id),
    );

  const optimized: RouteStop[] = [
    ...nearest(origin, precise),
    ...approximate,
  ];

  const merged = normal.map((item) =>
    item.delivery.order_locked
      ? item
      : optimized.shift()!,
  );

  return [...urgent, ...merged];
}

export function neighborMetadata(stops: RouteStop[], thresholdMeters=250) {
  const result=new Map<string,{position:number;total:number}>(); const visited=new Set<string>();
  for(const stop of stops){
    if(visited.has(stop.delivery.id)) continue;
    const group=stops.filter(candidate=>candidate.delivery.id===stop.delivery.id || (!!stop.point && !!candidate.point && distanceMeters(stop.point,candidate.point)<=thresholdMeters));
    if(group.length<2) continue;
    group.forEach((item,index)=>{visited.add(item.delivery.id);result.set(item.delivery.id,{position:index+1,total:group.length});});
  }
  return result;
}

/** R85: an explicit preview compares the full geometric circuit (including return).
 * Unknown locations make the comparison incomplete: keep the current sequence.
 * No provider matrix is inferred. Urgent and locked stops retain their slots.
 * Bounded local search, used only on operator request; no network or writes.
 */
export function geometricCircuitMeters(origin: LatLngPoint, stops: readonly RouteStop[]): number | null {
  if(!stops.every(s=>s.point&&Number.isFinite(s.point.lat)&&Number.isFinite(s.point.lng)))return null;
  let cursor=origin,total=0;
  for(const s of stops){total+=distanceMeters(cursor,s.point!);cursor=s.point!;}
  return total+distanceMeters(cursor,origin);
}
export function buildReturnAwareRoutePreview(origin: LatLngPoint, stops: RouteStop[]): RouteStop[] {
  const baseline=geometricCircuitMeters(origin,stops);
  if(baseline===null||!Number.isFinite(baseline)||stops.length<3||stops.length>80)return [...stops];
  const fixed=(s:RouteStop)=>Boolean(s.delivery.is_urgent||s.delivery.order_locked);
  const valid=(candidate:RouteStop[])=>stops.every((s,i)=>!fixed(s)||candidate[i].delivery.id===s.delivery.id);
  let best=[...stops], score=baseline;
  const nearestCandidate=buildSmartRouteOrder(origin,stops);
  const nearestScore=geometricCircuitMeters(origin,nearestCandidate);
  if(valid(nearestCandidate)&&nearestScore!==null&&nearestScore<score){best=nearestCandidate;score=nearestScore;}
  // 2-opt on unlocked contiguous ranges, with an iteration cap.
  for(let pass=0;pass<4;pass++){
    let changed=false;
    for(let i=0;i<best.length-1;i++){
      if(fixed(best[i]))continue;
      for(let j=i+1;j<best.length;j++){
        if(fixed(best[j]))break;
        const left=i===0?origin:best[i-1].point!;
        const right=j===best.length-1?origin:best[j+1].point!;
        const a=best[i].point!,b=best[j].point!;
        const delta=distanceMeters(left,b)+distanceMeters(a,right)-distanceMeters(left,a)-distanceMeters(b,right);
        if(delta>=-0.01)continue;
        const candidate=[...best.slice(0,i),...best.slice(i,j+1).reverse(),...best.slice(j+1)];
        const candidateScore=geometricCircuitMeters(origin,candidate);
        if(candidateScore!==null&&candidateScore<score-0.01){best=candidate;score=candidateScore;changed=true;}
      }
    }
    if(!changed)break;
  }
  return best;
}


/** The provider matrix is directional, in meters, with origin at index 0.
 * Only explicit preview actions call the provider; never use an incomplete matrix.
 * 10 physical stops + origin bounds a request to 121 cells. */
export type RoadMatrix = { ids: string[]; distances: number[][] };
export function parseRoadMatrix(ids: string[], value: unknown): RoadMatrix | null {
  const n=ids.length+1;
  if(!ids.length||ids.length>10||new Set(ids).size!==ids.length)return null;
  const payload=value as {sources_to_targets?: unknown;distance_units?: unknown}|null;
  if(!payload||!Array.isArray(payload.sources_to_targets)||payload.sources_to_targets.length!==n||(payload.distance_units!==undefined&&payload.distance_units!=='meters'))return null;
  const distances:number[][]=[];
  for(let i=0;i<n;i++){
    const row=payload.sources_to_targets[i];
    if(!Array.isArray(row)||row.length!==n)return null;
    const parsed:number[]=[];
    for(let j=0;j<n;j++){
      const cell=row[j] as {distance?:unknown;source_index?:unknown;target_index?:unknown}|null;
      if(!cell||cell.source_index!==i||cell.target_index!==j||typeof cell.distance!=='number'||!Number.isFinite(cell.distance)||cell.distance<0||(i===j&&cell.distance!==0))return null;
      parsed.push(cell.distance);
    }
    distances.push(parsed);
  }
  return {ids:[...ids],distances};
}
export function roadCircuitMeters(matrix:RoadMatrix, ids:readonly string[]):number|null{
  if(ids.length!==matrix.ids.length||new Set(ids).size!==ids.length)return null;
  let previous=0,total=0;
  for(const id of ids){
    const index=matrix.ids.indexOf(id)+1;
    if(index===0)return null;
    total+=matrix.distances[previous][index];previous=index;
  }
  return total+matrix.distances[previous][0];
}
export function buildRoadRoutePreview(matrix:RoadMatrix, stops:readonly RouteStop[]):RouteStop[]{
  let best=[...stops];
  let score=roadCircuitMeters(matrix,best.map(s=>s.delivery.id));
  if(score===null)return best;
  const fixed=(s:RouteStop)=>Boolean(s.delivery.is_urgent||s.delivery.order_locked);
  // Full directional circuit evaluated for every candidate, including reversed legs.
  // Fixed stops cannot move; swaps may cross fixed slots without shifting them.
  for(let pass=0;pass<6;pass++){
    let changed=false;
    for(let i=0;i<best.length-1;i++){
      if(fixed(best[i]))continue;
      for(let j=i+1;j<best.length;j++){
        if(fixed(best[j]))continue;
        const candidate=[...best];[candidate[i],candidate[j]]=[candidate[j],candidate[i]];
        const cost=roadCircuitMeters(matrix,candidate.map(s=>s.delivery.id));
        if(cost!==null&&cost<score-0.01){best=candidate;score=cost;changed=true;}
      }
    }
    if(!changed)break;
  }
  return best;
}
const roadMatrixCache=new Map<string,{matrix:RoadMatrix;until:number}>();
export async function fetchRoadMatrix(origin:LatLngPoint, stops:readonly RouteStop[]):Promise<RoadMatrix|null>{
  const key=process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim();
  if(!key||stops.length<2||stops.length>10||stops.some(s=>!s.point))return null;
  const points=[origin,...stops.map(s=>s.point!)];
  if(points.some(p=>!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180))return null;
  const ids=stops.map(s=>s.delivery.id);
  const locations=points.map(p=>({location:[p.lng,p.lat]}));
  const cacheKey=JSON.stringify([ids,locations]);
  const cached=roadMatrixCache.get(cacheKey);
  if(cached&&cached.until>Date.now())return cached.matrix;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),8000);
  try{
    const response=await fetch('https://api.geoapify.com/v1/routematrix?apiKey='+encodeURIComponent(key),{
      method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},signal:controller.signal,
      body:JSON.stringify({mode:'drive',sources:locations,targets:locations})
    });
    if(!response.ok)return null;
    const matrix=parseRoadMatrix(ids,await response.json());
    if(matrix){
      roadMatrixCache.set(cacheKey,{matrix,until:Date.now()+5*60_000});
      if(roadMatrixCache.size>10){const oldest=roadMatrixCache.keys().next().value;if(oldest)roadMatrixCache.delete(oldest);}
    }
    return matrix;
  }catch{return null;}finally{clearTimeout(timeout);}
}
