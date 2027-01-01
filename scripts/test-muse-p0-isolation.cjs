/** P0-05 (parecer do Muse sobre a B762): a homologação não abre nem chama a produção. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const iso=require(path.join(root,'lib/environment-isolation.ts'));
const production=['https://admin.dafamilialanches.com.br/admin?stage=expedicao&order=1','https://dafamilialanches.com.br/acompanhar#t=x','https://www.dafamilialanches.com.br./admin','https://dafamilialanches.vercel.app/api/x','intent://admin.dafamilialanches.com.br/admin#Intent;scheme=https;end','https://dfl-entregas.vercel.app/api/integration/kitchen-stage'];
for(const url of production){
  assert.equal(iso.environmentUrl(url,false),url,'produção não muda');
  assert.notEqual(iso.environmentUrl(url,true),url,url);
  assert.ok(iso.refusedByIsolation(url,true)&&!iso.refusedByIsolation(url,false),url);
  const out=iso.environmentUrl(url,true);assert.ok(out===null||out.startsWith(iso.HML_SITE_ORIGIN+'/'),url);
}
assert.equal(iso.environmentUrl(production[0],true),iso.HML_SITE_ORIGIN+'/admin?stage=expedicao&order=1');
assert.equal(iso.environmentUrl(production[5],true),null,'sem equivalente autorizado: bloqueado');
for(const url of ['/api/access/readiness','https://wa.me/5534999999999','https://www.google.com/maps/dir/?api=1','https://dfl-entregas-tracking-hml.vercel.app/x',iso.HML_SITE_ORIGIN+'/admin'])
  assert.equal(iso.environmentUrl(url,true,'https://dfl-entregas-tracking-hml.vercel.app/'),url,url);
// Nenhum endereço do Site/Entregas real aparece em código novo sem passar pela autoridade.
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
assert.ok(read('app/layout.tsx').includes('<ProductionIsolationGuard />'));
assert.ok(read('lib/native/admin-bridge.ts').includes('isIsolatedEnvironment ? HML_SITE_ORIGIN'));
const walk=dir=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):/\.tsx?$/.test(e.name)?[dir+'/'+e.name]:[]);
const unguarded=['app','lib','components'].flatMap(walk).filter(f=>{const s=read(f);return /https:\/\/(admin\.|www\.)?dafamilialanches\.(com\.br|vercel\.app)|'dafamilialanches\.vercel\.app'/.test(s)&&!/environment-isolation/.test(s)&&f!=='lib/environment-isolation.ts';});
assert.deepEqual(unguarded,[],'destino de produção sem guarda de ambiente: '+unguarded.join(', '));
console.log('P0 Muse: homologação não abre nem chama a produção.');
// B763: comportamento real do botão em cada variante — destino aberto e o que a tela diz antes.
for (const [variant, host, expected] of [['hml', iso.HML_SITE_ORIGIN, 'Abrir Admin de teste'], ['production', 'https://admin.dafamilialanches.com.br', 'Abrir Admin do Site']]) {
  process.env.NEXT_PUBLIC_DFL_APP_VARIANT = variant;
  for (const key of Object.keys(require.cache)) if (key.startsWith(path.join(root, 'lib'))) delete require.cache[key];
  const bridge = require(path.join(root, 'lib/native/admin-bridge.ts'));
  const opened = []; global.window = { open: url => { opened.push(url); return {}; }, location: { assign: url => opened.push(url) } };
  bridge.openDflAdmin().then(() => assert.deepEqual(opened, [host + '/admin'], variant));
  assert.equal(bridge.adminEnvironmentCopy.action, expected);
  if (variant === 'hml') assert.ok(!/oficial|real/i.test(JSON.stringify(bridge.adminEnvironmentCopy)), 'teste nunca se apresenta como oficial');
  delete global.window;
}
delete process.env.NEXT_PUBLIC_DFL_APP_VARIANT;
for (const file of ['app/site-admin/page.tsx', 'components/store/SiteAdminHub.tsx'])
  assert.ok(!/Abrir Admin do Site|domínio oficial|comercial oficial/.test(read(file)), file + ': texto do Admin vem da autoridade do ambiente');
