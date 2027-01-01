import { createHash } from "node:crypto";

/** ONE receipt v1: digest of the canonical JSON envelope, not the HMAC or raw body.
 * Property order is immaterial; array order and values are significant.
 * Historical receipts never gain a retroactive payload proof.
 */
type EventIdentity = {event_id:string;event_type:string;source_system:string;entity_type:string;entity_id:string;schema_version:number};
export const INTEGRATION_EVENT_CONFLICT="INTEGRATION_EVENT_CONFLICT";
export function integrationEventFingerprint(event:EventIdentity):string {
 const canonical=JSON.stringify(event,(_key,value:unknown)=>{
  if(value&&typeof value==="object"&&!Array.isArray(value)){
   const record=value as Record<string,unknown>;
   return Object.fromEntries(Object.keys(record).sort().map(key=>[key,record[key]]));
  }
  return value;
 });
 return createHash("sha256").update(canonical,"utf8").digest("hex");
}
export function assertIntegrationReceipt(
 event:EventIdentity,receipt:unknown,localType:string,localId:string,fingerprint:string
):"verified"|"legacy_identity_only" {
 const r=receipt as Record<string,unknown>|null|undefined;
 if(!r||r.status!=="processed"||r.local_entity_type!==localType||r.local_entity_id!==localId||
  r.event_id!==event.event_id||r.event_type!==event.event_type||r.source_system!==event.source_system||
  r.entity_type!==event.entity_type||r.entity_id!==event.entity_id||r.schema_version!==event.schema_version)
  throw Error(INTEGRATION_EVENT_CONFLICT);
 if(r.event_fingerprint_v1===undefined)return "legacy_identity_only";
 if(typeof r.event_fingerprint_v1!=="string"||r.event_fingerprint_v1!==fingerprint)
  throw Error(INTEGRATION_EVENT_CONFLICT);
 return "verified";
}
