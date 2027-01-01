// lib/address-autocomplete.ts
import { DEFAULT_REGION, mentionsRegionCity, operationRegion, regionLabel } from '@/lib/operation-region';
import { normalizeAddressText } from '@/lib/maps';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';

export interface AddressSuggestion {
  id: string;
  label: string;
  primary: string;
  secondary?: string;
  prediction: GeoapifyFeature;
}

export interface ResolvedAddressSuggestion {
  address: string;
  formattedAddress: string;
  neighborhood?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  mapsLink?: string;
  placeId?: string;
}

interface GeoapifyFeature {
  type: 'Feature';
  properties?: {
    place_id?: string;
    formatted?: string;
    address_line1?: string;
    address_line2?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    suburb?: string;
    district?: string;
    neighbourhood?: string;
    city?: string;
    state?: string;
    country?: string;
    country_code?: string;
    lat?: number;
    lon?: number;
    rank?: {
      confidence?: number;
      confidence_city_level?: number;
      confidence_street_level?: number;
      confidence_building_level?: number;
    };
  };
  geometry?: {
    type?: string;
    coordinates?: [number, number];
  };
}

interface GeoapifyResponse {
  type?: string;
  features?: GeoapifyFeature[];
}

const GEOAPIFY_ENDPOINT =
  'https://api.geoapify.com/v1/geocode/autocomplete';

// Centro aproximado de Patos de Minas.
// O bias melhora ranking; o filtro rectangular impede sugestões distantes.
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

let activeController: AbortController | null = null;
let searchEpoch = 0;
const suggestionCache = new Map<string, { expiresAt: number; items: AddressSuggestion[] }>();
const SUGGESTION_CACHE_MS = 10 * 60 * 1000;

function getApiKey(): string {
  const key = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim();

  if (!key) {
    throw new Error(
      'Chave Geoapify não configurada. Defina NEXT_PUBLIC_GEOAPIFY_API_KEY.',
    );
  }

  return key;
}

function featureCoordinates(
  feature: GeoapifyFeature,
): { latitude?: number; longitude?: number } {
  const props = feature.properties;

  if (
    Number.isFinite(props?.lat) &&
    Number.isFinite(props?.lon)
  ) {
    return {
      latitude: props?.lat,
      longitude: props?.lon,
    };
  }

  const coordinates = feature.geometry?.coordinates;

  if (
    Array.isArray(coordinates) &&
    Number.isFinite(coordinates[0]) &&
    Number.isFinite(coordinates[1])
  ) {
    return {
      longitude: coordinates[0],
      latitude: coordinates[1],
    };
  }

  return {};
}

function buildOperationalAddress(feature: GeoapifyFeature): {
  address: string;
  neighborhood?: string;
  postalCode?: string;
} {
  const props = feature.properties || {};

  const route =
    props.street ||
    props.address_line1 ||
    '';

  const number = props.housenumber || '';

  const neighborhood =
    props.neighbourhood ||
    props.suburb ||
    props.district ||
    undefined;

  const postalCode = props.postcode || undefined;

  if (route) {
    const street =
      number && !String(route).includes(String(number))
        ? `${route}, ${number}`
        : route;

    return {
      address: normalizeAddressText(
        neighborhood
          ? `${street} - ${neighborhood}`
          : street,
      ),
      neighborhood,
      postalCode,
    };
  }

  return {
    address: normalizeAddressText(
      props.formatted ||
      props.address_line1 ||
      '',
    ),
    neighborhood,
    postalCode,
  };
}

