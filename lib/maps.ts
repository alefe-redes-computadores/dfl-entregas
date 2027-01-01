import { mentionsRegionCity, regionLabel, regionSuffix } from '@/lib/operation-region';
/** Recognized navigation hosts only. Never use userinfo, arbitrary redirects or
 * a URL that merely contains a plausible latitude and longitude. */
export function trustedMapsLink(value?:string|null):URL|null{
 if(!value)return null;
 try{
  const url=new URL(value.trim());
  if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
  const host=url.hostname.toLowerCase(),path=url.pathname;
  if(host==='maps.app.goo.gl'&&path.length>1)return url;
  if(host==='goo.gl'&&path.startsWith('/maps/'))return url;
  if((host==='maps.google.com'||host==='maps.google.com.br')&&(path==='/'||/^\/maps(?:\/|$)/.test(path)))return url;
  if(['www.google.com','google.com','www.google.com.br','google.com.br','www.google.co.uk','google.co.uk'].includes(host)&&/^\/maps(?:\/|$)/.test(path))return url;
  if((host==='waze.com'||host==='www.waze.com')&&/^\/ul\/?$/.test(path))return url;
  return null;
 }catch{return null;}
}
type MapPointEvidence={point:LatLngPoint;kind:'destination'|'viewport'};
/** Explicit destination wins over the camera position (@ or Google ll).
 * Conflicting destination parameters never authorize a precise stop. */
export function mapPointEvidence(value?:string|null):MapPointEvidence|null{
 const url=trustedMapsLink(value);if(!url)return null;
 const explicit:LatLngPoint[]=[];
 const waze=url.hostname==='waze.com'||url.hostname==='www.waze.com';
 for(const key of ['destination','query','q',...(waze?['ll']:[])]){
  for(const raw of url.searchParams.getAll(key)){
   const p=parseCoordinateString(raw);if(p)explicit.push(p);
  }
 }
 const place=[...url.pathname.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
 for(const match of place){const p=parseCoordinateString(match[1]+','+match[2]);if(p)explicit.push(p);}
 if(explicit.length){
  const first=explicit[0];
  if(explicit.some(p=>p.lat!==first.lat||p.lng!==first.lng))return null;
  return {point:first,kind:'destination'};
 }
 const camera=url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,|\/|$)/);
 const point=parseCoordinateString(camera?camera[1]+','+camera[2]:!waze?url.searchParams.get('ll'):null);
 return point?{point,kind:'viewport'}:null;
}
export function navigationDestinationPoint(value?:string|null):LatLngPoint|null{
 const evidence=mapPointEvidence(value);return evidence?.kind==='destination'?evidence.point:null;
}
/** Raw coordinate extraction remains available for an explicit operator review. */
export function extractCoordinatesFromUrl(url?: string | null): string | null {
 const evidence=mapPointEvidence(url);return evidence?evidence.point.lat+','+evidence.point.lng:null;
}

/**
 * Normaliza o texto informado sem inventar rua, bairro, número ou cidade.
 */
export function normalizeAddressText(rawAddress: string): string {
  return rawAddress
    .replace(/\r?\n+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/,\s*,+/g, ', ')
    .replace(/[,|-]\s*$/, '')
    .trim();
}

/**
 * Gera uma consulta por endereço, nunca uma coordenada confirmada.
 * Preserva número, CEP, bairro, unidade e referências no texto informado.
 * Não transforma o primeiro número depois de uma vírgula em número da casa.
 */
export function cleanAddressForMaps(rawAddress: string): string {
  if (!rawAddress?.trim()) return regionLabel();
  const clean = normalizeAddressText(rawAddress)
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return regionLabel();
  // Coordenadas já informadas (por exemplo, origem da rota) não são endereços.
  if (parseCoordinateString(clean)) return clean;
  const hasLocality = mentionsRegionCity(clean) ||
    /(?:,\s*|\s[-–—/]\s*)(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/i.test(clean) ||
    /\bminas gerais\b/i.test(clean);
  return hasLocality ? clean : clean + ', ' + regionSuffix();
}

/**
 * Resolve o ponto da parada com tolerância a falhas
 */
export function resolveStopLocation(delivery: { address_string: string }, mapsLink?: string | null): string {
  const point=navigationDestinationPoint(mapsLink);
  if(point)return point.lat+','+point.lng;
  return cleanAddressForMaps(delivery.address_string);
}

/**
 * Constrói a URL de rota otimizada sem quebrar paradas
 */
export function buildGoogleMapsRouteUrl(origin: string, stops: string[]): string {
  if (!stops || stops.length === 0) return '';

  const cleanOrigin = cleanAddressForMaps(origin);

  if (stops.length === 1) {
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(cleanOrigin)}&destination=${encodeURIComponent(stops[0])}`;
  }

  const destination = stops[stops.length - 1];
  const waypoints = stops.slice(0, -1);

  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(cleanOrigin)}&destination=${encodeURIComponent(destination)}&waypoints=${encodeURIComponent(waypoints.join('|'))}`;
}

export type LatLngPoint = {
  lat: number;
  lng: number;
};

export function parseCoordinateString(value?: string | null): LatLngPoint | null {
  if (!value) return null;
  const match = value.trim().match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function extractLatLngFromMapsUrl(url?: string | null): LatLngPoint | null {
  return parseCoordinateString(extractCoordinatesFromUrl(url));
}

export function distanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const radius = 6371000;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const deltaLat = toRadians(b.lat - a.lat);
  const deltaLng = toRadians(b.lng - a.lng);
  const sinLat = Math.sin(deltaLat / 2);
  const sinLng = Math.sin(deltaLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const safe=Math.max(0,Math.min(1,h));
  return radius * (2 * Math.atan2(Math.sqrt(safe), Math.sqrt(1 - safe)));
}

export function optimizePointsNearestNeighbor<T extends { point: LatLngPoint }>(
  origin: LatLngPoint,
  entries: T[],
): T[] {
  const remaining = [...entries];
  const ordered: T[] = [];
  let cursor = origin;

  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestDistance = distanceMeters(cursor, remaining[0].point);

    for (let index = 1; index < remaining.length; index += 1) {
      const candidate = distanceMeters(cursor, remaining[index].point);
      if (candidate < bestDistance) {
        bestDistance = candidate;
        bestIndex = index;
      }
    }

    const [next] = remaining.splice(bestIndex, 1);
    ordered.push(next);
    cursor = next.point;
  }

  return ordered;
}

export function formatDistance(distance: number): string {
  if (!Number.isFinite(distance)) return '—';
  if (distance < 1000) return `${Math.round(distance)} m`;
  return `${(distance / 1000).toFixed(distance >= 10000 ? 0 : 1).replace('.', ',')} km`;
}

/** Ordered mobile-compatible map legs. Each leg starts at the preceding destination. */
export function buildGoogleMapsRouteLegs(origin:string,stops:string[]):string[] {
 const result:string[]=[]; let start=cleanAddressForMaps(origin);let index=0;
 while(index<stops.length){
  let count=Math.min(4,stops.length-index);let url='';
  for(;;){const leg=stops.slice(index,index+count);const params=new URLSearchParams({api:'1',origin:start,destination:leg[leg.length-1]});if(leg.length>1)params.set('waypoints',leg.slice(0,-1).join('|'));url='https://www.google.com/maps/dir/?'+params.toString();if(url.length<=1800||count===1)break;count--;}
  result.push(url);index+=count;start=stops[index-1];
 }
 return result;
}
