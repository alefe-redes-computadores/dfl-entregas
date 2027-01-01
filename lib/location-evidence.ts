import { mapPointEvidence,trustedMapsLink,cleanAddressForMaps } from '@/lib/maps';
import { locationOrigin } from '@/lib/operation/resolved-location';

export type EvidenceKind = 'coordinate' | 'link' | 'numbered' | 'approximate' | 'missing';
export type LocationEvidence = { kind: EvidenceKind; title: string; explanation: string; mapsUrl: string | null };

/** Postal code, phone and apartment number are not house numbers. */
function explicitHouseNumber(value:string):boolean{
 const withoutPostal=value.replace(/\b(?:CEP\s*:?\s*)?\d{5}\s*[-–—]?\s*\d{3}\b/gi,' ');
 const street=withoutPostal.split(/(?:\s+-\s+|,\s*|\s+)(?:apto|apartamento|bloco|sala|andar|fundos|cep|refer[eê]ncia|complemento)\b/i)[0].trim();
 return /[A-Za-zÀ-ÿ]/.test(street)&&/(?:,\s*|\s+)(?:n[º°o]\.?\s*)?\d{1,5}[a-z]?(?=\s*(?:$|[-,/]))/i.test(street);
}
export function locationEvidence(address: string, mapsLink?: string | null): LocationEvidence {
 const clean=String(address||'').trim(),saved=String(mapsLink||'').trim(),link=locationOrigin(saved)==='text'?'':saved;
 const trusted=trustedMapsLink(link),evidence=mapPointEvidence(link);
 const mapsUrl=trusted?link:clean?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(cleanAddressForMaps(clean)):null;
 if(evidence?.kind==='destination')return {kind:'coordinate',title:'Destino com coordenadas',explanation:'O link informa um destino por coordenadas. Confira a entrada do imóvel; a leitura não confirma a precisão do pin.',mapsUrl};
 if(evidence?.kind==='viewport')return {kind:'link',title:'Referência aproximada do mapa',explanation:'As coordenadas representam a área exibida no mapa, não um destino confirmado. Confira o pin antes de usar na rota.',mapsUrl};
 if(trusted)return {kind:'link',title:'Link do mapa disponível',explanation:'O link foi salvo, mas não possui destino inequívoco verificável localmente. Confira o mapa antes de navegar.',mapsUrl};
 if(clean&&explicitHouseNumber(clean))return {kind:'numbered',title:'Endereço com número',explanation:'Busca textual; o mapa pode posicionar aproximadamente na via.'+(link?' O link informado não foi reconhecido.':''),mapsUrl};
 if(clean)return {kind:'approximate',title:'Localização aproximada',explanation:'Complete rua, número e bairro ou cole um link com destino definido.'+(link?' O link informado não foi reconhecido.':''),mapsUrl};
 return {kind:'missing',title:'Destino não informado',explanation:link?'O link não foi reconhecido como referência de navegação.':'Informe o endereço antes de abrir a prévia.',mapsUrl:null};
}
