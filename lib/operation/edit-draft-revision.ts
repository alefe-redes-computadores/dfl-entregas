/** Bind a user edit to the record actually opened, not the latest mutable store snapshot. */
export type EditDraftRevision={owner:string;id:string;revision:string|null};
export function captureEditDraft(owner:string|undefined,record:{id:string;updated_at?:string}):EditDraftRevision|null{
 return owner?{owner,id:record.id,revision:record.updated_at??null}:null;
}
export function editDraftStillCurrent(baseline:EditDraftRevision|null,owner:string|undefined,record:{id:string;updated_at?:string}|undefined):boolean{
 return Boolean(baseline&&owner&&baseline.owner===owner&&record?.id===baseline.id&&(record.updated_at??null)===baseline.revision);
}

const CONTACT_FIELDS=new Set(['updated_at','is_expanded','phone','site_contact_revision','site_contact_corrected_at','site_contact_consent']);
function stable(v:unknown):unknown{
 if(Array.isArray(v))return v.map(stable);
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).filter(([,value])=>value!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>[key,stable(value)]));
 return v;
}
export function nonContactEditSignature(record:object):string{
 return JSON.stringify(stable(Object.fromEntries(Object.entries(record).filter(([key])=>!CONTACT_FIELDS.has(key)))));
}
/** Only a confirmed contact mirror may advance the draft revision. Other remote
 * changes require explicit review. Never rebase arbitrary stale form values. */
export function canRebaseSiteContact(previous:{id:string;source_system?:string;site_contact_revision?:string},current:{id:string;source_system?:string;site_contact_revision?:string;site_contact_consent?:boolean},sameAuthorizedPhone:boolean,consent:boolean):boolean{
 return previous.id===current.id&&previous.source_system==='dfl_site'&&current.source_system==='dfl_site'&&sameAuthorizedPhone&&current.site_contact_consent===consent&&typeof current.site_contact_revision==='string'&&/^contact-r85-[a-f0-9]{64}$/.test(current.site_contact_revision)&&current.site_contact_revision!==previous.site_contact_revision&&nonContactEditSignature(previous)===nonContactEditSignature(current);
}
