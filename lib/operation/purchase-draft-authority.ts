/** Local drafts belong to a confirmed account. Never infer ownership of old unscoped keys. */
export function purchaseDraftAccountKey(base:string,uid:string):string{
 if(!uid||!uid.trim())throw Error('Entre na conta antes de abrir o rascunho.');
 return base+':account:'+encodeURIComponent(uid);
}
export function purchaseRevisionMatches(observed:string|null,actual:string|null|undefined):boolean{
 return observed===(actual??null);
}
