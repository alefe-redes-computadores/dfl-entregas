import assert from 'node:assert/strict';
import { allocateByValueCents } from '../../lib/stock-effective-cost';

// Soma exata sempre; sem rateio para item sem valor; resto por maior fração (determinístico).
const a = allocateByValueCents([{ id: 'a', valueCents: 3000 }, { id: 'b', valueCents: 1000 }], 2500);
assert.equal(a.a + a.b, 2500);
assert.equal(a.a, 1875); assert.equal(a.b, 625);

const withZero = allocateByValueCents([{ id: 'a', valueCents: 1000 }, { id: 'z', valueCents: 0 }], 999);
assert.equal(withZero.a, 999); assert.equal(withZero.z, 0);

const thirds = allocateByValueCents([{ id: 'x', valueCents: 100 }, { id: 'y', valueCents: 100 }, { id: 'w', valueCents: 100 }], 100);
assert.equal(thirds.x + thirds.y + thirds.w, 100);
assert.deepEqual([thirds.x, thirds.y, thirds.w].sort((m, n) => m - n), [33, 33, 34]);

const none = allocateByValueCents([{ id: 'a', valueCents: 500 }], 0);
assert.equal(none.a, 0);
console.log('stock-freight-allocation OK');
