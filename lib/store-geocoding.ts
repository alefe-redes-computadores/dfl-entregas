import { DEFAULT_REGION, mentionsRegionCity, operationRegion, regionSuffix } from '@/lib/operation-region';
import type { LatLngPoint } from '@/lib/maps';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { rememberGeoEvidence } from '@/lib/operation/geo-evidence';
import { chooseGeoCandidate, type GeoCandidate, type GeoMatch } from '@/lib/operation/geo-validation';

const GEO_CACHE_TTL_MS = 10 * 60 * 1000;
const GEO_CACHE_MAX_ENTRIES = 80;
const GEO_STORE_KEY = 'dfl-geo-cache-v1';
const GEO_STORE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const addressCache = new Map<string, GeoMatch & { expiresAt: number }>();
const pendingGeocodes = new Map<string, Promise<GeoMatch>>();
let mapsLoader: Promise<void> | null = null;

const PATOS_CENTER = {
  latitude: -18.5789,
  longitude: -46.5186,
};

const PATOS_BOUNDS = {
  lon1: -46.72,
  lat1: -18.80,
  lon2: -46.30,
  lat2: -18.35,
};

function inPatosBounds(point: LatLngPoint) {
  // Limites conhecidos só do município padrão; em outro, a validação é por nome e via.
  if (operationRegion().city !== DEFAULT_REGION.city) return true;
  return (
    point.lat >= PATOS_BOUNDS.lat1 &&
    point.lat <= PATOS_BOUNDS.lat2 &&
    point.lng >= PATOS_BOUNDS.lon1 &&
    point.lng <= PATOS_BOUNDS.lon2
  );
}

export function loadGoogleMaps() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Mapa indisponível neste ambiente.'));
  }

  if (window.google?.maps?.Geocoder) return Promise.resolve();
  if (mapsLoader) return mapsLoader;

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return Promise.reject(new Error('Chave Google Maps não configurada.'));
  }

  mapsLoader = new Promise<void>((resolve, reject) => {
    const existing =
      document.querySelector<HTMLScriptElement>('script[data-dfl-google-maps]');

    if (existing) {
      if (window.google?.maps?.Geocoder) {
        resolve();
        return;
      }

      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => { mapsLoader = null; existing.remove(); reject(new Error('Falha ao carregar o serviço do Google Maps.')); },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.dataset.dflGoogleMaps = 'true';
    script.async = true;
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      '&language=pt-BR&region=BR&v=weekly&loading=async';

    script.onload = () => resolve();
    script.onerror = () => {
      mapsLoader = null;
      script.remove();
      reject(new Error('Falha ao carregar o serviço do Google Maps.'));
    };
    document.head.appendChild(script);
  });

  return mapsLoader;
}

function queryCandidates(address: string) {
  const canonical = canonicalizeOperationalAddress(address).address;

  const candidates = [address.trim(), canonical]
    .filter(Boolean)
    .map((item) =>
      mentionsRegionCity(item)
        ? item
        : `${item}, ${regionSuffix()}, Brasil`,
    );

  return Array.from(new Set(candidates));
}

const GEOAPIFY_LEVEL: Record<string, GeoCandidate['level']> = { building: 'address', amenity: 'address', street: 'street' };

