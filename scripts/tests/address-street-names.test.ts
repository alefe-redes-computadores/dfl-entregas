import assert from 'node:assert/strict';
import { compactAddressForCard } from '../../lib/operational-address';
// "Brasil" em nome de logradouro nunca é ruído geográfico; como país final continua sendo removido.
assert.equal(compactAddressForCard('Av. Brasil, 250 - Jardim', undefined, undefined), 'Av. Brasil, 250 - Jardim');
assert.equal(compactAddressForCard('Avenida Brasil 10, Centro, Brasil', undefined, undefined), 'Avenida Brasil 10, Centro');
assert.equal(compactAddressForCard('Rua das Flores, 100, Patos de Minas - MG, Brasil', undefined, undefined), 'Rua das Flores, 100');
console.log('address-street-names: OK');
