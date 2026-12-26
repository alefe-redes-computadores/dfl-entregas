#!/usr/bin/env node
// Identidade ONE R06: masters intactos, variantes nos formatos certos, sem moldura e sem identidade antiga.
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file));
const text = file => read(file).toString('utf8');

for (const line of text('brand/r06/entregas/SHA256SUMS.txt').trim().split('\n')) {
  const [hash, name] = line.trim().split(/\s+/);
  assert.equal(crypto.createHash('sha256').update(read('brand/r06/entregas/' + name)).digest('hex'), hash, 'master alterado: ' + name);
}

/** Lê largura, altura e o pixel do canto de um PNG de 8 bits (RGB ou RGBA). */
function png(file) {
  const data = read(file);
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20), type = data[25];
  const chunks = [];
  for (let at = 8; at < data.length;) {
    const size = data.readUInt32BE(at);
    if (data.toString('ascii', at + 4, at + 8) === 'IDAT') chunks.push(data.subarray(at + 8, at + 8 + size));
    at += 12 + size;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  // Primeiro pixel da primeira linha: os filtros do PNG não têm vizinho ali, o valor é literal.
  const corner = [...raw.subarray(1, type === 6 ? 5 : 4)];
  return { width, height, corner, alpha: type === 6 ? corner[3] : 255 };
}
const size = (file, width, height = width) => { const image = png(file); assert.deepEqual([image.width, image.height], [width, height], file); return image; };
const IVORY = [245, 243, 237];

for (const [file, px] of [['public/icon-192.png', 192], ['public/icon-512.png', 512], ['public/brand/dfl-entregas.png', 512]]) assert.equal(size(file, px).alpha, 0, file + ': canto transparente');
for (const [file, px] of [['public/icon-maskable-192.png', 192], ['public/icon-maskable-512.png', 512], ['public/apple-touch-icon.png', 180]]) {
  const image = size(file, px);
  assert.deepEqual(image.corner.slice(0, 3), IVORY, file + ': fundo marfim integral'); assert.equal(image.alpha, 255, file);
}
size('public/favicon-64.png', 64);
assert.equal(read('public/favicon.ico').readUInt16LE(4), 3, 'favicon com 16, 32 e 48');

for (const [density, factor] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) for (const dir of ['assets/android/r06/res', 'assets/hml/r06/res']) {
  size(`${dir}/mipmap-${density}/ic_launcher.png`, 48 * factor);
  size(`${dir}/mipmap-${density}/ic_launcher_round.png`, 48 * factor);
  assert.equal(size(`${dir}/mipmap-${density}/ic_launcher_foreground.png`, 108 * factor).alpha, 0, 'foreground sem fundo');
}
const adaptive = text('assets/android/r06/res/mipmap-anydpi-v26/ic_launcher.xml');
assert(adaptive.includes('<monochrome') && !adaptive.includes('<inset'), 'adaptativo com monocromático e sem recuo que crie moldura');
assert(text('assets/android/r06/res/values/ic_launcher_background.xml').includes('#F5F3ED'));
for (const file of ['assets/android/ic_stat_dfl.xml', 'assets/android/r06/res/drawable/ic_launcher_monochrome.xml']) {
  const fills = [...text(file).matchAll(/fillColor="([^"]+)"/g)].map(m => m[1]);
  assert(fills.length >= 2 && fills.every(f => f === '#FFFFFFFF'), file + ': silhueta branca');
}
for (const file of ['public/manifest.json', 'app/layout.tsx', 'public/sw.js', 'components/auth/AuthGuard.tsx', 'app/loading.tsx', 'lib/share-card-brand.ts'])
  assert(!/(icon|favicon|brand\/dfl)[^'"\s]*\?v=2/.test(text(file)), file + ': cache antigo');
for (const workflow of ['.github/workflows/main.yml', '.github/workflows/apk-hml.yml']) {
  const wf = text(workflow);
  assert(wf.includes('apply-android-brand-r06.cjs') && !/capacitor\/assets generate|generate-brand-assets|icon-only/.test(wf), workflow);
}
assert(text('.github/workflows/apk-hml.yml').includes('apply-android-brand-r06.cjs --hml'), 'HML mantém o selo');
assert.equal(JSON.parse(text('capacitor.config.json')).appId, 'com.dfl.entregas', 'identificador preservado');
console.log('brand R06: OK');
