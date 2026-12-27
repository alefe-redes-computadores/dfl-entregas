/** E04: na homologação web a chamada ao próprio app leva o cookie da proteção; fora dela nada muda. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const source = ts.transpileModule(read('lib/native/client-credentials.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} };
new Function('require', 'module', 'exports', source)((name) => name === '@capacitor/core' ? { Capacitor: { isNativePlatform: () => false } } : { isIsolatedEnvironment: false }, mod, mod.exports);
const { clientCredentials } = mod.exports;
assert.equal(clientCredentials(true, false), 'same-origin', 'HML web leva o cookie da mesma origem');
assert.equal(clientCredentials(false, false), 'omit', 'produção segue sem cookie');
assert.equal(clientCredentials(true, true), 'omit', 'app nativo segue sem cookie');
assert.equal(clientCredentials(), 'omit');

// Nenhuma chamada do navegador ao próprio app volta a fixar 'omit'.
for (const file of ['app/mais/acompanhamento/page.tsx', 'app/mais/acompanhamento/auditoria/page.tsx', 'app/mais/acompanhamento/ponte/page.tsx',
  'components/tracking/TrackingLinkLine.tsx', 'lib/integration/client/routeKick.ts', 'lib/integration/client/manualMessagingKick.ts']) {
  assert.ok(!/credentials:\s*'omit'/.test(read(file)), file);
  assert.ok(read(file).includes('clientCredentials()'), file);
}
// E06: recusa de acesso é dita como recusa, não como queda do fornecedor.
assert.ok(read('components/home/WeatherCard.tsx').includes('data-weather-card="denied"'));
console.log('r15 hml fetch: cookie só na homologação web — OK');
