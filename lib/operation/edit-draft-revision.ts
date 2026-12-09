/** Bind a user edit to the record actually opened, not the latest mutable store snapshot. */
export type EditDraftRevision={owner:string;id:string;revision:string|null};
export function captureEditDraft(owner:string|undefined,record:{id:string;updated_at?:string}):EditDraftRevision|null{
 return owner?{owner,id:record.id,revision:record.updated_at??null}:null;
}
export function editDraftStillCurrent(baseline:EditDraftRevision|null,owner:string|undefined,record:{id:string;updated_at?:string}|undefined):boolean{
 return Boolean(baseline&&owner&&baseline.owner===owner&&record?.id===baseline.id&&(record.updated_at??null)===baseline.revision);
}
