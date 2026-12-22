/** Local First em pedidos do Site.
 * Só marcas que não tocam valor, itens, pagamento, rota, prontidão ou conclusão
 * podem seguir sem confirmação remota: elas não liberam nem sobrescrevem uma
 * revisão comercial. Tudo o mais continua exigindo leitura transacional. */
const LOCAL_SAFE_FIELDS:ReadonlySet<string>=new Set(['is_urgent','confirmation_code']);

export function isLocalSafeSitePatch(patch:object):boolean{
  const keys=Object.keys(patch);
  return keys.length>0&&keys.every(key=>LOCAL_SAFE_FIELDS.has(key));
}
/** Falha por falta de conexão, nunca uma recusa da guarda ou das regras. */
export function isOfflineFailure(error:unknown,online:boolean):boolean{
  const code=(error as {code?:unknown}|null)?.code;
  return code==='unavailable'||(!online&&code===undefined&&/offline/i.test(String((error as Error|null)?.message)));
}
