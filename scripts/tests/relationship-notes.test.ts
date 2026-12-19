import assert from 'node:assert/strict';
import { appendRelationshipNote, notesForContext, addressNoteDefault, relationshipNotes } from '../../lib/customer-relationship-notes';
const now='2026-12-19T13:00:00.000Z';
let n:any[]=[];
n=appendRelationshipNote(n,{scope:'customer',text:'  Prefere  WhatsApp '},'a',now);
n=appendRelationshipNote(n,{scope:'address',addressId:'A1',text:'Entregar na portaria'},'b',now);
n=appendRelationshipNote(n,{scope:'address',addressId:'A2',text:'Tocar interfone 2'},'c',now);
n=appendRelationshipNote(n,{scope:'order',deliveryId:'D1',text:'Separar molhos'},'d',now);
const c={relationship_notes:n};
assert.equal(n.length,4);
assert.equal(n[0].text,'Prefere WhatsApp');
// idempotente por id e por texto
assert.equal(appendRelationshipNote(n,{scope:'customer',text:'x'},'a',now).length,4);
assert.equal(appendRelationshipNote(n,{scope:'address',addressId:'A1',text:'ENTREGAR NA PORTARIA'},'z',now).length,4);
// escopos independentes: A->B->A
assert.equal(addressNoteDefault(c,'A1'),'Entregar na portaria');
assert.equal(addressNoteDefault(c,'A2'),'Tocar interfone 2');
assert.equal(addressNoteDefault(c,'A1'),'Entregar na portaria');
assert.equal(addressNoteDefault(c,'A3'),'');
assert.equal(addressNoteDefault(c,undefined),'');
// pedido nunca aparece em outro pedido/endereço
assert.deepEqual(notesForContext(c,{scope:'order',deliveryId:'D2'}),[]);
assert.equal(notesForContext(c,{scope:'order',deliveryId:'D1'})[0].text,'Separar molhos');
assert.equal(notesForContext(c,{scope:'customer'}).length,1);
// validações
assert.throws(()=>appendRelationshipNote(n,{scope:'address',text:'x'},'e',now));
assert.throws(()=>appendRelationshipNote(n,{scope:'order',text:'x'},'e',now));
assert.throws(()=>appendRelationshipNote(n,{scope:'customer',text:'   '},'e',now));
assert.throws(()=>appendRelationshipNote(n,{scope:'customer',text:'x'.repeat(501)},'e',now));
// registros inválidos ignorados, não apagados
assert.equal(relationshipNotes({relationship_notes:[{id:'x'} as any,...n]}).length,4);
// limite 200 mantém os mais recentes
let big:any[]=[];for(let i=0;i<205;i++)big=appendRelationshipNote(big,{scope:'customer',text:'n'+i},'i'+i,now);
assert.equal(big.length,200);assert.equal(big[199].text,'n204');assert.equal(big[0].text,'n5');
// Compatibilidade: cadastro antigo sem notas estruturadas sugere o campo legado; com notas, só o escopo do endereço
assert.equal(addressNoteDefault({ observation: 'Somente A' } as never, undefined), 'Somente A');
assert.equal(addressNoteDefault({ observation: 'Somente A', relationship_notes: [] } as never, 'A1'), 'Somente A');
assert.equal(addressNoteDefault({ observation: 'Legado', relationship_notes: c.relationship_notes } as never, 'A3'), '', 'com notas estruturadas o legado não vaza');
console.log('relationship-notes: OK');
