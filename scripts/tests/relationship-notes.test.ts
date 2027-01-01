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

// Endereço com ID posicional/legado: a nota não acompanha um endereço diferente sob o mesmo ID
{
  const add = appendRelationshipNote, ctx = notesForContext, def = addressNoteDefault;
  const notes = add([], { scope: 'address', text: 'portão azul', addressId: 'legacy-address', addressSnapshot: 'Rua A, 10' }, 'n1', '2026-12-19T10:00:00.000Z');
  assert.equal(notes[0].address_snapshot, 'Rua A, 10');
  const same = { relationship_notes: notes, address: 'Rua A,  10', observation: '' } as never;
  const moved = { relationship_notes: notes, address: 'Rua B, 99', observation: '' } as never;
  assert.equal(ctx(same, { scope: 'address', addressId: 'legacy-address' }).length, 1, 'mesmo destino (espaços/caixa ignorados)');
  assert.equal(ctx(moved, { scope: 'address', addressId: 'legacy-address' }).length, 0, 'endereço trocado: nota não migra');
  assert.equal(def(moved, 'legacy-address'), '', 'nada pré-preenchido no novo endereço');
  const legacyNote = [{ id: 'n0', scope: 'address', text: 'antiga', created_at: '2026-12-01T10:00:00.000Z', address_id: 'legacy-address' }];
  assert.equal(ctx({ relationship_notes: legacyNote, address: 'Rua B, 99' } as never, { scope: 'address', addressId: 'legacy-address' }).length, 1, 'notas antigas sem snapshot: comportamento anterior');
  console.log('relationship-notes address-snapshot OK');
}
