/** Version isolation is a rollout contract, not a client-declared authorization. */
export const FINANCIAL_EPOCH=1;
export const FINANCIAL_APP_NAME='dfl-entregas-financial-epoch1';
export const FINANCIAL_CACHE_KEY='dfl-entregas-cofre-offline-epoch1';
export const financialEpochBuild=process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1==='true';
export function compatibleFinancialClaims(claims: {dfl_finance_epoch?:unknown;firebase?:unknown}):boolean {
 const provider=(claims.firebase as {sign_in_provider?:unknown}|undefined)?.sign_in_provider;
 return claims.dfl_finance_epoch===FINANCIAL_EPOCH&&provider==='custom';
}
export function newFinancialEncoding(d:{payment_state?:unknown;fulfillment_mode?:unknown;payment_method?:unknown}):boolean {
 return d.payment_state==='platform_managed'||(d.fulfillment_mode==='external_delivery'&&d.payment_method===null);
}
export function enrollmentCodeValid(code:unknown):code is string {
 return typeof code==='string'&&/^[a-f0-9]{64}$/.test(code);
}
export function enrollmentEligible(value:Record<string,unknown>|undefined,uid:string,now:number):boolean {
 return Boolean(value&&value.uid===uid&&value.epoch===FINANCIAL_EPOCH&&value.used_at===null&&typeof value.expires_at_ms==='number'&&Number.isSafeInteger(value.expires_at_ms)&&value.expires_at_ms>now&&value.expires_at_ms<=now+30*60*1000);
}