async function geocodeWithGeoapify(query: string): Promise<GeoCandidate[] | null> {
  const key = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim();
  if (!key) return null; // fonte não configurada: não respondeu

  const params = new URLSearchParams({
    text: query,
    apiKey: key,
    format: 'geojson',
    lang: 'pt',
    limit: '5',
    filter: `rect:${PATOS_BOUNDS.lon1},${PATOS_BOUNDS.lat1},${PATOS_BOUNDS.lon2},${PATOS_BOUNDS.lat2}`,
    bias: `proximity:${PATOS_CENTER.longitude},${PATOS_CENTER.latitude}`,
  });

  const response = await fetch(
    `https://api.geoapify.com/v1/geocode/search?${params.toString()}`,
    {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    throw new Error(`Geoapify ${response.status}`);
  }

  const data = await response.json();
  const features = Array.isArray(data?.features) ? data.features : [];

  return features.flatMap((feature: { properties?: Record<string, unknown>; geometry?: { coordinates?: number[] } }) => {
    const props = feature?.properties || {};
    const lat = Number(props.lat ?? feature?.geometry?.coordinates?.[1]);
    const lng = Number(props.lon ?? feature?.geometry?.coordinates?.[0]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inPatosBounds({ lat, lng })) return [];
    return [{
      point: { lat, lng },
      level: GEOAPIFY_LEVEL[String(props.result_type || '')] || 'area',
      city: props.city ? String(props.city) : undefined,
      street: props.street ? String(props.street) : undefined,
      number: props.housenumber ? String(props.housenumber) : undefined,
      neighborhood: props.suburb || props.district ? String(props.suburb || props.district) : undefined,
    } satisfies GeoCandidate];
  });
}

async function geocodeWithGoogle(query: string): Promise<GeoCandidate[] | null> {
  try {
    await loadGoogleMaps();
  } catch {
    return null; // serviço não carregou: não é "endereço não encontrado"
  }

  const geocoder = new window.google.maps.Geocoder();

  const results = await new Promise<google.maps.GeocoderResult[]>(
    (resolve) => {
      geocoder.geocode(
        {
          address: query,
          region: 'BR',
          componentRestrictions: {
            country: 'BR',
          },
        },
        (found, status) => {
          resolve(status === 'OK' && found ? found : []);
        },
      );
    },
  );

  return results.flatMap((result) => {
    const point = { lat: result.geometry.location.lat(), lng: result.geometry.location.lng() };
    if (!inPatosBounds(point)) return [];
    const part = (...types: string[]) => result.address_components?.find(c => types.some(t => c.types.includes(t)))?.long_name;
    const types = result.types || [];
    return [{
      point,
      level: types.some(t => ['street_address', 'premise', 'subpremise', 'establishment'].includes(t)) ? 'address' as const
        : types.includes('route') ? 'street' as const : 'area' as const,
      city: part('administrative_area_level_2', 'locality'),
      street: part('route'),
      number: part('street_number'),
      neighborhood: part('sublocality', 'sublocality_level_1', 'neighborhood'),
    }];
  });
}

// HF12: resultados válidos sobrevivem a recarregar e funcionam sem internet.
function storedMatches(): Record<string, GeoMatch & { expiresAt: number }> {
  try { return JSON.parse(window.localStorage.getItem(GEO_STORE_KEY) || '{}') || {}; } catch { return {}; }
}
function remember(key: string, match: GeoMatch) {
  addressCache.delete(key);
  addressCache.set(key, { ...match, expiresAt: Date.now() + GEO_CACHE_TTL_MS });
  if (addressCache.size > GEO_CACHE_MAX_ENTRIES) {
    const oldestKey = addressCache.keys().next().value;
    if (oldestKey) addressCache.delete(oldestKey);
  }
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries({ ...storedMatches(), [key]: { ...match, expiresAt: Date.now() + GEO_STORE_TTL_MS } });
    window.localStorage.setItem(GEO_STORE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-200))));
  } catch { /* armazenamento cheio ou bloqueado: segue só em memória */ }
}

async function resolveGeocodeAddress(address: string, key: string): Promise<GeoMatch> {
  const canonical = canonicalizeOperationalAddress(address);
  const wanted = { address: canonical.address, neighborhood: canonical.neighborhood };
  const failures: string[] = [];
  let answered = false;

  // Geoapify primeiro (a mesma fonte do autocomplete); Google como segunda fonte.
  for (const source of [geocodeWithGeoapify, geocodeWithGoogle]) {
    for (const query of queryCandidates(address)) {
      try {
        const candidates = await source(query);
        if (candidates) answered = true;
        const match = chooseGeoCandidate(wanted, candidates || []);
        if (match) {
          remember(key, match);
          rememberGeoEvidence(address, { kind: match.precision, point: match.point });
          return match;
        }
      } catch (error) {
        failures.push(error instanceof Error ? error.message : 'Falha do serviço de mapas');
      }
    }
  }

  // Só registra "não encontrado" quando alguma fonte respondeu e nenhuma falhou.
  if (answered && !failures.length) rememberGeoEvidence(address, { kind: 'not_found' });
  const reason = failures.slice(-2).join(' · ');
  throw new Error(
    reason
      ? `Endereço não localizado. ${reason}`
      : 'Endereço não localizado com segurança nesta cidade.',
  );
}

export async function geocodeAddressDetailed(address: string): Promise<GeoMatch> {
  const canonical = canonicalizeOperationalAddress(address).address;
  if (!canonical) throw new Error('Endereço vazio ou inválido.');
  const key = canonical.toLocaleLowerCase('pt-BR').trim();
  const cached = addressCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return { point: cached.point, precision: cached.precision };
  if (cached) addressCache.delete(key);
  if (typeof window !== 'undefined') {
    const stored = storedMatches()[key];
    if (stored && stored.expiresAt > Date.now()) return { point: stored.point, precision: stored.precision };
  }

  const running = pendingGeocodes.get(key);
  if (running) return running;
  const request = resolveGeocodeAddress(address, key);
  pendingGeocodes.set(key, request);
  try {
    return await request;
  } finally {
    if (pendingGeocodes.get(key) === request) pendingGeocodes.delete(key);
  }
}

export async function geocodeAddress(address: string): Promise<LatLngPoint> {
  return (await geocodeAddressDetailed(address)).point;
}

export const geocodeStoreAddress = geocodeAddress;
