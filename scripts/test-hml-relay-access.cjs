// Encaminhamento HML: só na homologação, só conta admitida, só para o Site de homologação.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('lib/tracking/hml/policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m,m.exports,require);
const {hmlRelayAccess}=m.exports;
const env={DFL_HML_TRACKING_ENABLED:'1',DFL_TRACKING_TENANT_ID:'DFL_HML_A',DFL_TRACKING_HML_OWNER_OPT_IN:'1',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance',
 DFL_TRACKING_HML_TESTER_UIDS:'contaTeste01',DFL_SITE_INTEGRATION_URL:'https://dfl-site-tracking-hml.vercel.app/api/integration/events'};
const ok=(patch={},uid='contaTeste01',project='dfl-finance')=>hmlRelayAccess({...env,...patch},uid,project).allowed;
assert.equal(ok(),true);
assert.equal(ok({},'outraConta01'),false,'conta fora da lista');
assert.equal(ok({DFL_TRACKING_HML_REVOKED_UIDS:'contaTeste01'}),false,'revogada');
assert.equal(ok({DFL_HML_TRACKING_ENABLED:'0'}),false);
assert.equal(ok({},'contaTeste01','dfl-painel'),false,'credencial que não é de homologação');
for(const url of ['','https://dafamilialanches.com.br/api','https://www.dafamilialanches.com.br/api','http://dfl-site-tracking-hml.vercel.app/x','https://dfl-site-tracking-hml.vercel.app.evil.com/x','https://da-familia-lanches.vercel.app/x'])
 assert.equal(ok({DFL_SITE_INTEGRATION_URL:url}),false,'destino '+url);
const route=fs.readFileSync('app/api/internal/hml-relay/route.ts','utf8');
assert(route.includes('if (!hmlBuildEnabled(env)) return')&&route.includes("collection('hml_revoked_uids')")&&!/notifyManual|Messaging/i.test(route),'sem mensagens; revogação conferida');
console.log('HML relay: somente homologação, conta admitida, sem mensagens');
