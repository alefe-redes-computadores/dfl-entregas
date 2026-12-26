import assert from 'node:assert/strict';
import { normalizeCustomerAddress, extractHouseNumber, sameCustomerAddress } from '../../lib/customer-identity';
import { contactEntryLabel } from '../../lib/customer-contact-book';

// Marcador de número só com dígito em seguida: a letra inicial de "Nova" nunca some.
assert.equal(normalizeCustomerAddress('Rua Nova, Numero 12'), 'rua nova 12');
assert.equal(normalizeCustomerAddress('Rua Nova, nº 12'), 'rua nova 12');
assert.equal(normalizeCustomerAddress('Rua Nova, n 12'), 'rua nova 12');
assert.equal(sameCustomerAddress('Rua Nova, Numero 12', 'Rua Nova, 12'), true);
assert.equal(sameCustomerAddress('Rua Nova 12', 'Rua Ova 12'), false);
// Cidade/estado saem do fim, nunca do nome do logradouro.
assert.equal(normalizeCustomerAddress('Avenida Brasil, 100 - Patos de Minas - MG'), 'avenida brasil 100');
assert.equal(sameCustomerAddress('Avenida Brasil, 100', 'Avenida Minas Gerais, 100'), false);
assert.equal(sameCustomerAddress('Rua A, 10 - Centro, Patos de Minas - MG', 'Rua A, 10 - Centro'), true);
// Número da casa: indicado ou após a vírgula vence número do nome da rua.
assert.equal(extractHouseNumber('Avenida 31 de Março, 1200 - Jardim'), '1200');
assert.equal(extractHouseNumber('Rua X, nº 45'), '45');
assert.equal(extractHouseNumber('Rua Nova 12'), '12');
assert.equal(sameCustomerAddress('Avenida 31 de Março, 1200 - Jardim Paulistano', 'Avenida 31 de Março, 1300 - Jardim Paulistano'), false);
// Rótulo único: "Principal" só no principal.
assert.equal(contactEntryLabel({ label: 'Principal', primary: true }, 'Endereço'), 'Principal');
assert.equal(contactEntryLabel({ label: 'Casa', primary: true }, 'Endereço'), 'Casa · Principal');
assert.equal(contactEntryLabel({ label: 'Principal', primary: false }, 'Endereço'), 'Outro endereço');
assert.equal(contactEntryLabel({ label: '', primary: false }, 'Destino'), 'Destino');
console.log('customer-audit: OK');
