'use strict';
// Módulos criados em 29/12/2026 (DS23, L09, V31, L23), oferecidos aos testes que simulam
// importações uma a uma. São o código real; o L23 entra como está por padrão: desligado.
const load=require('./load-ts.cjs');
const lazy=name=>{let value;return{enumerable:true,get:()=>value||(value=load(name))};};
module.exports=Object.defineProperties({'@/lib/integration/server/customerPreference':{recipientOptedOut:async()=>false}},{
  '@/lib/operation/order-cancellation':lazy('lib/operation/order-cancellation.ts'),
  '@/lib/operation/visit-group':lazy('lib/operation/visit-group.ts'),
  '@/lib/operation/address-reference':lazy('lib/operation/address-reference.ts'),
});