function compactSuggestionParts(feature: GeoapifyFeature): {
  primary: string;
  secondary?: string;
} {
  const props = feature.properties || {};
  const street = String(props.street || props.address_line1 || '').trim();
  const number = String(props.housenumber || '').trim();

  const primary =
    street && number && !street.includes(number)
      ? `${street}, ${number}`
      : street || String(props.formatted || '').trim();

  const neighborhood =
    props.neighbourhood ||
    props.suburb ||
    props.district ||
    '';

  const secondary = [
    neighborhood,
    props.postcode ? `CEP ${props.postcode}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    primary: normalizeAddressText(primary),
    secondary: secondary || undefined,
  };
}

function suggestionLabel(feature: GeoapifyFeature): string {
  const props = feature.properties || {};

  return String(
    props.formatted ||
    [props.address_line1, props.address_line2]
      .filter(Boolean)
      .join(', ') ||
    '',
  ).trim();
}

function featureId(
  feature: GeoapifyFeature,
  index: number,
): string {
  const props = feature.properties || {};
  const coords = feature.geometry?.coordinates;

  return String(
    props.place_id ||
    `${coords?.[1] ?? ''}:${coords?.[0] ?? ''}:${index}`,
  );
}

export async function fetchAddressSuggestions(
  input: string,
): Promise<AddressSuggestion[]> {
  const query = normalizeAddressText(input).trim();

  const epoch = ++searchEpoch;
  activeController?.abort();
  activeController = null;
  if (query.length < 3) return [];

  // A API responde melhor quando a cidade/UF fazem parte da intenção textual.
  // O endereço persistido continua compacto: cidade, UF, Brasil e CEP são
  // removidos pela autoridade canônica antes de entrar na operação.
  // Centro e limites conhecidos são só do município padrão; outro município filtra por nome.
  const region = operationRegion();
  const defaultRegion = region.city === DEFAULT_REGION.city && region.uf === DEFAULT_REGION.uf;
  const localizedQuery = mentionsRegionCity(query)
    ? query
    : `${query}, ${regionLabel()}`;

  const cacheKey = `${regionLabel()}|${query}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  const cached = suggestionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.items;

  const controller = new AbortController();
  activeController = controller;

  const params = new URLSearchParams({
    text: localizedQuery,
    apiKey: getApiKey(),
    format: 'geojson',
    lang: 'pt',
    limit: '6',
    ...(defaultRegion ? {
      filter: `rect:${PATOS_BOUNDS.lon1},${PATOS_BOUNDS.lat1},${PATOS_BOUNDS.lon2},${PATOS_BOUNDS.lat2}`,
      bias: `proximity:${PATOS_CENTER.longitude},${PATOS_CENTER.latitude}`,
    } : { filter: 'countrycode:br' }),
  });

  try {
  const response = await fetch(
    `${GEOAPIFY_ENDPOINT}?${params.toString()}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Geoapify recusou a chave. Confira a API Key e suas restrições.',
      );
    }

    if (response.status === 429) {
      throw new Error(
        'Limite de buscas de endereço atingido temporariamente.',
      );
    }

    throw new Error(
      `Falha ao buscar endereços (${response.status}).`,
    );
  }

  const data =
    (await response.json()) as GeoapifyResponse;

  if (controller.signal.aborted || searchEpoch !== epoch) return [];

  const items = (data.features || [])
    .filter((feature) => {
      const props = feature.properties || {};
      const countryCode =
        props.country_code?.toLowerCase();

      const coordinates = featureCoordinates(feature);
      const hasCoords = Number.isFinite(coordinates.latitude) && Number.isFinite(coordinates.longitude);
      const withinBounds = !defaultRegion || !hasCoords || (coordinates.latitude! >= PATOS_BOUNDS.lat1 && coordinates.latitude! <= PATOS_BOUNDS.lat2 && coordinates.longitude! >= PATOS_BOUNDS.lon1 && coordinates.longitude! <= PATOS_BOUNDS.lon2);
      const city = String(props.city || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      return (!countryCode || countryCode === 'br') && (!city || city === region.city.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()) && withinBounds;
    })
    .map((feature, index) => {
      const compact = compactSuggestionParts(feature);

      return {
        id: featureId(feature, index),
        label: suggestionLabel(feature),
        primary: compact.primary,
        secondary: compact.secondary,
        prediction: feature,
      };
    })
    .filter((item) => item.label)
    .slice(0, 6);

  if (controller.signal.aborted || searchEpoch !== epoch) return [];
  suggestionCache.set(cacheKey, { expiresAt: Date.now() + SUGGESTION_CACHE_MS, items });
  if (suggestionCache.size > 60) {
    const oldest = suggestionCache.keys().next().value;
    if (oldest) suggestionCache.delete(oldest);
  }
  return items;
  } catch (error) {
    if (controller.signal.aborted || searchEpoch !== epoch) return [];
    throw error;
  } finally {
    if (activeController === controller) activeController = null;
  }
}

export async function resolveAddressSuggestion(
  suggestion: AddressSuggestion,
): Promise<ResolvedAddressSuggestion> {
  const feature = suggestion.prediction;

  if (!feature) {
    throw new Error('Sugestão de endereço inválida.');
  }

  const props = feature.properties || {};
  const { address, neighborhood, postalCode } =
    buildOperationalAddress(feature);

  const { latitude, longitude } =
    featureCoordinates(feature);

  const placeId =
    props.place_id?.trim() || undefined;

  const mapsLink =
    Number.isFinite(latitude) && Number.isFinite(longitude)
      ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
      : undefined;

  const operationalAddress = canonicalizeOperationalAddress(
    address || props.formatted || suggestion.label,
    neighborhood,
  ).address;

  return {
    address: operationalAddress,
    formattedAddress:
      props.formatted ||
      suggestion.label,
    neighborhood,
    postalCode,
    latitude,
    longitude,
    mapsLink,
    placeId,
  };
}

export function cancelAddressAutocompleteSession() {
  searchEpoch++;
  activeController?.abort();
  activeController = null;
}
